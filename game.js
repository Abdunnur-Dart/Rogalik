// ====== ИГРОВАЯ ЛОГИКА ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  document.addEventListener('contextmenu', e => e.preventDefault());

  const SHOW_TEST_BUTTON = true;
  if (!SHOW_TEST_BUTTON) document.getElementById('testBtn').style.display = 'none';

  const TOTEM_RESTORE_HP = 1;
  const WORLD_W = 900;
  const WORLD_H = 700;
  const TILE = 32;
  const BOW_FULL_FRAME = 2;
  RL.BOW_FULL_FRAME = BOW_FULL_FRAME;

  // ====== СОСТОЯНИЕ ======
  const player = {
    x: WORLD_W / 2, y: WORLD_H / 2,
    speed: 2.4, dir: 'down', moving: false,
    animFrame: 0, animTick: 0
  };
  RL.player = player;

  const projectiles = [];
  const enemyProjectiles = [];
  const effects = [];
  RL.effects = effects;

  const camera = { x: 0, y: 0 };

  RL.actionAnim = null;
  RL.bowCharging = false;
  RL.bowCharge = 0;
  RL.bowReleaseAnim = null;

  let actionCooldown = 0;
  const bowChargeSpeed = 0.018;

  // ====== ЗАВИСИМОСТИ ОТ ДРУГИХ МОДУЛЕЙ ======
  // inventory.js грузится до game.js и экспортирует countTotems().
  // Переопределяем hasTotemInWorld, чтобы тотемы не копились в инвентаре/на земле.
  if (typeof RL.countTotems === 'function') {
    RL.hasTotemInWorld = () => RL.countTotems() > 0;
  }

  function dirVector() {
    if (player.dir === 'up')    return { x:0, y:-1, angle:-Math.PI/2 };
    if (player.dir === 'down')  return { x:0, y:1,  angle:Math.PI/2 };
    if (player.dir === 'left')  return { x:-1, y:0, angle:Math.PI };
    return { x:1, y:0, angle:0 };
  }

  // ====== КАРТА ======
  const MAP_W = Math.ceil(WORLD_W / TILE);
  const MAP_H = Math.ceil(WORLD_H / TILE);
  const map = [];

  function buildMap() {
    for (let y = 0; y < MAP_H; y++) {
      map[y] = [];
      for (let x = 0; x < MAP_W; x++) {
        map[y][x] = (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) ? 1 : 0;
      }
    }
    const walls = [
      [6, 4, 1, 8],  [6, 14, 1, 6],
      [21, 4, 1, 8], [21, 14, 1, 6],
      [10, 8, 5, 1], [17, 8, 4, 1],
      [10, 15, 5, 1],[17, 15, 4, 1],
      [3, 3, 2, 2],  [24, 3, 2, 2],
      [3, 18, 2, 2], [24, 18, 2, 2],
      [10, 4, 2, 1], [19, 4, 2, 1],
      [10, 18, 2, 1],[19, 18, 2, 1]
    ];
    for (const [wx, wy, ww, wh] of walls) {
      for (let y = wy; y < wy + wh; y++)
        for (let x = wx; x < wx + ww; x++)
          if (y >= 0 && y < MAP_H && x >= 0 && x < MAP_W) map[y][x] = 1;
    }
  }

  function isWallAt(wx, wy) {
    const tx = Math.floor(wx / TILE);
    const ty = Math.floor(wy / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
    return map[ty][tx] === 1;
  }

  function collides(x, y, size) {
    const h = size / 2;
    return isWallAt(x - h, y - h) || isWallAt(x + h, y - h) ||
           isWallAt(x - h, y + h) || isWallAt(x + h, y + h);
  }

  function findFreeSpot(tx, ty) {
    const maxR = Math.max(MAP_W, MAP_H);
    for (let r = 0; r < maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = tx + dx, ny = ty + dy;
          if (nx <= 0 || ny <= 0 || nx >= MAP_W - 1 || ny >= MAP_H - 1) continue;
          if (map[ny][nx] === 0) {
            return { x: nx * TILE + TILE / 2, y: ny * TILE + TILE / 2 };
          }
        }
      }
    }
    return { x: WORLD_W / 2, y: WORLD_H / 2 };
  }

  function moveWithCollision(ent, dx, dy, size) {
    let moved = false;
    const nx = ent.x + dx;
    if (!collides(nx, ent.y, size)) { ent.x = nx; moved = true; }
    const ny = ent.y + dy;
    if (!collides(ent.x, ny, size)) { ent.y = ny; moved = true; }
    return moved;
  }

  // ====== БОССЫ / МОБЫ / СУНДУКИ ======
  const bosses = [];
  const chests = [];
  RL.bosses = bosses;
  RL.chests = chests;

  function spawnBosses() {
    const zSpot = findFreeSpot(4, 9);
    bosses.push({
      key: 'zombi', name: 'ЗОМБИ',
      x: zSpot.x, y: zSpot.y,
      w: 32, h: 32,
      hp: 12, maxHp: 12,
      speed: 0.9,
      aggro: false, aggroRange: 190,
      attackRange: 42, attackCooldown: 0, attackDamage: 1,
      hitFlash: 0, alive: true, type: 'melee'
    });

    const pSpot = findFreeSpot(24, 9);
    bosses.push({
      key: 'pauk', name: 'ПАУК',
      x: pSpot.x, y: pSpot.y,
      w: 32, h: 64,
      hp: 10, maxHp: 10,
      speed: 1.7,
      aggro: false, aggroRange: 240,
      attackRange: 220, attackCooldown: 60, attackDamage: 1,
      hitFlash: 0, alive: true, type: 'ranged',
      animFrame: 0, animTick: 0
    });

    // обычные мобы
    const mobSpots = [[8, 11], [18, 6], [12, 17], [22, 12]];
    for (const [tx, ty] of mobSpots) {
      const spot = findFreeSpot(tx, ty);
      bosses.push({
        key: 'zombi', name: 'ЗОМБИ',
        x: spot.x, y: spot.y,
        w: 32, h: 32,
        hp: 6, maxHp: 6,
        speed: 0.8,
        aggro: false, aggroRange: 150,
        attackRange: 40, attackCooldown: 0, attackDamage: 1,
        hitFlash: 0, alive: true, type: 'melee'
      });
    }
  }

  function spawnChests() {
    const defs = [
      { tx: 5,  ty: 5,  reward: 'bread' },
      { tx: 25, ty: 5,  reward: 'bread' },
      { tx: 5,  ty: 18, reward: 'totem' },
      { tx: 25, ty: 18, reward: 'bread' },
      { tx: 15, ty: 4,  reward: 'totem' }
    ];
    for (const d of defs) {
      const spot = findFreeSpot(d.tx, d.ty);
      chests.push({
        x: spot.x, y: spot.y,
        w: 24, h: 24,
        reward: d.reward, opened: false
      });
    }
  }

  function damageBoss(boss, amount) {
    if (!boss.alive) return;
    boss.hp -= amount;
    boss.hitFlash = 8;
    if (boss.hp <= 0) {
      boss.hp = 0;
      boss.alive = false;
      effects.push({ type:'bossDie', x:boss.x, y:boss.y, life:30, maxLife:30 });
      if (Math.random() < 0.3 && !RL.hasTotemInWorld()) RL.giveTotem();
      else RL.giveBread();
      RL.showToast(boss.name + ' повержен!');
    }
  }

  // ====== ДЖОЙСТИК ======
  const joyBase = document.getElementById('joyBase');
  const joyKnob = document.getElementById('joyKnob');
  const joyZone = document.getElementById('joystick');

  let joyActive = false;
  let joyPointerId = null;
  let joyCenterX = 0, joyCenterY = 0;
  let joyVecX = 0, joyVecY = 0;
  const JOY_MAX_RADIUS = 50;

  function joyStart(e) {
    e.preventDefault();
    if (joyActive) return;
    joyPointerId = e.pointerId;
    const rect = joyZone.getBoundingClientRect();
    joyCenterX = rect.left + rect.width / 2;
    joyCenterY = rect.top + rect.height / 2;
    joyActive = true;
    joyMove(e);
  }

  function joyMove(e) {
    if (!joyActive) return;
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    const cx = e.clientX - joyCenterX;
    const cy = e.clientY - joyCenterY;
    let len = Math.hypot(cx, cy);
    let nx = cx, ny = cy;
    if (len > JOY_MAX_RADIUS) {
      nx = (cx / len) * JOY_MAX_RADIUS;
      ny = (cy / len) * JOY_MAX_RADIUS;
    }
    joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
    joyVecX = nx / JOY_MAX_RADIUS;
    joyVecY = ny / JOY_MAX_RADIUS;
  }

  function joyEnd(e) {
    if (!joyActive) return;
    if (e && e.pointerId !== undefined && e.pointerId !== joyPointerId) return;
    joyActive = false;
    joyPointerId = null;
    joyKnob.style.transform = 'translate(0px, 0px)';
    joyVecX = 0;
    joyVecY = 0;
  }

  joyBase.addEventListener('pointerdown', joyStart);
  window.addEventListener('pointermove', joyMove, { passive: false });
  window.addEventListener('pointerup', joyEnd);
  window.addEventListener('pointercancel', joyEnd);

  // ====== КЛАВИАТУРА ======
  const keys = { up:false, down:false, left:false, right:false };

  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' || e.key === 'w') keys.up = true;
    if (e.key === 'ArrowDown' || e.key === 's') keys.down = true;
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
    if (e.key === ' ') { e.preventDefault(); startAction(); }
    if (e.key >= '1' && e.key <= '8') RL.setActive(parseInt(e.key) - 1);
    if (e.key === 'h' || e.key === 'H') damagePlayer(1);
    if (e.key === 'j' || e.key === 'J') damagePlayer(99);
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowUp' || e.key === 'w') keys.up = false;
    if (e.key === 'ArrowDown' || e.key === 's') keys.down = false;
    if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
    if (e.key === ' ') { e.preventDefault(); releaseAction(); }
  });

  // ====== ДЕЙСТВИЯ ======
  const actionBtn = document.getElementById('actionBtn');

  function startAction() {
    if (RL.isDead()) return;
    if (actionCooldown > 0) return;
    const item = RL.hotbarItems[RL.getActiveSlot()];
    if (!item) return;

    if (item.key === 'bow') {
      if (!RL.bowCharging && !RL.bowReleaseAnim) {
        RL.bowCharging = true;
        RL.bowCharge = 0;
      }
      return;
    }
    if (item.key === 'bread' || item.key === 'totem') return;

    const s = RL.SPR[item.key];
    if (!s) return;
    RL.actionAnim = { slot: RL.getActiveSlot(), frame: 0, total: s.frames, tick: 0 };
    actionCooldown = s.frames * 4 + 8;
    actionBtn.classList.add('disabled');
    setTimeout(() => actionBtn.classList.remove('disabled'), actionCooldown * 16);

    const d = dirVector();
    if (item.key === 'spear') {
      projectiles.push({
        x: player.x + d.x * 24, y: player.y + d.y * 24,
        vx: d.x * 6, vy: d.y * 6,
        type: 'spear', angle: d.angle, life: 100, fromPlayer: true
      });
    } else if (item.key === 'sword') {
      const sx = player.x + d.x * 24;
      const sy = player.y + d.y * 24;
      for (const b of bosses) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - sx, b.y - sy) < 46) damageBoss(b, 2);
      }
      effects.push({ type:'slash', x:sx, y:sy, angle:d.angle, life:12, maxLife:12 });
    }
  }

  function releaseAction() {
    const item = RL.hotbarItems[RL.getActiveSlot()];
    if (!item || item.key !== 'bow') return;
    if (!RL.bowCharging) return;
    RL.bowCharging = false;
    const s = RL.SPR.bow;
    RL.bowReleaseAnim = {
      frame: Math.min(BOW_FULL_FRAME, s.frames - 1),
      total: s.frames, tick: 0
    };
    if (RL.bowCharge > 0.15) {
      const d = dirVector();
      const power = 0.6 + RL.bowCharge * 0.8;
      projectiles.push({
        x: player.x + d.x * 24, y: player.y + d.y * 24,
        vx: d.x * 8 * power, vy: d.y * 8 * power,
        type: 'arrow', angle: d.angle, life: 120, fromPlayer: true
      });
    }
    RL.bowCharge = 0;
  }

  let actionPointerId = null;

  actionBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    actionPointerId = e.pointerId;
    startAction();
  });
  actionBtn.addEventListener('pointerup', e => {
    e.preventDefault();
    if (actionPointerId === e.pointerId) {
      actionPointerId = null;
      releaseAction();
    }
  });
  actionBtn.addEventListener('pointercancel', e => {
    if (actionPointerId === e.pointerId) {
      actionPointerId = null;
      releaseAction();
    }
  });

  // ====== УРОН И ТОТЕМ ======
  function damagePlayer(amount) {
    if (RL.isDead()) return;
    const offhand = RL.getOffhandItem();
    const hasTotem = offhand && offhand.key === 'totem';
    RL.applyDamage(amount);
    if (RL.getHP() === 0 && hasTotem) {
      RL.setHP(Math.min(RL.MAX_HP, TOTEM_RESTORE_HP));
      RL.returnOffhandToHotbar();
      RL.consumeTotem();
      effects.push({ type:'totemFlash', x:player.x, y:player.y, life:40, maxLife:40 });
      return;
    }
    if (RL.getHP() === 0) RL.showDeathScreen();
  }
  RL.damagePlayer = damagePlayer;

  document.getElementById('testBtn').addEventListener('click', () => {
    RL.setHP(RL.MAX_HP);
    damagePlayer(99);
  });

  // ====== РАЗМЕР И КАМЕРА ======
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx.imageSmoothingEnabled = false;
    RL.positionOffhand();
  }
  window.addEventListener('resize', resize);
  resize();

  function updateCamera() {
    camera.x = player.x - canvas.width / 2;
    camera.y = player.y - canvas.height / 2;
    camera.x = Math.max(0, Math.min(WORLD_W - canvas.width, camera.x));
    camera.y = Math.max(0, Math.min(WORLD_H - canvas.height, camera.y));
    if (WORLD_W < canvas.width) camera.x = (WORLD_W - canvas.width) / 2;
    if (WORLD_H < canvas.height) camera.y = (WORLD_H - canvas.height) / 2;
  }

  // ====== ОБНОВЛЕНИЕ ======
  function update() {
    if (RL.isDead()) { updateCamera(); return; }

    if (actionCooldown > 0) actionCooldown--;

    if (RL.actionAnim) {
      RL.actionAnim.tick++;
      if (RL.actionAnim.tick % 4 === 0) {
        RL.actionAnim.frame++;
        if (RL.actionAnim.frame >= RL.actionAnim.total) RL.actionAnim = null;
      }
    }
    if (RL.bowCharging) {
      RL.bowCharge += bowChargeSpeed;
      if (RL.bowCharge > 1) RL.bowCharge = 1;
    }
    if (RL.bowReleaseAnim) {
      RL.bowReleaseAnim.tick++;
      if (RL.bowReleaseAnim.tick % 4 === 0) {
        RL.bowReleaseAnim.frame++;
        if (RL.bowReleaseAnim.frame >= RL.bowReleaseAnim.total) RL.bowReleaseAnim = null;
      }
    }

    // ввод
    let dx = joyVecX, dy = joyVecY;
    if (Math.abs(dx) < 0.15 && Math.abs(dy) < 0.15) {
      dx = 0; dy = 0;
      if (keys.up) dy -= 1;
      if (keys.down) dy += 1;
      if (keys.left) dx -= 1;
      if (keys.right) dx += 1;
    }
    const mag = Math.hypot(dx, dy);
    player.moving = mag > 0.05;

    if (player.moving) {
      if (mag > 1) { dx /= mag; dy /= mag; }
      const sp = Math.min(1, mag);
      moveWithCollision(player, dx * player.speed * sp, 0, 22);
      moveWithCollision(player, 0, dy * player.speed * sp, 22);

      if (Math.abs(dx) > Math.abs(dy)) player.dir = dx > 0 ? 'right' : 'left';
      else player.dir = dy > 0 ? 'down' : 'up';

      player.animTick++;
      if (player.animTick >= 10) {
        player.animTick = 0;
        player.animFrame = (player.animFrame + 1) % 2;
      }
    } else {
      player.animFrame = 0; player.animTick = 0;
    }

    player.x = Math.max(16, Math.min(WORLD_W - 16, player.x));
    player.y = Math.max(16, Math.min(WORLD_H - 16, player.y));
    updateCamera();

    // снаряды игрока
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.x += pr.vx; pr.y += pr.vy; pr.life--;
      if (isWallAt(pr.x, pr.y)) { projectiles.splice(i, 1); continue; }
      if (pr.fromPlayer) {
        let hit = false;
        for (const b of bosses) {
          if (!b.alive) continue;
          if (Math.abs(b.x - pr.x) < b.w / 2 + 8 && Math.abs(b.y - pr.y) < b.h / 2 + 8) {
            damageBoss(b, pr.type === 'spear' ? 3 : 2);
            hit = true; break;
          }
        }
        if (hit) { projectiles.splice(i, 1); continue; }
      }
      if (pr.life <= 0 || pr.x < 0 || pr.y < 0 || pr.x > WORLD_W || pr.y > WORLD_H)
        projectiles.splice(i, 1);
    }

    for (let i = effects.length - 1; i >= 0; i--) {
      effects[i].life--;
      if (effects[i].life <= 0) effects.splice(i, 1);
    }

    // боссы/мобы
    for (const b of bosses) {
      if (!b.alive) continue;
      if (b.hitFlash > 0) b.hitFlash--;
      const bx = player.x - b.x, by = player.y - b.y;
      const dist = Math.hypot(bx, by);

      if (!b.aggro && dist < b.aggroRange) b.aggro = true;

      if (b.key === 'pauk') {
        b.animTick++;
        if (b.animTick >= 14) { b.animTick = 0; b.animFrame = (b.animFrame + 1) % 2; }
      }
      if (!b.aggro) continue;

      const ux = bx / (dist || 1), uy = by / (dist || 1);

      if (b.type === 'melee') {
        if (dist > b.attackRange) {
          moveWithCollision(b, ux * b.speed, 0, 26);
          moveWithCollision(b, 0, uy * b.speed, 26);
        } else if (b.attackCooldown <= 0) {
          damagePlayer(b.attackDamage);
          b.attackCooldown = 60;
        }
        if (b.attackCooldown > 0) b.attackCooldown--;
      } else if (b.type === 'ranged') {
        if (dist > 90) {
          moveWithCollision(b, ux * b.speed, 0, 28);
          moveWithCollision(b, 0, uy * b.speed, 28);
        } else if (dist < 60) {
          moveWithCollision(b, -ux * b.speed * 0.7, 0, 28);
          moveWithCollision(b, 0, -uy * b.speed * 0.7, 28);
        }
        if (b.attackCooldown > 0) b.attackCooldown--;
        if (b.attackCooldown <= 0 && dist < b.attackRange) {
          enemyProjectiles.push({
            x: b.x, y: b.y,
            vx: ux * 3.4, vy: uy * 3.4,
            type: 'web', angle: Math.atan2(uy, ux), life: 120
          });
          b.attackCooldown = 90;
        }
      }
    }

    // вражеские снаряды
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
      const pr = enemyProjectiles[i];
      pr.x += pr.vx; pr.y += pr.vy; pr.life--;
      if (isWallAt(pr.x, pr.y)) { enemyProjectiles.splice(i, 1); continue; }
      if (Math.abs(player.x - pr.x) < 18 && Math.abs(player.y - pr.y) < 18) {
        damagePlayer(1); enemyProjectiles.splice(i, 1); continue;
      }
      if (pr.life <= 0) enemyProjectiles.splice(i, 1);
    }

    // сундуки
    for (const ch of chests) {
      if (ch.opened) continue;
      if (Math.abs(player.x - ch.x) < 26 && Math.abs(player.y - ch.y) < 26) {
        ch.opened = true;
        effects.push({ type:'chestOpen', x:ch.x, y:ch.y, life:24, maxLife:24 });
        if (ch.reward === 'bread') RL.giveBread();
        else if (ch.reward === 'totem') RL.giveTotem();
      }
    }

    // === ИНВЕНТАРЬ: подбор предметов с земли ===
    if (RL.updateInventory) RL.updateInventory();

    updateBossBar();
  }

  // ====== HP-БАР БОССА ======
  let bossBarEl = null, bossBarName = null, bossBarFill = null;
  function ensureBossBar() {
    if (bossBarEl) return;
    bossBarEl = document.createElement('div');
    bossBarEl.id = 'bossBar';
    bossBarName = document.createElement('div');
    bossBarName.className = 'bossName';
    const track = document.createElement('div');
    track.className = 'bossBarTrack';
    bossBarFill = document.createElement('div');
    bossBarFill.className = 'bossBarFill';
    track.appendChild(bossBarFill);
    bossBarEl.appendChild(bossBarName);
    bossBarEl.appendChild(track);
    document.getElementById('gameWrap').appendChild(bossBarEl);
  }
  function updateBossBar() {
    ensureBossBar();
    let active = null;
    for (const b of bosses) if (b.alive && b.aggro) { active = b; break; }
    if (!active) { bossBarEl.classList.remove('show'); return; }
    bossBarEl.classList.add('show');
    bossBarName.textContent = active.name;
    bossBarFill.style.width = (Math.max(0, active.hp / active.maxHp) * 100) + '%';
  }

  // ====== ОТРИСОВКА ======
  function draw() {
    ctx.fillStyle = '#1a2e1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    const startX = -camera.x % TILE;
    for (let x = startX; x < canvas.width; x += TILE) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    const startY = -camera.y % TILE;
    for (let y = startY; y < canvas.height; y += TILE) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    // стены
    const tx0 = Math.max(0, Math.floor(camera.x / TILE));
    const ty0 = Math.max(0, Math.floor(camera.y / TILE));
    const tx1 = Math.min(MAP_W - 1, Math.ceil((camera.x + canvas.width) / TILE));
    const ty1 = Math.min(MAP_H - 1, Math.ceil((camera.y + canvas.height) / TILE));
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (map[ty][tx] !== 1) continue;
        const wx = tx * TILE - camera.x;
        const wy = ty * TILE - camera.y;
        ctx.fillStyle = '#3a3a52'; ctx.fillRect(wx, wy, TILE, TILE);
        ctx.fillStyle = '#55557a'; ctx.fillRect(wx, wy, TILE, 6);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(wx, wy + TILE - 4, TILE, 4);
      }
    }

    // сундуки
    for (const ch of chests) {
      const px = ch.x - camera.x, py = ch.y - camera.y;
      ctx.save();
      if (ch.opened) ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#8a5a1a'; ctx.fillRect(px - 12, py - 8, 24, 18);
      ctx.fillStyle = '#b87a2a'; ctx.fillRect(px - 12, py - 12, 24, 6);
      ctx.fillStyle = ch.opened ? '#555' : '#ffd76b';
      ctx.fillRect(px - 3, py - 4, 6, 6);
      ctx.restore();
    }

    // === ИНВЕНТАРЬ: предметы на земле (до боссов/игрока — они ниже) ===
    if (RL.drawWorldItems) RL.drawWorldItems(ctx, camera);

    // боссы/мобы
    for (const b of bosses) {
      if (!b.alive) continue;
      const px = Math.round(b.x - camera.x), py = Math.round(b.y - camera.y);
      const img = RL.images[b.key], s = RL.SPR[b.key];
      ctx.save();
      if (b.hitFlash > 0) ctx.globalAlpha = 0.6;
      if (img && s) {
        let f = 0;
        if (b.key === 'pauk') f = b.animFrame % s.frames;
        const col = f % s.cols, row = Math.floor(f / s.cols);
        const dw = s.fw * 2, dh = s.fh * 2;
        ctx.drawImage(img, col * s.fw, row * s.fh, s.fw, s.fh, px - dw/2, py - dh/2, dw, dh);
      } else {
        ctx.fillStyle = b.key === 'zombi' ? '#5a8a3a' : '#3a2a5a';
        ctx.fillRect(px - b.w/2, py - b.h/2, b.w, b.h);
      }
      ctx.restore();
      const barW = 36, barH = 4;
      const bx = px - barW/2, by = py - b.h/2 - 10;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = '#ff3b5c';
      ctx.fillRect(bx, by, barW * Math.max(0, b.hp / b.maxHp), barH);
    }

    // игрок
    const DRAW_SIZE = 64, half = DRAW_SIZE / 2;
    const pImg = RL.images.player;
    const px = Math.round(player.x - camera.x);
    const py = Math.round(player.y - camera.y);
    if (pImg) {
      const s = RL.SPR.player;
      const f = player.animFrame % s.frames;
      const col = f % s.cols, row = Math.floor(f / s.cols);
      ctx.save();
      ctx.translate(px, py);
      if (player.dir === 'up')         ctx.rotate(Math.PI);
      else if (player.dir === 'left')  ctx.rotate(Math.PI / 2);
      else if (player.dir === 'right') ctx.rotate(-Math.PI / 2);
      ctx.drawImage(pImg, col * s.fw, row * s.fh, s.fw, s.fh, -half, -half, DRAW_SIZE, DRAW_SIZE);
      ctx.restore();
    } else {
      ctx.fillStyle = '#ff5a5a';
      ctx.fillRect(px - half, py - half, DRAW_SIZE, DRAW_SIZE);
    }

    // === СЕТЬ: удалённый игрок (поверх обычного игрока) ===
    if (RL.net && RL.net.remote.connected) RL.net.drawRemote(ctx, camera);

    // снаряды
    const allProj = projectiles.concat(enemyProjectiles);
    for (const pr of allProj) {
      const ppx = pr.x - camera.x, ppy = pr.y - camera.y;
      if (pr.type === 'arrow') {
        if (RL.images.arrow) {
          ctx.save(); ctx.translate(ppx, ppy); ctx.rotate(pr.angle);
          ctx.drawImage(RL.images.arrow, -16, -16, 32, 32); ctx.restore();
        } else {
          ctx.save(); ctx.translate(ppx, ppy); ctx.rotate(pr.angle);
          ctx.strokeStyle = '#ffd76b'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.stroke(); ctx.restore();
        }
      } else if (pr.type === 'spear') {
        if (RL.images.spear) {
          ctx.save(); ctx.translate(ppx, ppy); ctx.rotate(pr.angle);
          ctx.drawImage(RL.images.spear, 0, 0, 32, 32, -16, -16, 32, 32); ctx.restore();
        } else {
          ctx.save(); ctx.translate(ppx, ppy); ctx.rotate(pr.angle);
          ctx.strokeStyle = '#ffb070'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(18, 0); ctx.stroke(); ctx.restore();
        }
      } else if (pr.type === 'web') {
        ctx.save(); ctx.translate(ppx, ppy); ctx.rotate(pr.angle);
        ctx.fillStyle = '#c8b8ff'; ctx.shadowColor = '#c8b8ff'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    }

    // эффекты
    for (const ef of effects) {
      const epx = ef.x - camera.x, epy = ef.y - camera.y;
      const alpha = ef.life / ef.maxLife;
      if (ef.type === 'slash') {
        ctx.save(); ctx.translate(epx, epy); ctx.rotate(ef.angle);
        ctx.globalAlpha = alpha; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6;
        ctx.shadowColor = '#c8b0ff'; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(0, 0, 34, -0.9, 0.9); ctx.stroke(); ctx.restore();
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      } else if (ef.type === 'totemFlash') {
        ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = '#ffd76b'; ctx.lineWidth = 6;
        ctx.shadowColor = '#ffd76b'; ctx.shadowBlur = 24;
        ctx.beginPath(); ctx.arc(epx, epy, 30 + (1 - alpha) * 40, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      } else if (ef.type === 'bossDie') {
        ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = '#ff3b5c'; ctx.lineWidth = 8;
        ctx.shadowColor = '#ff3b5c'; ctx.shadowBlur = 30;
        ctx.beginPath(); ctx.arc(epx, epy, 20 + (1 - alpha) * 80, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      } else if (ef.type === 'chestOpen') {
        ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = '#ffd76b'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(epx, epy, 14 + (1 - alpha) * 24, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        ctx.globalAlpha = 1;
      }
    }

    // зарядка лука
    if (RL.bowCharging || RL.bowCharge > 0) {
      const cx = canvas.width / 2, cy = canvas.height / 2, radius = 42;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, cy, radius, -Math.PI/2, Math.PI*1.5); ctx.stroke();
      const grad = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
      grad.addColorStop(0, '#7cf0ff'); grad.addColorStop(1, '#ffd76b');
      ctx.strokeStyle = RL.bowCharge >= 1 ? '#ffffff' : grad;
      ctx.lineWidth = 8;
      ctx.shadowColor = RL.bowCharge >= 1 ? '#ffffff' : '#7cf0ff';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI/2, -Math.PI/2 + Math.PI*2*RL.bowCharge);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(Math.round(RL.bowCharge * 100) + '%', cx, cy);
      ctx.restore();
    }
  }

  function loop() {
    update();
    draw();
    RL.renderHotbar();
    requestAnimationFrame(loop);
  }

  // ====== СТАРТ ======
  buildMap();
  RL.buildHotbar();
  RL.buildHearts();
  RL.buildHunger();
  RL.updateOffhandVisual();

  spawnBosses();
  spawnChests();

  const spot = findFreeSpot(Math.floor(WORLD_W / 2 / TILE), Math.floor(WORLD_H / 2 / TILE));
  player.x = spot.x;
  player.y = spot.y;

  loop();
})(window.Roguelike);
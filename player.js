// ====== ИГРОК, ДЖОЙСТИК, ДЕЙСТВИЯ ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  const player = {
    x: RL.WORLD_W / 2,
    y: RL.WORLD_H / 2,
    speed: 2.4,
    dir: 'down',
    moving: false,
    animFrame: 0,
    animTick: 0
  };
  RL.player = player;

  const projectiles = [];
  RL.projectiles = projectiles;

  // ====== ДЖОЙСТИК ======
  const joyBase = document.getElementById('joyBase');
  const joyKnob = document.getElementById('joyKnob');
  const joyZone = document.getElementById('joystick');

  let joyActive = false;
  let joyCenterX = 0, joyCenterY = 0;
  let joyVecX = 0, joyVecY = 0; // нормализованный вектор (-1..1)
  const JOY_MAX_RADIUS = 50;

  function joyStart(e) {
    e.preventDefault();
    const rect = joyZone.getBoundingClientRect();
    joyCenterX = rect.left + rect.width / 2;
    joyCenterY = rect.top + rect.height / 2;
    joyActive = true;
    joyMove(e);
  }

  function joyMove(e) {
    if (!joyActive) return;
    e.preventDefault();
    const cx = e.clientX - joyCenterX;
    const cy = e.clientY - joyCenterY;
    let len = Math.hypot(cx, cy);
    let nx = cx, ny = cy;
    if (len > JOY_MAX_RADIUS) {
      nx = (cx / len) * JOY_MAX_RADIUS;
      ny = (cy / len) * JOY_MAX_RADIUS;
      len = JOY_MAX_RADIUS;
    }
    joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
    joyVecX = nx / JOY_MAX_RADIUS;
    joyVecY = ny / JOY_MAX_RADIUS;
  }

  function joyEnd() {
    if (!joyActive) return;
    joyActive = false;
    joyKnob.style.transform = 'translate(0px, 0px)';
    joyVecX = 0;
    joyVecY = 0;
  }

  joyBase.addEventListener('pointerdown', joyStart);
  window.addEventListener('pointermove', joyMove);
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
    if (e.key === 'h' || e.key === 'H') RL.damagePlayer(1);
    if (e.key === 'j' || e.key === 'J') RL.damagePlayer(99);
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
  let actionCooldown = 0;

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
      for (const b of RL.bosses) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - sx, b.y - sy) < 46) RL.damageBoss(b, 2);
      }
      RL.effects.push({ type:'slash', x:sx, y:sy, angle:d.angle, life:12, maxLife:12 });
    }
  }

  function releaseAction() {
    const item = RL.hotbarItems[RL.getActiveSlot()];
    if (!item || item.key !== 'bow') return;
    if (!RL.bowCharging) return;
    RL.bowCharging = false;
    const s = RL.SPR.bow;
    RL.bowReleaseAnim = { frame: Math.min(RL.BOW_FULL_FRAME, s.frames - 1), total: s.frames, tick: 0 };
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

  actionBtn.addEventListener('pointerdown', e => { e.preventDefault(); startAction(); });
  actionBtn.addEventListener('pointerup', e => { e.preventDefault(); releaseAction(); });
  actionBtn.addEventListener('pointercancel', () => releaseAction());
  actionBtn.addEventListener('pointerleave', () => releaseAction());

  function dirVector() {
    if (player.dir === 'up')    return { x:0, y:-1, angle:-Math.PI/2 };
    if (player.dir === 'down')  return { x:0, y:1,  angle:Math.PI/2 };
    if (player.dir === 'left')  return { x:-1, y:0, angle:Math.PI };
    return { x:1, y:0, angle:0 };
  }

  // ====== ОБНОВЛЕНИЕ ИГРОКА ======
  function updatePlayer() {
    if (RL.isDead()) return;

    if (actionCooldown > 0) actionCooldown--;

    if (RL.actionAnim) {
      RL.actionAnim.tick++;
      if (RL.actionAnim.tick % 4 === 0) {
        RL.actionAnim.frame++;
        if (RL.actionAnim.frame >= RL.actionAnim.total) RL.actionAnim = null;
      }
    }
    if (RL.bowCharging) {
      RL.bowCharge += 0.018;
      if (RL.bowCharge > 1) RL.bowCharge = 1;
    }
    if (RL.bowReleaseAnim) {
      RL.bowReleaseAnim.tick++;
      if (RL.bowReleaseAnim.tick % 4 === 0) {
        RL.bowReleaseAnim.frame++;
        if (RL.bowReleaseAnim.frame >= RL.bowReleaseAnim.total) RL.bowReleaseAnim = null;
      }
    }

    // направление: джойстик имеет приоритет, потом клавиши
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
      // нормализуем если больше 1 (клавиши), джойстик уже ограничен 1
      if (mag > 1) { dx /= mag; dy /= mag; }
      const speedMul = Math.min(1, mag);
      const stepX = dx * player.speed * speedMul;
      const stepY = dy * player.speed * speedMul;

      // ДВИЖЕНИЕ С КОЛЛИЗИЕЙ
      RL.moveWithCollision(player, stepX, 0, 22);
      RL.moveWithCollision(player, 0, stepY, 22);

      // Направление взгляда (исправлено: up = вверх и т.д.)
      if (Math.abs(dx) > Math.abs(dy)) player.dir = dx > 0 ? 'right' : 'left';
      else player.dir = dy > 0 ? 'down' : 'up';

      player.animTick++;
      if (player.animTick >= 10) {
        player.animTick = 0;
        player.animFrame = (player.animFrame + 1) % 2;
      }
    } else {
      player.animFrame = 0;
      player.animTick = 0;
    }

    player.x = Math.max(16, Math.min(RL.WORLD_W - 16, player.x));
    player.y = Math.max(16, Math.min(RL.WORLD_H - 16, player.y));
  }

  RL.updatePlayer = updatePlayer;
  RL.dirVector = dirVector;
})(window.Roguelike);
// ====== МОБЫ, БОССЫ, СУНДУКИ ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  const bosses = [];
  const chests = [];
  const enemyProjectiles = [];

  function spawnBosses() {
    const zSpot = RL.findFreeSpot(4, 9);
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

    const pSpot = RL.findFreeSpot(24, 9);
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
  }

  // Обычные мобы (немного, чтобы не толпа)
  function spawnMobs() {
    const spots = [
      [8, 11], [18, 6], [12, 17], [22, 12]
    ];
    for (const [tx, ty] of spots) {
      const spot = RL.findFreeSpot(tx, ty);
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
      const spot = RL.findFreeSpot(d.tx, d.ty);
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
      RL.effects.push({ type:'bossDie', x:boss.x, y:boss.y, life:30, maxLife:30 });
      if (Math.random() < 0.3 && !RL.hasTotemInWorld()) {
        RL.giveTotem();
      } else {
        RL.giveBread();
      }
      RL.showToast(boss.name + ' повержен!');
    }
  }

  function updateBosses(player, damagePlayer) {
    for (const b of bosses) {
      if (!b.alive) continue;
      if (b.hitFlash > 0) b.hitFlash--;

      const dx = player.x - b.x;
      const dy = player.y - b.y;
      const dist = Math.hypot(dx, dy);

      if (!b.aggro && dist < b.aggroRange) b.aggro = true;

      if (b.key === 'pauk') {
        b.animTick++;
        if (b.animTick >= 14) { b.animTick = 0; b.animFrame = (b.animFrame + 1) % 2; }
      }

      if (!b.aggro) continue;

      const ux = dx / (dist || 1);
      const uy = dy / (dist || 1);

      if (b.type === 'melee') {
        if (dist > b.attackRange) {
          // движение с коллизией (не проходит через стены, скользит)
          RL.moveWithCollision(b, ux * b.speed, 0, 26);
          RL.moveWithCollision(b, 0, uy * b.speed, 26);
        } else if (b.attackCooldown <= 0) {
          damagePlayer(b.attackDamage);
          b.attackCooldown = 60;
        }
        if (b.attackCooldown > 0) b.attackCooldown--;
      } else if (b.type === 'ranged') {
        if (dist > 90) {
          RL.moveWithCollision(b, ux * b.speed, 0, 28);
          RL.moveWithCollision(b, 0, uy * b.speed, 28);
        } else if (dist < 60) {
          RL.moveWithCollision(b, -ux * b.speed * 0.7, 0, 28);
          RL.moveWithCollision(b, 0, -uy * b.speed * 0.7, 28);
        }
        if (b.attackCooldown > 0) b.attackCooldown--;
        if (b.attackCooldown <= 0 && dist < b.attackRange) {
          enemyProjectiles.push({
            x: b.x, y: b.y,
            vx: ux * 3.4, vy: uy * 3.4,
            type: 'web', angle: Math.atan2(uy, ux),
            life: 120
          });
          b.attackCooldown = 90;
        }
      }
    }

    // вражеские снаряды
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
      const pr = enemyProjectiles[i];
      pr.x += pr.vx; pr.y += pr.vy; pr.life--;
      if (RL.isWallAt(pr.x, pr.y)) { enemyProjectiles.splice(i, 1); continue; }
      if (Math.abs(player.x - pr.x) < 18 && Math.abs(player.y - pr.y) < 18) {
        damagePlayer(1);
        enemyProjectiles.splice(i, 1); continue;
      }
      if (pr.life <= 0) enemyProjectiles.splice(i, 1);
    }
  }

  function updateChests(player, giveBread, giveTotem) {
    for (const ch of chests) {
      if (ch.opened) continue;
      if (Math.abs(player.x - ch.x) < 26 && Math.abs(player.y - ch.y) < 26) {
        ch.opened = true;
        RL.effects.push({ type:'chestOpen', x:ch.x, y:ch.y, life:24, maxLife:24 });
        if (ch.reward === 'bread') giveBread();
        else if (ch.reward === 'totem') giveTotem();
      }
    }
  }

  RL.bosses = bosses;
  RL.chests = chests;
  RL.enemyProjectiles = enemyProjectiles;
  RL.spawnBosses = spawnBosses;
  RL.spawnMobs = spawnMobs;
  RL.spawnChests = spawnChests;
  RL.damageBoss = damageBoss;
  RL.updateBosses = updateBosses;
  RL.updateChests = updateChests;
})(window.Roguelike);
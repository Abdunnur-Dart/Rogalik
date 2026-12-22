// ====== КАРТА И КОЛЛИЗИИ ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  const TILE = 32;
  const WORLD_W = 900;
  const WORLD_H = 700;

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
      for (let y = wy; y < wy + wh; y++) {
        for (let x = wx; x < wx + ww; x++) {
          if (y >= 0 && y < MAP_H && x >= 0 && x < MAP_W) map[y][x] = 1;
        }
      }
    }
  }

  function isWallAt(wx, wy) {
    const tx = Math.floor(wx / TILE);
    const ty = Math.floor(wy / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return true;
    return map[ty][tx] === 1;
  }

  // Проверка коллизии квадрата size×size с центром (x,y)
  function collides(x, y, size) {
    const h = size / 2;
    return isWallAt(x - h, y - h) || isWallAt(x + h, y - h) ||
           isWallAt(x - h, y + h) || isWallAt(x + h, y + h);
  }

  // Поиск ближайшего свободного тайла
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

  // Плавное скольжение вдоль стен (пробуем X, потом Y, потом обход)
  function moveWithCollision(ent, dx, dy, size) {
    let moved = false;
    const nx = ent.x + dx;
    if (!collides(nx, ent.y, size)) { ent.x = nx; moved = true; }
    const ny = ent.y + dy;
    if (!collides(ent.x, ny, size)) { ent.y = ny; moved = true; }
    return moved;
  }

  RL.TILE = TILE;
  RL.WORLD_W = WORLD_W;
  RL.WORLD_H = WORLD_H;
  RL.MAP_W = MAP_W;
  RL.MAP_H = MAP_H;
  RL.map = map;
  RL.buildMap = buildMap;
  RL.isWallAt = isWallAt;
  RL.collides = collides;
  RL.findFreeSpot = findFreeSpot;
  RL.moveWithCollision = moveWithCollision;
})(window.Roguelike);
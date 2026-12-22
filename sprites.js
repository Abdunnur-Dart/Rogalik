// ====== СПРАЙТЫ И ЗАГРУЗКА ИЗОБРАЖЕНИЙ ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  const SPR = {
    player: { file:'assets/player.png', fw:32, fh:32, cols:2, rows:1, frames:2 },
    spear:  { file:'assets/spear.png',  fw:32, fh:32, cols:2, rows:2, frames:4 },
    sword:  { file:'assets/sword.png',  fw:32, fh:32, cols:2, rows:2, frames:3 },
    bow:    { file:'assets/bow.png',    fw:32, fh:32, cols:3, rows:2, frames:6 },
    arrow:  { file:'assets/arrow.png',  fw:32, fh:32, cols:1, rows:1, frames:1 },

    // боссы (имена файлов — как на твоих скринах)
    zombi:  { file:'assets/Zombi.png',  fw:32, fh:32, cols:1, rows:1, frames:1 },
    pauk:   { file:'assets/Pauk.png',   fw:32, fh:64, cols:2, rows:1, frames:2 }
  };

  const images = {};
  for (const key in SPR) {
    const img = new Image();
    img.src = SPR[key].file;
    img.onload = () => { images[key] = img; };
  }

  RL.SPR = SPR;
  RL.images = images;
})(window.Roguelike);
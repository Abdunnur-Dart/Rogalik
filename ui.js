// ====== UI: ХОТБАР, СЕРДЕЧКИ, ГОЛОД, ТОСТ, ЭКРАН СМЕРТИ ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  const SLOT_COUNT = 8;
  const MAX_HP = 3;
  const MAX_HUNGER = 3;

  // --- Состояние ---
  const hotbarItems = [
    { key:'spear', name:'Копьё' },
    { key:'sword', name:'Меч' },
    { key:'bow',   name:'Лук' },
    { key:'totem', name:'Тотем' },
    { key:'bread', name:'Хлеб' },
    null, null, null
  ];
  let activeSlot = 0;
  let offhandItem = null;
  let hp = 3;
  let hunger = 3;
  let dead = false;
  let totemInWorld = false; // один тотем в мире

  // --- DOM ---
  const hotbarEl = document.getElementById('hotbar');
  const offhandEl = document.getElementById('offhandSlot');
  const heartsEl = document.getElementById('hearts');
  const hungerEl = document.getElementById('hunger');
  const toastEl = document.getElementById('toast');
  const deathScreen = document.getElementById('deathScreen');
  const respawnBtn = document.getElementById('respawnBtn');

  const slotCanvases = [];
  const slotEls = [];
  const heartCanvases = [];
  const breadCanvases = [];
  let offhandSlotCanvas = null;

  let toastTimer = null;
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1200);
  }

  // ====== ИКОНКИ ======
  function drawTotemIcon(c, size) {
    c.clearRect(0, 0, size, size);
    const px = size / 16;
    const draw = (x, y, w, h) => c.fillRect(x * px, y * px, w * px, h * px);

    c.fillStyle = 'rgba(0,0,0,0.35)';
    draw(2, 3, 12, 10);

    c.fillStyle = '#ffd76b';
    draw(2, 2, 4, 2); draw(10, 2, 4, 2);
    draw(1, 4, 6, 3); draw(9, 4, 6, 3);
    draw(1, 7, 14, 3);
    draw(2, 10, 12, 2);
    draw(4, 12, 8, 2);
    draw(6, 14, 4, 2);

    c.fillStyle = '#fff6c8';
    draw(3, 3, 3, 2);
    draw(2, 5, 2, 2);

    c.fillStyle = '#b8862a';
    draw(4, 13, 8, 1);
    draw(6, 15, 4, 1);
  }

  function drawBreadItem(c, size) {
    c.clearRect(0, 0, size, size);
    const px = size / 16;
    const draw = (x, y, w, h) => c.fillRect(x * px, y * px, w * px, h * px);

    c.fillStyle = 'rgba(0,0,0,0.35)';
    draw(2, 7, 12, 6);

    c.fillStyle = '#d9a24a';
    draw(2, 6, 12, 5);
    draw(3, 5, 10, 1);
    draw(4, 11, 8, 1);

    c.fillStyle = '#b87a2a';
    draw(3, 5, 10, 1);
    draw(2, 6, 12, 1);

    c.fillStyle = '#ffe0a0';
    draw(4, 7, 3, 1);
    draw(8, 7, 2, 1);

    c.fillStyle = '#8a5a1a';
    draw(5, 9, 2, 1);
    draw(9, 9, 2, 1);
  }

  function drawHeart(c, size, filled) {
    c.clearRect(0, 0, size, size);
    const px = size / 16;
    const draw = (x, y, w, h) => c.fillRect(x * px, y * px, w * px, h * px);

    c.fillStyle = filled ? '#ff3b5c' : '#4a4a55';
    c.strokeStyle = filled ? '#ffd76b' : '#6a6a78';
    c.lineWidth = 2;

    draw(2, 2, 4, 2); draw(10, 2, 4, 2);
    draw(1, 4, 6, 3); draw(9, 4, 6, 3);
    draw(1, 7, 14, 3);
    draw(2, 10, 12, 2);
    draw(4, 12, 8, 2);
    draw(6, 14, 4, 2);

    if (filled) {
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(3 * px, 3 * px, 2 * px, 2 * px);
    } else {
      c.fillStyle = '#2e2e38';
      draw(3, 4, 10, 6);
    }
  }

  function drawBread(c, size, filled) {
    c.clearRect(0, 0, size, size);
    const px = size / 16;
    const draw = (x, y, w, h) => c.fillRect(x * px, y * px, w * px, h * px);

    if (filled) {
      c.fillStyle = '#d9a24a';
      draw(2, 6, 12, 5);
      draw(3, 5, 10, 1);
      draw(4, 11, 8, 1);
      c.fillStyle = '#b87a2a';
      draw(3, 5, 10, 1);
      draw(2, 6, 12, 1);
      c.fillStyle = '#ffe0a0';
      draw(4, 7, 3, 1);
      draw(8, 7, 2, 1);
      c.fillStyle = '#8a5a1a';
      draw(5, 9, 2, 1);
      draw(9, 9, 2, 1);
    } else {
      c.fillStyle = '#4a4a55';
      draw(2, 6, 12, 5);
      draw(3, 5, 10, 1);
      draw(4, 11, 8, 1);
      c.fillStyle = '#2e2e38';
      draw(4, 7, 8, 3);
    }
  }

  // ====== ХОТБАР ======
  function buildHotbar() {
    hotbarEl.innerHTML = '';
    slotCanvases.length = 0;
    slotEls.length = 0;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot' + (i === activeSlot ? ' active' : '');
      slotEls[i] = slot;

      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = i + 1;
      slot.appendChild(num);

      const item = hotbarItems[i];
      if (item) {
        const cv = document.createElement('canvas');
        cv.width = 32; cv.height = 32;
        slot.appendChild(cv);
        slotCanvases[i] = cv;
      } else {
        const empty = document.createElement('span');
        empty.className = 'empty';
        empty.textContent = '·';
        slot.appendChild(empty);
        slotCanvases[i] = null;
      }
      slot.addEventListener('click', () => onSlotClick(i));
      hotbarEl.appendChild(slot);
    }
    positionOffhand();
  }

  function positionOffhand() {
    const slot4 = slotEls[3];
    if (!slot4) return;
    const rect = slot4.getBoundingClientRect();
    const wrapRect = document.getElementById('gameWrap').getBoundingClientRect();
    offhandEl.style.left = (rect.left - wrapRect.left) + 'px';
    offhandEl.style.top = (rect.top - wrapRect.top - rect.height - 6) + 'px';
    offhandEl.style.bottom = 'auto';
  }

  function findFirstNonEmptySlot() {
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (hotbarItems[i]) return i;
    }
    return -1;
  }

  function onSlotClick(i) {
    const item = hotbarItems[i];
    if (!item) { setActive(i); return; }

    if (item.key === 'totem') {
      RL.moveTotemToOffhand(i);
      return;
    }

    if (item.key === 'bread') {
      if (activeSlot === i) RL.eatBread();
      else setActive(i);
      return;
    }

    setActive(i);
  }

  offhandEl.addEventListener('click', () => {
    if (!offhandItem) return;
    let target = -1;
    if (!hotbarItems[3]) target = 3;
    else {
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (!hotbarItems[i]) { target = i; break; }
      }
    }
    if (target === -1) return;
    hotbarItems[target] = offhandItem;
    offhandItem = null;
    rebuildSlotVisual(target);
    updateOffhandVisual();
  });

  function rebuildSlotVisual(i) {
    const slot = slotEls[i];
    if (!slot) return;
    const num = slot.querySelector('.num');
    slot.innerHTML = '';
    if (num) slot.appendChild(num);
    else {
      const n = document.createElement('span');
      n.className = 'num'; n.textContent = i + 1;
      slot.appendChild(n);
    }
    const item = hotbarItems[i];
    if (item) {
      const cv = document.createElement('canvas');
      cv.width = 32; cv.height = 32;
      slot.appendChild(cv);
      slotCanvases[i] = cv;
    } else {
      const empty = document.createElement('span');
      empty.className = 'empty'; empty.textContent = '·';
      slot.appendChild(empty);
      slotCanvases[i] = null;
    }
    drawSlot(i);
  }

  function updateOffhandVisual() {
    offhandEl.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = 'Л';
    offhandEl.appendChild(label);

    if (offhandItem && offhandItem.key === 'totem') {
      const cv = document.createElement('canvas');
      cv.width = 32; cv.height = 32;
      cv.style.width = '32px'; cv.style.height = '32px';
      cv.style.imageRendering = 'pixelated';
      offhandEl.appendChild(cv);
      offhandSlotCanvas = cv;
      renderOffhand();
    } else {
      const empty = document.createElement('span');
      empty.className = 'empty'; empty.textContent = '·';
      offhandEl.appendChild(empty);
      offhandSlotCanvas = null;
    }
  }

  function setActive(i) {
    if (i < 0 || i >= SLOT_COUNT) return;
    activeSlot = i;
    slotEls.forEach((el, idx) => el.classList.toggle('active', idx === i));
    if (RL.onSlotChange) RL.onSlotChange();
  }

  // ====== СЕРДЕЧКИ И ГОЛОД ======
  function buildHearts() {
    heartsEl.innerHTML = '';
    heartCanvases.length = 0;
    for (let i = 0; i < MAX_HP; i++) {
      const cv = document.createElement('canvas');
      cv.width = 28; cv.height = 28;
      cv.className = 'heart';
      heartsEl.appendChild(cv);
      heartCanvases.push(cv);
    }
    renderHearts();
  }

  function renderHearts() {
    for (let i = 0; i < MAX_HP; i++) {
      drawHeart(heartCanvases[i].getContext('2d'), 28, i < hp);
    }
  }

  function buildHunger() {
    hungerEl.innerHTML = '';
    breadCanvases.length = 0;
    for (let i = 0; i < MAX_HUNGER; i++) {
      const cv = document.createElement('canvas');
      cv.width = 28; cv.height = 28;
      cv.className = 'breadIcon';
      hungerEl.appendChild(cv);
      breadCanvases.push(cv);
    }
    renderHunger();
  }

  function renderHunger() {
    for (let i = 0; i < MAX_HUNGER; i++) {
      drawBread(breadCanvases[i].getContext('2d'), 28, i < hunger);
    }
  }

  // ====== ПОЕДАНИЕ ХЛЕБА ======
  RL.eatBread = function () {
    if (dead) return;
    if (hunger >= MAX_HUNGER) {
      showToast('Здоровье уже полное');
      return;
    }
    hunger = Math.min(MAX_HUNGER, hunger + 1);
    hp = Math.min(hunger, MAX_HP);
    renderHearts();
    renderHunger();
    showToast('+1 хлеб (голод +1)');
  };

  // ====== УРОН ======
  RL.applyDamage = function (amount) {
    if (dead) return;
    const before = hp;
    hp = Math.max(0, hp - amount);
    const lost = before - hp;
    hunger = Math.max(0, hunger - lost);
    renderHearts();
    renderHunger();
  };

  // ====== ЭКРАН СМЕРТИ ======
  function showDeathScreen() {
    if (dead) return;
    dead = true;
    deathScreen.classList.add('show');
  }
  RL.showDeathScreen = showDeathScreen;

  function respawn() {
    dead = false;
    hp = MAX_HP;
    hunger = MAX_HUNGER;
    renderHearts();
    renderHunger();
    deathScreen.classList.remove('show');
    if (offhandItem) RL.returnOffhandToHotbar();
    totemInWorld = false; // сброс лимита тотема
    showToast('Возрождение!');
  }

  respawnBtn.addEventListener('click', respawn);

  // ====== ОТРИСОВКА СЛОТОВ ======
  function drawSlot(i) {
    const item = hotbarItems[i];
    const cv = slotCanvases[i];
    if (!item || !cv) return;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, 32, 32);

    if (item.key === 'totem') { drawTotemIcon(c, 32); return; }
    if (item.key === 'bread') { drawBreadItem(c, 32); return; }

    const s = RL.SPR[item.key];
    const img = RL.images[item.key];
    if (!img || !s) return;

    let f = 0;
    if (item.key === 'bow') {
      if (RL.bowCharging) {
        const maxF = Math.min(RL.BOW_FULL_FRAME, s.frames - 1);
        f = Math.floor(RL.bowCharge * maxF);
      } else if (RL.bowReleaseAnim) {
        f = RL.bowReleaseAnim.frame % s.frames;
      } else {
        f = 0;
      }
    } else {
      if (RL.actionAnim && RL.actionAnim.slot === i) f = RL.actionAnim.frame % s.frames;
    }

    const col = f % s.cols;
    const row = Math.floor(f / s.cols);
    c.drawImage(img, col * s.fw, row * s.fh, s.fw, s.fh, 0, 0, 32, 32);
  }

  function renderOffhand() {
    if (!offhandSlotCanvas) return;
    const c = offhandSlotCanvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    if (offhandItem && offhandItem.key === 'totem') {
      drawTotemIcon(c, 32);
    } else {
      c.clearRect(0, 0, 32, 32);
    }
  }

  function renderHotbar() {
    for (let i = 0; i < SLOT_COUNT; i++) drawSlot(i);
    renderOffhand();
  }

  // ====== ПУБЛИЧНОЕ API ======
  RL.SLOT_COUNT = SLOT_COUNT;
  RL.MAX_HP = MAX_HP;
  RL.MAX_HUNGER = MAX_HUNGER;
  RL.hotbarItems = hotbarItems;

  RL.getActiveSlot = () => activeSlot;
  RL.getOffhandItem = () => offhandItem;
  RL.getHP = () => hp;
  RL.getHunger = () => hunger;
  RL.isDead = () => dead;

  RL.buildHotbar = buildHotbar;
  RL.buildHearts = buildHearts;
  RL.buildHunger = buildHunger;
  RL.renderHearts = renderHearts;
  RL.renderHunger = renderHunger;
  RL.renderHotbar = renderHotbar;
  RL.updateOffhandVisual = updateOffhandVisual;
  RL.rebuildSlotVisual = rebuildSlotVisual;
  RL.positionOffhand = positionOffhand;
  RL.showToast = showToast;
  RL.findFirstNonEmptySlot = findFirstNonEmptySlot;

  RL.moveTotemToOffhand = (slotIndex) => {
    const item = hotbarItems[slotIndex];
    if (!item || item.key !== 'totem') return false;
    if (offhandItem) return false;
    offhandItem = item;
    hotbarItems[slotIndex] = null;
    rebuildSlotVisual(slotIndex);
    updateOffhandVisual();
    if (activeSlot === slotIndex) {
      const next = findFirstNonEmptySlot();
      setActive(next === -1 ? 0 : next);
    }
    return true;
  };

  RL.clearOffhand = () => {
    offhandItem = null;
    updateOffhandVisual();
  };

  RL.returnOffhandToHotbar = () => {
    if (!offhandItem) return false;
    let target = -1;
    if (!hotbarItems[3]) target = 3;
    else {
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (!hotbarItems[i]) { target = i; break; }
      }
    }
    if (target === -1) return false;
    hotbarItems[target] = offhandItem;
    offhandItem = null;
    rebuildSlotVisual(target);
    updateOffhandVisual();
    return true;
  };

  RL.setActive = setActive;
  RL.setHP = (v) => {
    hp = Math.max(0, Math.min(MAX_HP, v));
    hunger = Math.min(hunger, hp);
    renderHearts();
    renderHunger();
  };

  // ====== БОНУСЫ ДЛЯ КАРТЫ (сундуки) ======
  RL.giveBread = function () {
    if (dead) return;
    if (hunger >= MAX_HUNGER) {
      hp = Math.min(MAX_HP, hp + 1);
      renderHearts();
      showToast('Хлеб (лечение +1)');
      return;
    }
    hunger = Math.min(MAX_HUNGER, hunger + 1);
    hp = Math.min(hunger, MAX_HP);
    renderHearts();
    renderHunger();
    showToast('Хлеб из сундука!');
  };

  // ====== ОДИН ТОТЕМ В МИРЕ ======
  RL.hasTotemInWorld = () => totemInWorld;
  RL.consumeTotem = () => { totemInWorld = false; };

  RL.giveTotem = function () {
    if (dead) return;
    if (totemInWorld) { showToast('Тотем уже в мире!'); return; }
    totemInWorld = true;
    if (!offhandItem) {
      offhandItem = { key:'totem', name:'Тотем' };
      updateOffhandVisual();
      showToast('Тотем получен!');
      return;
    }
    for (let i = 0; i < SLOT_COUNT; i++) {
      if (!hotbarItems[i]) {
        hotbarItems[i] = { key:'totem', name:'Тотем' };
        rebuildSlotVisual(i);
        showToast('Тотем получен!');
        return;
      }
    }
    totemInWorld = false;
    showToast('Нет места для тотема');
  };
})(window.Roguelike);
// ====== ИНВЕНТАРЬ (20 слотов) + DROP/PICKUP ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  const INV_SIZE = 20; // 4x5
  const inventoryItems = new Array(INV_SIZE).fill(null);
  const worldItems = []; // {x, y, item, pickupDelay, bob}

  let panelOpen = false;
  let cursorItem = null;

  let panelEl, gridEl, toggleEl, cursorEl;
  const slotEls = [];

  // ===== ИНИЦИАЛИЗАЦИЯ =====
  function init() {
    panelEl  = document.getElementById('inventoryPanel');
    gridEl   = document.getElementById('inventoryGrid');
    toggleEl = document.getElementById('inventoryBtn');
    if (!panelEl) { console.warn('inventory UI not found'); return; }

    for (let i = 0; i < INV_SIZE; i++) {
      const slot = document.createElement('div');
      slot.className = 'inv-slot';
      slot.addEventListener('click', () => onInvClick(i));
      slot.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        dropFromInventory(i);
      });
      gridEl.appendChild(slot);
      slotEls.push(slot);
    }

    toggleEl.addEventListener('click', togglePanel);

    cursorEl = document.createElement('div');
    cursorEl.className = 'cursor-item';
    cursorEl.style.display = 'none';
    document.body.appendChild(cursorEl);

    document.addEventListener('mousemove', (e) => {
      if (cursorItem) {
        cursorEl.style.left = e.clientX + 'px';
        cursorEl.style.top  = e.clientY + 'px';
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'i' || e.key === 'I' || e.key === 'Tab') {
        e.preventDefault();
        togglePanel();
      }
      if (e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й') {
        dropFromHotbar(RL.getActiveSlot());
      }
    });

    // Right-click on hotbar → drop
    document.getElementById('hotbar').addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const slot = e.target.closest('.slot');
      if (!slot) return;
      const idx = Array.prototype.indexOf.call(slot.parentNode.children, slot);
      if (idx >= 0) dropFromHotbar(idx);
    });
  }

  // ===== ПАНЕЛЬ =====
  function togglePanel() {
    panelOpen = !panelOpen;
    panelEl.classList.toggle('open', panelOpen);
    if (panelOpen) renderInventory();
  }

  function renderInventory() {
    for (let i = 0; i < INV_SIZE; i++) drawInvSlot(i);
  }

  function drawInvSlot(i) {
    const el = slotEls[i];
    el.innerHTML = '';
    const item = inventoryItems[i];
    if (!item) return;
    const cv = makeIconCanvas(item);
    el.appendChild(cv);
  }

  // ===== ИКОНКИ =====
  function makeIconCanvas(item) {
    const cv = document.createElement('canvas');
    cv.width = 32; cv.height = 32;
    cv.style.imageRendering = 'pixelated';
    drawItemIcon(cv.getContext('2d'), item);
    return cv;
  }

  function drawItemIcon(ctx, item) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 32, 32);

    if (item.key === 'totem') {
      ctx.fillStyle = '#ffd76b';
      ctx.fillRect(6, 3, 20, 26);
      ctx.fillStyle = '#fff6c8';
      ctx.fillRect(9, 6, 8, 6);
      ctx.fillStyle = '#b8862a';
      ctx.fillRect(6, 25, 20, 4);
      return;
    }
    if (item.key === 'bread') {
      ctx.fillStyle = '#d9a24a';
      ctx.fillRect(3, 10, 26, 14);
      ctx.fillStyle = '#b87a2a';
      ctx.fillRect(5, 8, 22, 4);
      ctx.fillStyle = '#ffe0a0';
      ctx.fillRect(8, 12, 6, 4);
      return;
    }
    const s = RL.SPR[item.key];
    const img = RL.images[item.key];
    if (img && s) ctx.drawImage(img, 0, 0, s.fw, s.fh, 0, 0, 32, 32);
  }

  // ===== КЛИКИ / ПЕРЕМЕЩЕНИЕ =====
  function onInvClick(i) {
    if (cursorItem) {
      const temp = inventoryItems[i];
      inventoryItems[i] = cursorItem;
      cursorItem = temp;
      drawInvSlot(i);
      updateCursor();
    } else if (inventoryItems[i]) {
      cursorItem = inventoryItems[i];
      inventoryItems[i] = null;
      drawInvSlot(i);
      updateCursor();
    }
  }

  function updateCursor() {
    if (!cursorItem) { cursorEl.style.display = 'none'; cursorEl.innerHTML = ''; return; }
    cursorEl.style.display = 'block';
    cursorEl.innerHTML = '';
    cursorEl.appendChild(makeIconCanvas(cursorItem));
  }

  // ===== DROP =====
  function dropFromInventory(i) {
    const item = inventoryItems[i];
    if (!item) return;
    inventoryItems[i] = null;
    drawInvSlot(i);
    spawnWorldItem(item);
  }

  function dropFromHotbar(i) {
    if (i < 0 || i >= 8) return;
    const item = RL.hotbarItems[i];
    if (!item) return;
    RL.hotbarItems[i] = null;
    RL.rebuildSlotVisual(i);
    spawnWorldItem(item);
  }

  function spawnWorldItem(item) {
    const p = RL.player;
    const angle = Math.random() * Math.PI * 2;
    const dist  = 24 + Math.random() * 20;
    worldItems.push({
      x: p.x + Math.cos(angle) * dist,
      y: p.y + Math.sin(angle) * dist,
      item,
      pickupDelay: 40,
      bob: Math.random() * Math.PI * 2
    });
    RL.showToast('Выброшено: ' + item.name);
  }

  // ===== PICKUP =====
  function updateWorldItems() {
    const p = RL.player;
    for (let i = worldItems.length - 1; i >= 0; i--) {
      const wi = worldItems[i];
      wi.bob += 0.1;
      if (wi.pickupDelay > 0) { wi.pickupDelay--; continue; }
      if (Math.hypot(p.x - wi.x, p.y - wi.y) < 28) {
        if (tryAddItem(wi.item)) {
          worldItems.splice(i, 1);
          RL.showToast('Подобрано: ' + wi.item.name);
        }
      }
    }
  }

  function tryAddItem(item) {
    // сначала хотбар
    for (let i = 0; i < 8; i++) {
      if (!RL.hotbarItems[i]) {
        RL.hotbarItems[i] = item;
        RL.rebuildSlotVisual(i);
        return true;
      }
    }
    // потом инвентарь
    for (let i = 0; i < INV_SIZE; i++) {
      if (!inventoryItems[i]) {
        inventoryItems[i] = item;
        if (panelOpen) drawInvSlot(i);
        return true;
      }
    }
    return false;
  }

  // ===== РИСОВКА В МИРЕ =====
  function drawWorldItems(ctx, camera) {
    for (const wi of worldItems) {
      const px = Math.round(wi.x - camera.x);
      const py = Math.round(wi.y - camera.y + Math.sin(wi.bob) * 3);

      // тень
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(px, py + 12, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // свечение для редких
      if (wi.item.key === 'totem') {
        ctx.save();
        ctx.shadowColor = '#ffd76b';
        ctx.shadowBlur = 12;
        ctx.fillStyle = 'rgba(255,215,107,0.25)';
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const s = RL.SPR[wi.item.key];
      const img = RL.images[wi.item.key];
      if (img && s) {
        ctx.drawImage(img, 0, 0, s.fw, s.fh, px - 16, py - 16, 32, 32);
      } else {
        drawItemIcon(ctx, wi.item); // fallback для totem/bread
      }
    }
  }

  // ===== API =====
  RL.inventoryItems = inventoryItems;
  RL.worldItems = worldItems;
  RL.toggleInventory = togglePanel;
  RL.isInventoryOpen = () => panelOpen;
  RL.updateInventory = updateWorldItems;
  RL.drawWorldItems = drawWorldItems;
  RL.dropFromHotbar = dropFromHotbar;

  // хелпер для «слишком много тотемов»
  RL.countTotems = () => {
    let n = 0;
    if (RL.getOffhandItem() && RL.getOffhandItem().key === 'totem') n++;
    for (const it of RL.hotbarItems) if (it && it.key === 'totem') n++;
    for (const it of inventoryItems) if (it && it.key === 'totem') n++;
    for (const wi of worldItems) if (wi.item.key === 'totem') n++;
    return n;
  };

  // авто-инициализация
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.Roguelike);
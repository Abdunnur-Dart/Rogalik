// ====== СЕТЕВАЯ ИГРА (PvP через PeerJS) ======
window.Roguelike = window.Roguelike || {};

(function (RL) {
  let peer = null;
  let conn = null;
  let isHost = false;
  let syncTimer = null;
  let hostId = null;

  // --- Состояние удалённого игрока ---
  const remote = {
    connected: false,
    player: {
      x: 0, y: 0, dir: 'down', animFrame: 0, moving: false,
      hp: 3, maxHp: 3, // Для PvP: у гостя тоже есть HP
      name: 'ГОСТЬ'
    }
  };

  // --- Расширенные опции для PeerJS (решение проблемы network error) ---
  const PEER_OPTIONS = {
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' }
      ],
      sdpSemantics: 'unified-plan'
    },
    // Явно указываем альтернативные сигнальные серверы и увеличиваем таймауты
    host: '0.peerjs.com',
    port: 443,
    path: '/',
    secure: true,
    debug: 2 // Выводим подробные логи в консоль
  };

  // --- Инициализация UI ---
  function init() {
    const hostBtn = document.getElementById('hostBtn');
    const joinBtn = document.getElementById('joinBtn');
    const codeIn = document.getElementById('roomCodeInput');
    const codeShow = document.getElementById('roomCodeDisplay');
    const netBtn = document.getElementById('netBtn');
    const panel = document.getElementById('netPanel');

    if (!hostBtn) return; // Если верстка не загружена, выходим

    netBtn.addEventListener('click', () => panel.classList.toggle('open'));

    hostBtn.addEventListener('click', () => {
      if (typeof Peer === 'undefined') {
        RL.showToast('Ошибка: библиотека PeerJS не загружена. Проверьте интернет.');
        return;
      }
      hostGame(codeShow);
    });

    joinBtn.addEventListener('click', () => {
      const code = codeIn.value.trim().toUpperCase();
      if (code.length < 4) {
        RL.showToast('Введите код комнаты');
        return;
      }
      joinGame(code, codeShow);
    });
  }

  // --- СОЗДАНИЕ КОМНАТЫ (ХОСТ) ---
  function hostGame(codeShow) {
    if (peer) peer.destroy();
    isHost = true;

    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const fullId = 'roguelike-v1-' + code;

    peer = new Peer(fullId, PEER_OPTIONS);

    peer.on('open', () => {
      hostId = fullId;
      codeShow.textContent = 'Ваш код: ' + code;
      codeShow.style.display = 'block';
      RL.showToast('Комната создана. Ожидание гостя...');
    });

    peer.on('connection', (c) => {
      conn = c;
      setupConnection();
    });

    peer.on('error', (err) => {
      console.error('Ошибка PeerJS (хост):', err);
      RL.showToast('Ошибка сети. Попробуйте еще раз.');
    });
  }

  // --- ПОДКЛЮЧЕНИЕ К КОМНАТЕ (ГОСТЬ) ---
  function joinGame(code, codeShow) {
    if (peer) peer.destroy();
    isHost = false;
    hostId = 'roguelike-v1-' + code;

    peer = new Peer(PEER_OPTIONS); // Гость получает случайный ID

    peer.on('open', () => {
      conn = peer.connect(hostId);
      setupConnection();
    });

    peer.on('error', (err) => {
      console.error('Ошибка PeerJS (гость):', err);
      RL.showToast('Не удалось подключиться. Проверьте код и сеть.');
    });
  }

  // --- НАСТРОЙКА СОЕДИНЕНИЯ ---
  function setupConnection() {
    conn.on('open', () => {
      remote.connected = true;
      RL.showToast('Соединение установлено!');
      if (isHost) {
        // Хост начинает рассылку состояния
        startSync();
      } else {
        // Гость сообщает о себе
        conn.send({ type: 'hello', name: 'ГОСТЬ' });
      }
    });

    conn.on('data', handleData);

    conn.on('close', () => {
      remote.connected = false;
      remote.player = null;
      stopSync();
      RL.showToast('Соединение потеряно');
    });
  }

  // --- СИНХРОНИЗАЦИЯ (ТОЛЬКО ХОСТ) ---
  function startSync() {
    stopSync();
    syncTimer = setInterval(() => {
      if (!conn || !conn.open) return;

      // Хост отправляет ПОЛНОЕ состояние: своего игрока + удалённого
      const p = RL.player;
      conn.send({
        type: 'state',
        host: {
          x: p.x, y: p.y, dir: p.dir,
          animFrame: p.animFrame, moving: p.moving,
          hp: RL.getHP()
        },
        // Отправляем состояние гостя, каким его видит хост (для PvP)
        guest: remote.player ? {
          x: remote.player.x, y: remote.player.y,
          dir: remote.player.dir, animFrame: remote.player.animFrame,
          hp: remote.player.hp
        } : null
      });
    }, 50); // 20 раз в секунду
  }

  function stopSync() {
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
  }

  // --- ОБРАБОТКА ВХОДЯЩИХ ДАННЫХ ---
  function handleData(data) {
    if (data.type === 'hello') {
      // Хост получает приветствие от гостя
      remote.player.name = data.name;
      return;
    }

    if (data.type === 'state') {
      if (!isHost) {
        // ГОСТЬ получает состояние от хоста
        remote.player = {
          x: data.host.x, y: data.host.y, dir: data.host.dir,
          animFrame: data.host.animFrame, moving: data.host.moving,
          hp: data.host.hp, name: 'ХОСТ'
        };
        // Также гость обновляет своё локальное HP, если хост его изменил (например, урон)
        if (data.guest && data.guest.hp !== undefined) {
          RL.setHP(data.guest.hp);
        }
      }
      // Если хост получает 'state', он его игнорирует (он сам его источник)
    }

    // --- PvP: Обмен ударами ---
    if (data.type === 'attack') {
      if (isHost) {
        // Хост получает атаку от гостя, проверяет дистанцию и наносит урон себе
        const dist = Math.hypot(RL.player.x - remote.player.x, RL.player.y - remote.player.y);
        if (dist < 80) {
          RL.damagePlayer(data.damage || 1);
          RL.showToast('Вас атакует ГОСТЬ!');
        }
      } else {
        // Гость получает атаку от хоста
        const dist = Math.hypot(RL.player.x - remote.player.x, RL.player.y - remote.player.y);
        if (dist < 80) {
          RL.damagePlayer(data.damage || 1);
          RL.showToast('Вас атакует ХОСТ!');
        }
      }
    }
  }

  // --- ОТПРАВКА АТАКИ (вызывается из game.js) ---
  function sendAttack(damage) {
    if (!conn || !conn.open) return;
    conn.send({ type: 'attack', damage: damage });
  }

  // --- ОТРИСОВКА УДАЛЁННОГО ИГРОКА ---
  function drawRemote(ctx, camera) {
    if (!remote.connected || !remote.player) return;

    const rp = remote.player;
    const DRAW_SIZE = 64, half = DRAW_SIZE / 2;
    const px = Math.round(rp.x - camera.x);
    const py = Math.round(rp.y - camera.y);
    const img = RL.images.player;

    if (img) {
      const s = RL.SPR.player;
      const f = rp.animFrame % s.frames;
      const col = f % s.cols, row = Math.floor(f / s.cols);
      ctx.save();
      ctx.translate(px, py);
      if (rp.dir === 'up') ctx.rotate(Math.PI);
      else if (rp.dir === 'left') ctx.rotate(Math.PI / 2);
      else if (rp.dir === 'right') ctx.rotate(-Math.PI / 2);
      ctx.drawImage(img, col * s.fw, row * s.fh, s.fw, s.fh, -half, -half, DRAW_SIZE, DRAW_SIZE);
      ctx.restore();
    } else {
      ctx.fillStyle = '#7cf0ff';
      ctx.fillRect(px - half, py - half, DRAW_SIZE, DRAW_SIZE);
    }

    // Никнейм и полоска HP над головой
    const name = rp.name || 'ИГРОК';
    ctx.save();
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(px - 30, py - 65, 60, 18);
    ctx.fillStyle = '#7cf0ff';
    ctx.fillText(name, px, py - 52);

    // HP бар удалённого игрока
    const barW = 40, barH = 5;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(px - barW/2, py - 42, barW, barH);
    ctx.fillStyle = '#ff3b5c';
    const hpPercent = (rp.hp / 3) * 100;
    ctx.fillRect(px - barW/2, py - 42, barW * (hpPercent / 100), barH);
    ctx.restore();
  }

  // --- ПУБЛИЧНОЕ API ---
  RL.net = {
    remote,
    drawRemote,
    sendAttack,
    isHost: () => isHost,
    isConnected: () => remote.connected
  };

  // Запуск после загрузки DOM
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.Roguelike);
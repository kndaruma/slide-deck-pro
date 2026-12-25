(() => {
  'use strict';

  const PDF_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/';
  const DB_NAME = 'SlideDeckProDB';
  const DB_STORE = 'decks';
  const CHANNEL_NAME = 'slidedeck_pro_v1';
  const NOTES_KEY = 'slidedeck_notes_v1';
  const BASE_URL_KEY = 'slidedeck_qr_base_v1';

  const $ = (id) => document.getElementById(id);
  const bc = ('BroadcastChannel' in window) ? new BroadcastChannel(CHANNEL_NAME) : null;

  const dom = {
    desktopApp: $('desktopApp'),
    remoteApp: $('remoteApp'),
    fileInput: $('fileInput'),
    btnAddFiles: $('btnAddFiles'),
    btnDetectScreens: $('btnDetectScreens'),
    btnWakeLock: $('btnWakeLock'),
    btnSlideSorter: $('btnSlideSorter'),
    btnMobileModal: $('btnMobileModal'),
    btnEnterRemote: $('btnEnterRemote'),
    deckCount: $('deckCount'),
    deckList: $('deckList'),
    slideListTitle: $('slideListTitle'),
    slideList: $('slideList'),
    stageDisplayLabel: $('stageDisplayLabel'),
    stageDeckLabel: $('stageDeckLabel'),
    stageLockBadge: $('stageLockBadge'),
    stageWrap: $('stageWrap'),
    baseCanvas: $('baseCanvas'),
    overlayCanvas: $('overlayCanvas'),
    emptyStage: $('emptyStage'),
    dropHint: $('dropHint'),
    btnPrev: $('btnPrev'),
    pageCounter: $('pageCounter'),
    btnNext: $('btnNext'),
    btnZoomOut: $('btnZoomOut'),
    btnZoomReset: $('btnZoomReset'),
    btnZoomIn: $('btnZoomIn'),
    btnLaser: $('btnLaser'),
    btnPen: $('btnPen'),
    btnUndo: $('btnUndo'),
    btnClearDraw: $('btnClearDraw'),
    btnLock: $('btnLock'),
    btnBlack: $('btnBlack'),
    btnWhite: $('btnWhite'),
    btnFullModal: $('btnFullModal'),
    displayCards: $('displayCards'),
    btnAddDisplay: $('btnAddDisplay'),
    nextPreviewCanvas: $('nextPreviewCanvas'),
    nextPreviewLabel: $('nextPreviewLabel'),
    timerText: $('timerText'),
    btnTimerToggle: $('btnTimerToggle'),
    btnTimerReset: $('btnTimerReset'),
    noteInput: $('noteInput'),
    fsModal: $('fsModal'),
    fsWrap: $('fsWrap'),
    fsBaseCanvas: $('fsBaseCanvas'),
    fsOverlayCanvas: $('fsOverlayCanvas'),
    fsPageInfo: $('fsPageInfo'),
    fsPrev: $('fsPrev'),
    fsNext: $('fsNext'),
    fsZoomOut: $('fsZoomOut'),
    fsZoomReset: $('fsZoomReset'),
    fsZoomIn: $('fsZoomIn'),
    fsLock: $('fsLock'),
    fsBlack: $('fsBlack'),
    fsClose: $('fsClose'),
    sorterModal: $('sorterModal'),
    sorterTitle: $('sorterTitle'),
    sorterGrid: $('sorterGrid'),
    sorterClose: $('sorterClose'),
    mobileModal: $('mobileModal'),
    mobileClose: $('mobileClose'),
    qrBox: $('qrBox'),
    roomCodeText: $('roomCodeText'),
    peerStatusText: $('peerStatusText'),
    customBaseUrl: $('customBaseUrl'),
    btnApplyUrl: $('btnApplyUrl'),
    remoteUrlPreview: $('remoteUrlPreview'),
    btnCopyUrl: $('btnCopyUrl'),
    btnOpenRemoteSelf: $('btnOpenRemoteSelf'),
    toast: $('toast'),
    // Mobile Remote
    rmRoomStatus: $('rmRoomStatus'),
    rmBackToHost: $('rmBackToHost'),
    rmTargets: $('rmTargets'),
    rmJoinBox: $('rmJoinBox'),
    rmJoinInput: $('rmJoinInput'),
    rmJoinBtn: $('rmJoinBtn'),
    rmJoinError: $('rmJoinError'),
    rmPreviewWrap: $('rmPreviewWrap'),
    rmPreviewImg: $('rmPreviewImg'),
    rmPreviewEmpty: $('rmPreviewEmpty'),
    rmBadge: $('rmBadge'),
    rmPanHint: $('rmPanHint'),
    rmZoomOut: $('rmZoomOut'),
    rmZoomReset: $('rmZoomReset'),
    rmZoomIn: $('rmZoomIn'),
    rmPageInfo: $('rmPageInfo'),
    rmTabPad: $('rmTabPad'),
    rmTabNote: $('rmTabNote'),
    rmNoteDot: $('rmNoteDot'),
    rmPadPanel: $('rmPadPanel'),
    rmTouchpad: $('rmTouchpad'),
    rmLaserDot: $('rmLaserDot'),
    rmNotePanel: $('rmNotePanel'),
    rmNoteText: $('rmNoteText'),
    rmPrev: $('rmPrev'),
    rmBlack: $('rmBlack'),
    rmLock: $('rmLock'),
    rmNext: $('rmNext')
  };

  // ================= STATE =================
  const state = {
    decks: [], // { id, name, size, pageCount }
    displays: [
      makeDisplay('A'),
      makeDisplay('B')
    ],
    activeDisplayId: 'A',
    tool: 'none', // 'none' | 'laser' | 'pen'
    screens: [],
    notes: loadNotes(),
    strokes: {}, // key `${deckId}:${page}` -> [{ color, width, points }]
    laser: {}, // displayId -> { active, x, y }
    timer: { running: false, sec: 0, iv: null },
    wakeLock: null,
    roomCode: genRoomCode(),
    peerHost: null,
    remoteConns: new Set(),
    remoteTarget: 'A',
    remoteClient: {
      peer: null,
      conn: null,
      zoom: 1,
      panX: 0,
      panY: 0,
      locked: false,
      black: false,
      page: 0,
      total: 0,
      displays: ['A', 'B']
    }
  };

  const pdfDocs = new Map(); // deckId -> PDFDocumentProxy
  const memBuffers = new Map(); // fallback if IndexedDB unavailable
  const popWins = new Map(); // displayId -> Window
  const onlineProjectors = new Set();

  let stageRect = null;
  let stageOrig = { w: 1920, h: 1080 };
  let stageTask = null;
  let stageGen = 0;

  let fsRect = null;
  let fsOrig = { w: 1920, h: 1080 };
  let fsTask = null;
  let fsGen = 0;

  let nextTask = null;
  let nextGen = 0;
  let previewTimer = null;
  let wheelTimer = null;
  let toastTimer = null;
  let thumbQueue = [];
  let thumbRunning = false;

  // ================= HELPERS =================
  function makeDisplay(id) {
    return {
      id,
      label: `จอ ${id}`,
      deckId: null,
      page: 1,
      total: 0,
      zoom: 1,
      panX: 0,
      panY: 0,
      locked: false,
      black: false,
      white: false,
      screenIndex: ''
    };
  }

  function genRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 2200);
  }

  function getActiveDisplay() {
    return state.displays.find((d) => d.id === state.activeDisplayId) || state.displays[0];
  }

  function getDisplayById(id) {
    return state.displays.find((d) => d.id === id) || null;
  }

  function getDeckById(id) {
    return state.decks.find((d) => d.id === id) || null;
  }

  function strokeKey(d) {
    return d && d.deckId ? `${d.deckId}:${d.page}` : '';
  }

  function loadNotes() {
    try { return JSON.parse(localStorage.getItem(NOTES_KEY) || '{}'); } catch (_) { return {}; }
  }

  function saveNotes() {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(state.notes)); } catch (_) {}
  }

  function computeRect(stageW, stageH, origW, origH, zoom, panX, panY) {
    const fitScale = Math.min(stageW / origW, stageH / origH);
    const fitW = origW * fitScale;
    const fitH = origH * fitScale;
    const maxPan = Math.max(0, (zoom - 1) / 2);
    const cx = clamp(panX || 0, -maxPan, maxPan);
    const cy = clamp(panY || 0, -maxPan, maxPan);
    const drawW = fitW * zoom;
    const drawH = fitH * zoom;
    const left = (stageW - drawW) / 2 + cx * fitW;
    const top = (stageH - drawH) / 2 + cy * fitH;
    return { fitScale, fitW, fitH, drawW, drawH, left, top, panX: cx, panY: cy };
  }

  function computeEffDpr(stageW, stageH) {
    const dpr = window.devicePixelRatio || 1;
    const target = dpr < 1.5 ? 2 : Math.min(dpr, 2.5);
    const cap = Math.min(3840 / Math.max(1, stageW), 2160 / Math.max(1, stageH));
    return Math.max(1, Math.min(target, cap));
  }

  function waitForGlobal(name, timeout = 12000) {
    if (window[name]) return Promise.resolve(window[name]);
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (window[name]) {
          clearInterval(iv);
          resolve(window[name]);
        } else if (Date.now() - t0 > timeout) {
          clearInterval(iv);
          reject(new Error(`โหลด ${name} ไม่สำเร็จ`));
        }
      }, 80);
    });
  }

  async function ensurePdfLib() {
    const lib = await waitForGlobal('pdfjsLib');
    lib.GlobalWorkerOptions.workerSrc = `${PDF_CDN}build/pdf.worker.min.js`;
    return lib;
  }

  // ================= INDEXEDDB =================
  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPutDeck(rec) {
    memBuffers.set(rec.id, rec.buffer.slice(0));
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put({
          id: rec.id,
          name: rec.name,
          size: rec.size,
          pageCount: rec.pageCount,
          buffer: rec.buffer.slice(0)
        });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {
      showToast('โหมดส่วนตัวอาจแชร์ไฟล์ไปหน้าจอแยกไม่ได้');
    }
  }

  async function dbDeleteDeck(deckId) {
    memBuffers.delete(deckId);
    try {
      const db = await openDb();
      await new Promise((resolve) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).delete(deckId);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (_) {}
  }

  // ================= BROADCAST SYNC =================
  function serializeDisplay(d) {
    const deck = getDeckById(d.deckId);
    return {
      id: d.id,
      label: d.label,
      deckId: d.deckId,
      deckName: deck ? deck.name : '',
      page: d.page,
      total: deck ? deck.pageCount : 0,
      zoom: d.zoom,
      panX: d.panX,
      panY: d.panY,
      locked: d.locked,
      black: d.black,
      white: d.white,
      strokes: d.deckId ? (state.strokes[strokeKey(d)] || []) : [],
      laser: state.laser[d.id] || null
    };
  }

  function syncProjector(d) {
    if (!bc || !d) return;
    bc.postMessage({
      type: 'STATE_SYNC',
      displayId: d.id,
      state: serializeDisplay(d)
    });
  }

  function syncLaserToProjector(displayId) {
    if (!bc) return;
    bc.postMessage({
      type: 'LASER_UPDATE',
      displayId,
      laser: state.laser[displayId] || null
    });
  }

  function setupBroadcast() {
    if (!bc) return;
    bc.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === 'PROJECTOR_READY') {
        onlineProjectors.add(msg.displayId);
        const d = getDisplayById(msg.displayId);
        if (d) syncProjector(d);
        renderDisplayCards();
      } else if (msg.type === 'PROJECTOR_CLOSED') {
        onlineProjectors.delete(msg.displayId);
        renderDisplayCards();
      } else if (msg.type === 'PROJECTOR_ACTION') {
        const d = getDisplayById(msg.displayId);
        if (!d) return;
        const p = msg.payload || {};
        switch (msg.action) {
          case 'STEP':
            stepDisplay(d, p.delta || 1);
            break;
          case 'SET_ZOOM':
            if (p.deckId && p.deckId !== d.deckId) break;
            if (typeof p.page === 'number' && p.page !== d.page) break;
            d.zoom = clamp(p.zoom || 1, 1, 4);
            d.panX = d.zoom <= 1.005 ? 0 : (p.panX || 0);
            d.panY = d.zoom <= 1.005 ? 0 : (p.panY || 0);
            onDisplayChanged(d);
            break;
          case 'SET_PAN':
            if (p.deckId && p.deckId !== d.deckId) break;
            if (typeof p.page === 'number' && p.page !== d.page) break;
            d.panX = p.panX || 0;
            d.panY = p.panY || 0;
            onDisplayChanged(d);
            break;
          case 'TOGGLE_LOCK':
            d.locked = !d.locked;
            onDisplayChanged(d, false);
            break;
          case 'TOGGLE_BLACK':
            d.black = !d.black;
            if (d.black) d.white = false;
            onDisplayChanged(d, false);
            break;
          case 'TOGGLE_WHITE':
            d.white = !d.white;
            if (d.white) d.black = false;
            onDisplayChanged(d, false);
            break;
        }
      }
    };
  }

  // ================= DECK MANAGEMENT =================
  async function addPdfFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (!files.length) {
      showToast('กรุณาเลือกไฟล์ PDF เท่านั้น');
      return;
    }
    let lib;
    try {
      lib = await ensurePdfLib();
    } catch (err) {
      showToast('โหลดตัวอ่าน PDF ไม่สำเร็จ');
      return;
    }

    for (const file of files) {
      try {
        const raw = await file.arrayBuffer();
        const doc = await lib.getDocument({
          data: raw.slice(0),
          cMapUrl: `${PDF_CDN}cmaps/`,
          cMapPacked: true,
          standardFontDataUrl: `${PDF_CDN}standard_fonts/`,
          useSystemFonts: true
        }).promise;
        const id = `deck_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const rec = { id, name: file.name, size: file.size, pageCount: doc.numPages, buffer: raw };
        await dbPutDeck(rec);
        pdfDocs.set(id, doc);
        state.decks.push({ id, name: file.name, size: file.size, pageCount: doc.numPages });

        // Auto-assign to displays that have no deck yet
        let assignedActive = false;
        for (const d of state.displays) {
          if (!d.deckId) {
            d.deckId = id;
            d.page = 1;
            d.total = doc.numPages;
            d.zoom = 1;
            d.panX = 0;
            d.panY = 0;
            if (d.id === state.activeDisplayId) assignedActive = true;
            syncProjector(d);
          }
        }
        if (!assignedActive && files.length === 1) {
          const ad = getActiveDisplay();
          ad.deckId = id;
          ad.page = 1;
          ad.total = doc.numPages;
          ad.zoom = 1;
          ad.panX = 0;
          ad.panY = 0;
          syncProjector(ad);
        }
        showToast(`เพิ่มไฟล์ ${file.name} (${doc.numPages} หน้า)`);
      } catch (err) {
        console.error(err);
        showToast(`เปิดไฟล์ ${file.name} ไม่ได้`);
      }
    }

    renderDeckList();
    renderDisplayCards();
    renderSlidePlaylist();
    refreshActiveViews();
  }

  async function deleteDeck(deckId) {
    const idx = state.decks.findIndex((d) => d.id === deckId);
    if (idx === -1) return;
    const removed = state.decks.splice(idx, 1)[0];

    const doc = pdfDocs.get(deckId);
    if (doc) {
      try { doc.destroy(); } catch (_) {}
      pdfDocs.delete(deckId);
    }
    await dbDeleteDeck(deckId);

    // Clear strokes for removed deck
    for (const key of Object.keys(state.strokes)) {
      if (key.startsWith(`${deckId}:`)) delete state.strokes[key];
    }

    // Reset any displays pointing to the deleted deck (supports deleting down to 0 files)
    for (const d of state.displays) {
      if (d.deckId === deckId) {
        d.deckId = null;
        d.page = 1;
        d.total = 0;
        d.zoom = 1;
        d.panX = 0;
        d.panY = 0;
        syncProjector(d);
      }
    }
    if (bc) bc.postMessage({ type: 'DECK_REMOVED', deckId });

    renderDeckList();
    renderDisplayCards();
    renderSlidePlaylist();
    refreshActiveViews();
    showToast(`ลบไฟล์ ${removed.name} แล้ว`);
  }

  function assignDeckToDisplay(display, deckId) {
    clearTimeout(wheelTimer);
    const deck = getDeckById(deckId);
    display.deckId = deck ? deck.id : null;
    display.page = 1;
    display.total = deck ? deck.pageCount : 0;
    display.zoom = 1;
    display.panX = 0;
    display.panY = 0;
    onDisplayChanged(display);
    if (display.id === state.activeDisplayId) renderSlidePlaylist();
    renderDeckList();
    renderDisplayCards();
  }

  // ================= VECTOR RENDERING =================
  async function renderPdfToCanvas({ doc, pageNum, canvas, overlayCanvas, wrap, zoom, panX, panY, surround, genRef, taskRef, setRect, setOrig, drawOverlayFn }) {
    if (!doc || !wrap) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setRect(null);
      if (drawOverlayFn) drawOverlayFn();
      return;
    }

    const stageW = Math.max(1, wrap.clientWidth);
    const stageH = Math.max(1, wrap.clientHeight);
    if (stageW < 10 || stageH < 10) return;

    const myGen = genRef.next();
    taskRef.cancel();

    try {
      const page = await doc.getPage(clamp(pageNum, 1, doc.numPages));
      if (myGen !== genRef.current()) return;

      const baseVp = page.getViewport({ scale: 1 });
      setOrig({ w: baseVp.width, h: baseVp.height });
      const rect = computeRect(stageW, stageH, baseVp.width, baseVp.height, zoom, panX, panY);
      const effDpr = computeEffDpr(stageW, stageH);
      const bw = Math.max(1, Math.round(stageW * effDpr));
      const bh = Math.max(1, Math.round(stageH * effDpr));
      const vp = page.getViewport({ scale: rect.fitScale * zoom * effDpr });

      const tmp = document.createElement('canvas');
      tmp.width = bw;
      tmp.height = bh;
      const tctx = tmp.getContext('2d', { alpha: false });
      tctx.fillStyle = surround;
      tctx.fillRect(0, 0, bw, bh);

      const rx = Math.round(rect.left * effDpr);
      const ry = Math.round(rect.top * effDpr);
      const rw = Math.round(rect.drawW * effDpr);
      const rh = Math.round(rect.drawH * effDpr);
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(rx, ry, rw, rh);

      tctx.save();
      tctx.beginPath();
      tctx.rect(rx, ry, rw, rh);
      tctx.clip();
      const task = page.render({
        canvasContext: tctx,
        viewport: vp,
        transform: [1, 0, 0, 1, rx, ry]
      });
      taskRef.set(task);
      await task.promise;
      tctx.restore();

      if (myGen === genRef.current()) {
        if (canvas.width !== bw || canvas.height !== bh) {
          canvas.width = bw;
          canvas.height = bh;
        }
        const bctx = canvas.getContext('2d', { alpha: false });
        bctx.imageSmoothingEnabled = false;
        bctx.drawImage(tmp, 0, 0);
        canvas.style.transform = '';
        if (overlayCanvas) overlayCanvas.style.transform = '';
        setRect(rect);
        if (drawOverlayFn) drawOverlayFn();
      }
      tmp.width = 0;
      tmp.height = 0;
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') return;
      console.error('[Render]', err);
    } finally {
      if (myGen === genRef.current()) taskRef.clear();
    }
  }

  function drawOverlayLayer(canvas, wrap, rect, display) {
    const stageW = Math.max(1, wrap.clientWidth);
    const stageH = Math.max(1, wrap.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ow = Math.round(stageW * dpr);
    const oh = Math.round(stageH * dpr);
    if (canvas.width !== ow || canvas.height !== oh) {
      canvas.width = ow;
      canvas.height = oh;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ow, oh);
    if (!display || !display.deckId || !rect) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.left, rect.top, rect.drawW, rect.drawH);
    ctx.clip();

    const list = state.strokes[strokeKey(display)] || [];
    for (const st of list) {
      if (!st.points || st.points.length < 2) continue;
      ctx.beginPath();
      ctx.strokeStyle = st.color || '#ef4444';
      ctx.lineWidth = Math.max(1.5, (st.width || 0.004) * rect.drawW);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      st.points.forEach((pt, idx) => {
        const x = rect.left + pt.x * rect.drawW;
        const y = rect.top + pt.y * rect.drawH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.restore();

    const laser = state.laser[display.id];
    if (laser && laser.active) {
      const lx = rect.left + laser.x * rect.drawW;
      const ly = rect.top + laser.y * rect.drawH;
      const grad = ctx.createRadialGradient(lx, ly, 1, lx, ly, 11);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.28, 'rgba(239,68,68,0.95)');
      grad.addColorStop(0.6, 'rgba(239,68,68,0.35)');
      grad.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderMainStage() {
    const d = getActiveDisplay();
    const deck = getDeckById(d.deckId);
    dom.stageDisplayLabel.textContent = d.label;
    dom.stageDeckLabel.textContent = deck ? deck.name : 'ยังไม่ได้เลือกไฟล์';
    dom.stageLockBadge.classList.toggle('hidden', !d.locked);
    dom.emptyStage.classList.toggle('hidden', !!deck);
    dom.pageCounter.textContent = deck ? `${d.page} / ${deck.pageCount}` : '0 / 0';
    dom.btnZoomReset.textContent = `${Math.round(d.zoom * 100)}%`;
    dom.btnLock.classList.toggle('is-active', d.locked);
    dom.btnBlack.classList.toggle('is-active', d.black);
    dom.btnWhite.classList.toggle('is-active', d.white);
    dom.btnLaser.classList.toggle('is-active', state.tool === 'laser');
    dom.btnPen.classList.toggle('is-active', state.tool === 'pen');
    dom.stageWrap.classList.toggle('can-pan', state.tool === 'none' && d.zoom > 1.001);
    dom.stageWrap.classList.toggle('tool-pen', state.tool === 'pen');
    dom.stageWrap.classList.toggle('tool-laser', state.tool === 'laser');
    dom.noteInput.value = deck ? (state.notes[strokeKey(d)] || '') : '';

    const doc = deck ? pdfDocs.get(deck.id) : null;
    renderPdfToCanvas({
      doc,
      pageNum: d.page,
      canvas: dom.baseCanvas,
      overlayCanvas: dom.overlayCanvas,
      wrap: dom.stageWrap,
      zoom: d.zoom,
      panX: d.panX,
      panY: d.panY,
      surround: '#f4f4f5',
      genRef: { next: () => ++stageGen, current: () => stageGen },
      taskRef: {
        cancel: () => { if (stageTask) { try { stageTask.cancel(); } catch (_) {} stageTask = null; } },
        set: (t) => { stageTask = t; },
        clear: () => { stageTask = null; }
      },
      setRect: (r) => {
        stageRect = r;
        if (r) { d.panX = r.panX; d.panY = r.panY; }
      },
      setOrig: (o) => { stageOrig = o; },
      drawOverlayFn: () => drawOverlayLayer(dom.overlayCanvas, dom.stageWrap, stageRect, d)
    });

    renderNextPreview(d, doc);
    if (!dom.fsModal.classList.contains('hidden')) renderFullscreenStage();
  }

  function renderFullscreenStage() {
    const d = getActiveDisplay();
    const deck = getDeckById(d.deckId);
    dom.fsPageInfo.textContent = deck ? `${d.page} / ${deck.pageCount}` : '0 / 0';
    dom.fsZoomReset.textContent = `${Math.round(d.zoom * 100)}%`;
    dom.fsLock.classList.toggle('is-active', d.locked);
    dom.fsBlack.classList.toggle('is-active', d.black);

    const doc = deck ? pdfDocs.get(deck.id) : null;
    renderPdfToCanvas({
      doc,
      pageNum: d.page,
      canvas: dom.fsBaseCanvas,
      overlayCanvas: dom.fsOverlayCanvas,
      wrap: dom.fsWrap,
      zoom: d.zoom,
      panX: d.panX,
      panY: d.panY,
      surround: '#111111',
      genRef: { next: () => ++fsGen, current: () => fsGen },
      taskRef: {
        cancel: () => { if (fsTask) { try { fsTask.cancel(); } catch (_) {} fsTask = null; } },
        set: (t) => { fsTask = t; },
        clear: () => { fsTask = null; }
      },
      setRect: (r) => { fsRect = r; },
      setOrig: (o) => { fsOrig = o; },
      drawOverlayFn: () => drawOverlayLayer(dom.fsOverlayCanvas, dom.fsWrap, fsRect, d)
    });
  }

  async function renderNextPreview(d, doc) {
    const canvas = dom.nextPreviewCanvas;
    const ctx = canvas.getContext('2d');
    const nextGenId = ++nextGen;
    if (nextTask) { try { nextTask.cancel(); } catch (_) {} nextTask = null; }
    if (!doc || d.page >= doc.numPages) {
      dom.nextPreviewLabel.textContent = doc ? 'หน้าสุดท้าย' : '—';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    dom.nextPreviewLabel.textContent = `หน้า ${d.page + 1}`;
    try {
      const page = await doc.getPage(d.page + 1);
      if (nextGenId !== nextGen) return;
      const box = canvas.getBoundingClientRect();
      const w = Math.max(240, Math.round(box.width * 2));
      const h = Math.max(135, Math.round(box.height * 2));
      const vp0 = page.getViewport({ scale: 1 });
      const scale = Math.min(w / vp0.width, h / vp0.height);
      const vp = page.getViewport({ scale });
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#fafafa';
      ctx.fillRect(0, 0, w, h);
      const tx = Math.round((w - vp.width) / 2);
      const ty = Math.round((h - vp.height) / 2);
      const task = page.render({ canvasContext: ctx, viewport: vp, transform: [1, 0, 0, 1, tx, ty] });
      nextTask = task;
      await task.promise;
    } catch (_) {} finally {
      if (nextGenId === nextGen) nextTask = null;
    }
  }

  // Thumbnail queue (keeps RAM low on large PDFs)
  function enqueueThumb(canvas, doc, pageNum, maxWidth = 180) {
    thumbQueue.push({ canvas, doc, pageNum, maxWidth });
    if (!thumbRunning) pumpThumbs();
  }

  async function pumpThumbs() {
    thumbRunning = true;
    while (thumbQueue.length > 0) {
      const job = thumbQueue.shift();
      if (!job.canvas.isConnected) continue;
      try {
        const page = await job.doc.getPage(job.pageNum);
        const vp0 = page.getViewport({ scale: 1 });
        const scale = job.maxWidth / vp0.width;
        const vp = page.getViewport({ scale });
        job.canvas.width = Math.round(vp.width);
        job.canvas.height = Math.round(vp.height);
        const ctx = job.canvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, job.canvas.width, job.canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
      } catch (_) {}
      await new Promise((r) => setTimeout(r, 8));
    }
    thumbRunning = false;
  }

  // ================= UI LISTS =================
  function renderDeckList() {
    dom.deckCount.textContent = state.decks.length;
    if (!state.decks.length) {
      dom.deckList.innerHTML = '<div class="muted-empty">ยังไม่มีไฟล์ — กด “+ เพิ่มไฟล์ PDF” หรือลากไฟล์มาวางบนพื้นที่สไลด์</div>';
      return;
    }
    const ad = getActiveDisplay();
    dom.deckList.innerHTML = '';
    state.decks.forEach((deck) => {
      const item = document.createElement('div');
      item.className = `deck-item${ad.deckId === deck.id ? ' active' : ''}`;
      item.innerHTML = `
        <div class="deck-item-info">
          <div class="deck-item-name" title="${escapeHtml(deck.name)}">${escapeHtml(deck.name)}</div>
          <div class="deck-item-meta">${deck.pageCount} หน้า</div>
        </div>
        <button class="btn-danger-icon" type="button" title="ลบไฟล์นี้">✕</button>
      `;
      item.addEventListener('click', (e) => {
        if (e.target.closest('.btn-danger-icon')) {
          deleteDeck(deck.id);
          return;
        }
        assignDeckToDisplay(getActiveDisplay(), deck.id);
      });
      dom.deckList.appendChild(item);
    });
  }

  function renderSlidePlaylist() {
    const d = getActiveDisplay();
    const deck = getDeckById(d.deckId);
    dom.slideListTitle.textContent = deck ? `สไลด์ (${deck.pageCount} หน้า)` : 'รายการสไลด์';
    if (!deck) {
      dom.slideList.innerHTML = '<div class="muted-empty">เลือกไฟล์ PDF เพื่อดูรายการหน้า</div>';
      return;
    }
    const doc = pdfDocs.get(deck.id);
    if (!doc) return;

    // Fast path: if already built for same deckId, only toggle active highlight
    if (dom.slideList.dataset.deckId === deck.id && dom.slideList.children.length === deck.pageCount) {
      Array.from(dom.slideList.children).forEach((el, idx) => {
        el.classList.toggle('active', idx + 1 === d.page);
      });
      return;
    }

    thumbQueue = [];
    dom.slideList.dataset.deckId = deck.id;
    dom.slideList.innerHTML = '';
    for (let p = 1; p <= deck.pageCount; p++) {
      const row = document.createElement('div');
      row.className = `slide-item${p === d.page ? ' active' : ''}`;
      const thumbBox = document.createElement('div');
      thumbBox.className = 'slide-thumb';
      const c = document.createElement('canvas');
      thumbBox.appendChild(c);
      const info = document.createElement('div');
      info.innerHTML = `<div class="slide-item-title">หน้า ${p}</div><div class="slide-item-sub">${escapeHtml(deck.name)}</div>`;
      row.append(thumbBox, info);
      row.addEventListener('click', () => {
        const cur = getActiveDisplay();
        if (cur.locked) {
          showToast(`${cur.label} ถูกปักหมุดค้างอยู่`);
          return;
        }
        clearTimeout(wheelTimer);
        cur.page = p;
        cur.zoom = 1;
        cur.panX = 0;
        cur.panY = 0;
        onDisplayChanged(cur);
      });
      dom.slideList.appendChild(row);
      enqueueThumb(c, doc, p, 160);
    }
  }

  function renderDisplayCards() {
    dom.displayCards.innerHTML = '';
    state.displays.forEach((d) => {
      const deck = getDeckById(d.deckId);
      const online = onlineProjectors.has(d.id) || (popWins.get(d.id) && !popWins.get(d.id).closed);
      const card = document.createElement('div');
      card.className = `display-card${d.id === state.activeDisplayId ? ' active' : ''}`;

      const deckOptions = [
        `<option value="">— ยังไม่เลือกไฟล์ —</option>`,
        ...state.decks.map((dk) => `<option value="${dk.id}"${d.deckId === dk.id ? ' selected' : ''}>${escapeHtml(dk.name)}</option>`)
      ].join('');

      const screenOptions = state.screens.length > 0
        ? `<select class="select dc-screen" title="เลือกจอจริง">${['<option value="">ตำแหน่งอัตโนมัติ</option>', ...state.screens.map((sc, i) => `<option value="${i}"${String(d.screenIndex) === String(i) ? ' selected' : ''}>${escapeHtml(sc.label || `จอที่ ${i + 1}`)} (${sc.width}×${sc.height})</option>`)].join('')}</select>`
        : '';

      card.innerHTML = `
        <div class="dc-head">
          <div class="dc-title"><span class="dc-dot${online ? ' online' : ''}"></span>${d.label}</div>
          <div class="dc-controls">
            <button class="btn btn-xs dc-lock${d.locked ? ' is-active' : ''}" type="button" title="ปักหมุดค้าง">${d.locked ? 'ปลดหมุด' : 'ปักหมุด'}</button>
            <button class="btn btn-xs btn-primary dc-pop" type="button" title="เปิดหน้าต่างจอแยกอิสระ">↗ แยกจอ</button>
          </div>
        </div>
        <select class="select dc-deck">${deckOptions}</select>
        ${screenOptions}
        <div class="dc-meta">
          <span>${deck ? `หน้า ${d.page} / ${deck.pageCount} · ${Math.round(d.zoom * 100)}%` : 'ไม่มีไฟล์'}</span>
          <div class="tool-group">
            <button class="btn btn-xs dc-prev" type="button">◀</button>
            <button class="btn btn-xs dc-next" type="button">▶</button>
          </div>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('button, select')) return;
        state.activeDisplayId = d.id;
        renderDisplayCards();
        renderDeckList();
        renderSlidePlaylist();
        renderMainStage();
      });
      card.querySelector('.dc-deck').addEventListener('change', (e) => assignDeckToDisplay(d, e.target.value));
      const scSel = card.querySelector('.dc-screen');
      if (scSel) scSel.addEventListener('change', (e) => { d.screenIndex = e.target.value; });
      card.querySelector('.dc-lock').addEventListener('click', () => {
        d.locked = !d.locked;
        onDisplayChanged(d, false);
      });
      card.querySelector('.dc-pop').addEventListener('click', () => openProjector(d));
      card.querySelector('.dc-prev').addEventListener('click', () => stepDisplay(d, -1));
      card.querySelector('.dc-next').addEventListener('click', () => stepDisplay(d, 1));

      dom.displayCards.appendChild(card);
    });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ================= DISPLAY ACTIONS =================
  function onDisplayChanged(d, reRenderStage = true) {
    syncProjector(d);
    renderDisplayCards();
    if (d.id === state.activeDisplayId) {
      if (reRenderStage) renderMainStage();
      else {
        dom.stageLockBadge.classList.toggle('hidden', !d.locked);
        dom.btnLock.classList.toggle('is-active', d.locked);
        dom.btnBlack.classList.toggle('is-active', d.black);
        dom.btnWhite.classList.toggle('is-active', d.white);
      }
      renderSlidePlaylist();
    }
    scheduleRemotePreview(d.id);
  }

  function refreshActiveViews() {
    renderMainStage();
    state.displays.forEach((d) => syncProjector(d));
    scheduleRemotePreview(state.remoteTarget);
  }

  function stepDisplay(d, delta) {
    clearTimeout(wheelTimer);
    const deck = getDeckById(d.deckId);
    if (!deck) return;
    if (d.locked) {
      showToast(`${d.label} ถูกปักหมุดค้างอยู่ — กดปลดหมุดก่อนเลื่อน`);
      return;
    }
    const next = clamp(d.page + delta, 1, deck.pageCount);
    if (next === d.page) return;
    d.page = next;
    d.zoom = 1;
    d.panX = 0;
    d.panY = 0;
    onDisplayChanged(d);
  }

  function setZoomAt(d, newZoom, focusClientX, focusClientY, wrapEl, rectObj, origObj) {
    const z = clamp(newZoom, 1, 4);
    if (!d.deckId || !rectObj || !wrapEl) {
      d.zoom = z;
      d.panX = 0;
      d.panY = 0;
      onDisplayChanged(d);
      return;
    }
    const stageW = Math.max(1, wrapEl.clientWidth);
    const stageH = Math.max(1, wrapEl.clientHeight);
    let nx = 0.5;
    let ny = 0.5;
    const box = wrapEl.getBoundingClientRect();
    if (typeof focusClientX === 'number' && typeof focusClientY === 'number') {
      nx = clamp((focusClientX - box.left - rectObj.left) / Math.max(1, rectObj.drawW), 0, 1);
      ny = clamp((focusClientY - box.top - rectObj.top) / Math.max(1, rectObj.drawH), 0, 1);
    }
    const fitScale = Math.min(stageW / origObj.w, stageH / origObj.h);
    const fitW = origObj.w * fitScale;
    const fitH = origObj.h * fitScale;
    const newDrawW = fitW * z;
    const newDrawH = fitH * z;
    const maxPan = Math.max(0, (z - 1) / 2);

    let panX = 0;
    let panY = 0;
    if (z > 1.001) {
      const lx = typeof focusClientX === 'number' ? focusClientX - box.left : stageW / 2;
      const ly = typeof focusClientY === 'number' ? focusClientY - box.top : stageH / 2;
      panX = clamp(((lx - nx * newDrawW) - (stageW - newDrawW) / 2) / Math.max(1, fitW), -maxPan, maxPan);
      panY = clamp(((ly - ny * newDrawH) - (stageH - newDrawH) / 2) / Math.max(1, fitH), -maxPan, maxPan);
    }
    d.zoom = z;
    d.panX = panX;
    d.panY = panY;
    dom.btnZoomReset.textContent = `${Math.round(z * 100)}%`;

    const targetDeckId = d.deckId;
    const targetPage = d.page;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      if (d.deckId === targetDeckId && d.page === targetPage) {
        onDisplayChanged(d);
      }
    }, 45);
  }

  function openProjector(d) {
    let features = 'popup=yes,width=1280,height=720,left=80,top=80';
    if (d.screenIndex !== '' && state.screens[Number(d.screenIndex)]) {
      const sc = state.screens[Number(d.screenIndex)];
      features = `popup=yes,left=${sc.availLeft},top=${sc.availTop},width=${sc.availWidth},height=${sc.availHeight}`;
    }
    const url = `./projector.html?display=${encodeURIComponent(d.id)}`;
    const win = window.open(url, `slidedeck_proj_${d.id}`, features);
    if (!win) {
      showToast('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป — กรุณาอนุญาต Pop-up');
      return;
    }
    popWins.set(d.id, win);
    win.focus();
    setTimeout(() => syncProjector(d), 500);
    renderDisplayCards();
  }

  async function detectScreens() {
    if (!('getScreenDetails' in window)) {
      showToast('เบราว์เซอร์นี้ยังไม่รองรับ Window Management API (ใช้ Chrome/Edge)');
      return;
    }
    try {
      const details = await window.getScreenDetails();
      state.screens = details.screens || [];
      renderDisplayCards();
      showToast(`ตรวจพบ ${state.screens.length} หน้าจอ`);
    } catch (_) {
      showToast('ไม่ได้รับสิทธิ์อ่านข้อมูลหลายหน้าจอ');
    }
  }

  async function toggleWakeLock() {
    if (state.wakeLock) {
      try { await state.wakeLock.release(); } catch (_) {}
      state.wakeLock = null;
      dom.btnWakeLock.classList.remove('is-active');
      showToast('ปิดกันจอดับแล้ว');
      return;
    }
    if (!('wakeLock' in navigator)) {
      showToast('เบราว์เซอร์นี้ไม่รองรับ Wake Lock');
      return;
    }
    try {
      state.wakeLock = await navigator.wakeLock.request('screen');
      dom.btnWakeLock.classList.add('is-active');
      state.wakeLock.addEventListener('release', () => {
        state.wakeLock = null;
        dom.btnWakeLock.classList.remove('is-active');
      });
      showToast('เปิดกันจอดับแล้ว');
    } catch (_) {
      showToast('เปิดกันจอดับไม่สำเร็จ');
    }
  }

  // ================= STAGE INTERACTION (PAN, PEN, LASER) =================
  function bindStagePointers(wrapEl, overlayEl, baseEl, getRect, getOrig, isFullscreen) {
    let draggingPan = null;
    let drawing = null;
    let lastLaserTs = 0;

    wrapEl.addEventListener('wheel', (e) => {
      const d = getActiveDisplay();
      if (!d.deckId) return;
      e.preventDefault();
      setZoomAt(d, d.zoom + (e.deltaY < 0 ? 0.25 : -0.25), e.clientX, e.clientY, wrapEl, getRect(), getOrig());
    }, { passive: false });

    wrapEl.addEventListener('dblclick', (e) => {
      const d = getActiveDisplay();
      if (!d.deckId || state.tool === 'pen') return;
      if (d.zoom > 1.05) setZoomAt(d, 1, undefined, undefined, wrapEl, getRect(), getOrig());
      else setZoomAt(d, 2, e.clientX, e.clientY, wrapEl, getRect(), getOrig());
    });

    wrapEl.addEventListener('pointerdown', (e) => {
      const d = getActiveDisplay();
      const rect = getRect();
      if (!d.deckId || !rect) return;

      if (state.tool === 'pen' && !isFullscreen) {
        const box = wrapEl.getBoundingClientRect();
        const x = clamp((e.clientX - box.left - rect.left) / rect.drawW, 0, 1);
        const y = clamp((e.clientY - box.top - rect.top) / rect.drawH, 0, 1);
        const key = strokeKey(d);
        if (!state.strokes[key]) state.strokes[key] = [];
        drawing = { color: '#ef4444', width: 0.004, points: [{ x, y }] };
        state.strokes[key].push(drawing);
        wrapEl.setPointerCapture?.(e.pointerId);
        drawOverlayLayer(overlayEl, wrapEl, rect, d);
        return;
      }

      if (d.zoom > 1.001) {
        draggingPan = { x: e.clientX, y: e.clientY, panX: d.panX, panY: d.panY, fitW: rect.fitW, fitH: rect.fitH };
        wrapEl.classList.add('panning');
        wrapEl.setPointerCapture?.(e.pointerId);
      }
    });

    wrapEl.addEventListener('pointermove', (e) => {
      const d = getActiveDisplay();
      const rect = getRect();
      if (!d.deckId || !rect) return;
      const box = wrapEl.getBoundingClientRect();

      if (drawing) {
        const x = clamp((e.clientX - box.left - rect.left) / rect.drawW, 0, 1);
        const y = clamp((e.clientY - box.top - rect.top) / rect.drawH, 0, 1);
        drawing.points.push({ x, y });
        drawOverlayLayer(overlayEl, wrapEl, rect, d);
        return;
      }

      if (draggingPan) {
        const dx = e.clientX - draggingPan.x;
        const dy = e.clientY - draggingPan.y;
        const maxPan = Math.max(0, (d.zoom - 1) / 2);
        const newX = clamp(draggingPan.panX + dx / Math.max(1, draggingPan.fitW), -maxPan, maxPan);
        const newY = clamp(draggingPan.panY + dy / Math.max(1, draggingPan.fitH), -maxPan, maxPan);
        const vdx = (newX - draggingPan.panX) * draggingPan.fitW;
        const vdy = (newY - draggingPan.panY) * draggingPan.fitH;
        baseEl.style.transform = `translate(${vdx}px, ${vdy}px)`;
        overlayEl.style.transform = `translate(${vdx}px, ${vdy}px)`;
        d.panX = newX;
        d.panY = newY;
        return;
      }

      if (state.tool === 'laser') {
        const x = clamp((e.clientX - box.left - rect.left) / rect.drawW, 0, 1);
        const y = clamp((e.clientY - box.top - rect.top) / rect.drawH, 0, 1);
        state.laser[d.id] = { active: true, x, y };
        drawOverlayLayer(overlayEl, wrapEl, rect, d);
        const now = Date.now();
        if (now - lastLaserTs > 30) {
          lastLaserTs = now;
          syncLaserToProjector(d.id);
        }
      }
    });

    function finishPointer() {
      const d = getActiveDisplay();
      if (drawing) {
        drawing = null;
        syncProjector(d);
      }
      if (draggingPan) {
        draggingPan = null;
        wrapEl.classList.remove('panning');
        onDisplayChanged(d);
      }
    }
    wrapEl.addEventListener('pointerup', finishPointer);
    wrapEl.addEventListener('pointercancel', finishPointer);
    wrapEl.addEventListener('pointerleave', () => {
      if (state.tool === 'laser') {
        const d = getActiveDisplay();
        state.laser[d.id] = null;
        drawOverlayLayer(overlayEl, wrapEl, getRect(), d);
        syncLaserToProjector(d.id);
      }
    });
  }

  // ================= SLIDE SORTER & TIMER =================
  function openSlideSorter() {
    const d = getActiveDisplay();
    const deck = getDeckById(d.deckId);
    if (!deck) { showToast('ยังไม่มีไฟล์ PDF'); return; }
    const doc = pdfDocs.get(deck.id);
    if (!doc) return;
    dom.sorterTitle.textContent = `ภาพรวมสไลด์ — ${deck.name} (${deck.pageCount} หน้า)`;
    dom.sorterGrid.innerHTML = '';
    for (let p = 1; p <= deck.pageCount; p++) {
      const card = document.createElement('div');
      card.className = `sorter-item${p === d.page ? ' active' : ''}`;
      const c = document.createElement('canvas');
      const label = document.createElement('span');
      label.textContent = `หน้า ${p}`;
      card.append(c, label);
      card.addEventListener('click', () => {
        if (d.locked) { showToast(`${d.label} ถูกปักหมุดค้างอยู่`); return; }
        clearTimeout(wheelTimer);
        d.page = p;
        d.zoom = 1;
        d.panX = 0;
        d.panY = 0;
        dom.sorterModal.classList.add('hidden');
        onDisplayChanged(d);
      });
      dom.sorterGrid.appendChild(card);
      enqueueThumb(c, doc, p, 300);
    }
    dom.sorterModal.classList.remove('hidden');
  }

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // ================= PEERJS HOST & QR =================
  function getDefaultBaseUrl() {
    const saved = localStorage.getItem(BASE_URL_KEY);
    if (saved) return saved;
    return `${window.location.origin}${window.location.pathname}`;
  }

  function buildRemoteUrl() {
    const base = (dom.customBaseUrl.value.trim() || getDefaultBaseUrl()).split('#')[0].split('?')[0];
    return `${base}?remote=${encodeURIComponent(state.roomCode)}`;
  }

  async function renderQrCode() {
    const url = buildRemoteUrl();
    dom.remoteUrlPreview.textContent = url;
    dom.roomCodeText.textContent = state.roomCode;
    dom.qrBox.innerHTML = '';
    try {
      const QR = await waitForGlobal('QRCode');
      new QR(dom.qrBox, { text: url, width: 174, height: 174, colorDark: '#111111', colorLight: '#ffffff', correctLevel: QR.CorrectLevel.M });
    } catch (_) {
      dom.qrBox.textContent = 'สร้าง QR ไม่สำเร็จ';
    }
  }

  async function ensureHostPeer() {
    if (state.peerHost && !state.peerHost.destroyed) return;
    dom.peerStatusText.textContent = 'กำลังเชื่อมต่อ PeerJS...';
    try {
      const PeerLib = await waitForGlobal('Peer');
      const peer = new PeerLib(`slidedeck-${state.roomCode}`, { debug: 0 });
      state.peerHost = peer;

      peer.on('open', () => {
        dom.peerStatusText.textContent = 'พร้อมรับการเชื่อมต่อจากมือถือ';
        dom.peerStatusText.classList.add('ok');
      });
      peer.on('connection', (conn) => {
        state.remoteConns.add(conn);
        conn.on('open', () => {
          dom.peerStatusText.textContent = `มือถือเชื่อมต่อแล้ว (${state.remoteConns.size})`;
          sendHostMeta(conn);
          sendRemotePreview(state.remoteTarget, conn);
        });
        conn.on('data', (data) => handleRemoteCmd(data));
        conn.on('close', () => {
          state.remoteConns.delete(conn);
          dom.peerStatusText.textContent = state.remoteConns.size
            ? `มือถือเชื่อมต่อแล้ว (${state.remoteConns.size})`
            : 'พร้อมรับการเชื่อมต่อจากมือถือ';
        });
      });
      peer.on('error', (err) => {
        dom.peerStatusText.textContent = `เชื่อมต่อไม่ได้: ${err.type || 'error'}`;
        dom.peerStatusText.classList.remove('ok');
      });
    } catch (_) {
      dom.peerStatusText.textContent = 'โหลด PeerJS ไม่สำเร็จ';
    }
  }

  function sendHostMeta(conn) {
    const payload = {
      type: 'META',
      displays: state.displays.map((d) => d.id),
      activeTarget: state.remoteTarget
    };
    if (conn) conn.send(payload);
    else state.remoteConns.forEach((c) => { if (c.open) c.send(payload); });
  }

  function scheduleRemotePreview(displayId) {
    if (!state.remoteConns.size) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => sendRemotePreview(displayId), 60);
  }

  async function sendRemotePreview(displayId, targetConn) {
    if (!state.remoteConns.size && !targetConn) return;
    const d = getDisplayById(displayId) || getActiveDisplay();
    const deck = getDeckById(d.deckId);
    const note = deck ? (state.notes[strokeKey(d)] || '') : '';
    let dataUrl = null;
    if (deck) {
      const doc = pdfDocs.get(deck.id);
      if (doc) {
        try {
          const page = await doc.getPage(d.page);
          const vp0 = page.getViewport({ scale: 1 });
          const maxDim = 1080;
          const scale = Math.min(maxDim / vp0.width, maxDim / vp0.height);
          const vp = page.getViewport({ scale });
          const c = document.createElement('canvas');
          c.width = Math.round(vp.width);
          c.height = Math.round(vp.height);
          const ctx = c.getContext('2d', { alpha: false });
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          dataUrl = c.toDataURL('image/jpeg', 0.86);
          c.width = 0;
          c.height = 0;
        } catch (_) {}
      }
    }
    const msg = {
      type: 'PREVIEW',
      displayId: d.id,
      dataUrl,
      page: deck ? d.page : 0,
      total: deck ? deck.pageCount : 0,
      zoom: d.zoom,
      panX: d.panX,
      panY: d.panY,
      locked: d.locked,
      black: d.black,
      note
    };
    if (targetConn) {
      if (targetConn.open) targetConn.send(msg);
    } else {
      state.remoteConns.forEach((c) => { if (c.open) c.send(msg); });
    }
  }

  function handleRemoteCmd(cmd) {
    if (!cmd || !cmd.type) return;
    const targets = cmd.target === 'ALL'
      ? state.displays
      : [getDisplayById(cmd.target || state.remoteTarget)].filter(Boolean);

    if (cmd.type === 'SELECT_TARGET') {
      state.remoteTarget = cmd.target === 'ALL' ? state.activeDisplayId : (cmd.target || state.activeDisplayId);
      sendRemotePreview(state.remoteTarget);
      return;
    }

    targets.forEach((d) => {
      switch (cmd.type) {
        case 'STEP':
          stepDisplay(d, cmd.delta || 1);
          break;
        case 'LOCK':
          d.locked = !d.locked;
          onDisplayChanged(d, false);
          break;
        case 'BLACK':
          d.black = !d.black;
          if (d.black) d.white = false;
          onDisplayChanged(d, false);
          break;
        case 'ZOOM':
          d.zoom = clamp(cmd.zoom || 1, 1, 4);
          d.panX = cmd.panX || 0;
          d.panY = cmd.panY || 0;
          onDisplayChanged(d);
          break;
        case 'PAN':
          d.panX = clamp(cmd.panX || 0, -Math.max(0, (d.zoom - 1) / 2), Math.max(0, (d.zoom - 1) / 2));
          d.panY = clamp(cmd.panY || 0, -Math.max(0, (d.zoom - 1) / 2), Math.max(0, (d.zoom - 1) / 2));
          onDisplayChanged(d);
          break;
        case 'LASER':
          state.laser[d.id] = cmd.active ? { active: true, x: cmd.x, y: cmd.y } : null;
          syncLaserToProjector(d.id);
          if (d.id === state.activeDisplayId) {
            drawOverlayLayer(dom.overlayCanvas, dom.stageWrap, stageRect, d);
            if (!dom.fsModal.classList.contains('hidden')) {
              drawOverlayLayer(dom.fsOverlayCanvas, dom.fsWrap, fsRect, d);
            }
          }
          break;
      }
    });
  }

  // ================= MOBILE REMOTE CLIENT (100dvh) =================
  function enterRemoteMode(prefillCode) {
    dom.desktopApp.classList.add('hidden');
    dom.remoteApp.classList.remove('hidden');
    document.body.classList.add('mode-remote');
    if (prefillCode) {
      dom.rmJoinInput.value = prefillCode.toUpperCase();
      connectRemoteClient(prefillCode.toUpperCase());
    } else {
      dom.rmJoinBox.classList.remove('hidden');
    }
    renderRemoteTargets();
  }

  function renderRemoteTargets() {
    const rc = state.remoteClient;
    const list = [...(rc.displays || ['A', 'B']), 'ALL'];
    dom.rmTargets.innerHTML = '';
    list.forEach((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `rm-target-btn${state.remoteTarget === id ? ' active' : ''}`;
      b.textContent = id === 'ALL' ? 'ทุกจอ' : `จอ ${id}`;
      b.addEventListener('click', () => {
        state.remoteTarget = id;
        renderRemoteTargets();
        sendRemote({ type: 'SELECT_TARGET', target: id });
      });
      dom.rmTargets.appendChild(b);
    });
  }

  function sendRemote(msg) {
    const c = state.remoteClient.conn;
    if (c && c.open) c.send({ ...msg, target: state.remoteTarget });
  }

  function applyRemotePreviewTransform() {
    const rc = state.remoteClient;
    const img = dom.rmPreviewImg;
    const box = dom.rmPreviewWrap.getBoundingClientRect();
    const natW = img.naturalWidth || 16;
    const natH = img.naturalHeight || 9;
    const fitScale = Math.min(box.width / natW, box.height / natH);
    const fitW = natW * fitScale;
    const fitH = natH * fitScale;
    const tx = rc.panX * fitW;
    const ty = rc.panY * fitH;
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${rc.zoom})`;
    dom.rmZoomReset.textContent = `${Math.round(rc.zoom * 100)}%`;
    dom.rmPanHint.classList.toggle('hidden', rc.zoom <= 1.01);
  }

  async function connectRemoteClient(code) {
    const room = (code || '').trim().toUpperCase();
    if (room.length < 4) {
      dom.rmJoinError.textContent = 'กรุณากรอกรหัสห้องให้ครบ';
      return;
    }
    dom.rmJoinError.textContent = '';
    dom.rmRoomStatus.textContent = 'กำลังเชื่อมต่อ...';
    dom.rmRoomStatus.classList.remove('ok');

    try {
      const PeerLib = await waitForGlobal('Peer');
      if (state.remoteClient.peer) {
        try { state.remoteClient.peer.destroy(); } catch (_) {}
      }
      const peer = new PeerLib({ debug: 0 });
      state.remoteClient.peer = peer;

      peer.on('open', () => {
        const conn = peer.connect(`slidedeck-${room}`, { reliable: true });
        state.remoteClient.conn = conn;
        conn.on('open', () => {
          dom.rmJoinBox.classList.add('hidden');
          dom.rmRoomStatus.textContent = `เชื่อมต่อ ${room}`;
          dom.rmRoomStatus.classList.add('ok');
        });
        conn.on('data', (msg) => {
          if (msg.type === 'META') {
            state.remoteClient.displays = msg.displays || ['A', 'B'];
            if (!state.remoteTarget || (!state.remoteClient.displays.includes(state.remoteTarget) && state.remoteTarget !== 'ALL')) {
              state.remoteTarget = state.remoteClient.displays[0] || 'A';
            }
            renderRemoteTargets();
          } else if (msg.type === 'PREVIEW') {
            const rc = state.remoteClient;
            rc.page = msg.page || 0;
            rc.total = msg.total || 0;
            rc.zoom = msg.zoom || 1;
            rc.panX = msg.panX || 0;
            rc.panY = msg.panY || 0;
            rc.locked = !!msg.locked;
            rc.black = !!msg.black;

            dom.rmPageInfo.textContent = rc.total > 0 ? `${rc.page} / ${rc.total}` : '0 / 0';
            dom.rmBadge.classList.toggle('hidden', !rc.locked);
            dom.rmLock.classList.toggle('is-active', rc.locked);
            dom.rmBlack.classList.toggle('is-active', rc.black);
            const note = msg.note || '';
            dom.rmNoteText.textContent = note || 'ไม่มีโน้ตสำหรับหน้านี้';
            dom.rmNoteDot.classList.toggle('hidden', !note.trim());

            if (msg.dataUrl) {
              dom.rmPreviewImg.onload = () => applyRemotePreviewTransform();
              dom.rmPreviewImg.src = msg.dataUrl;
              dom.rmPreviewImg.classList.remove('hidden');
              dom.rmPreviewEmpty.classList.add('hidden');
            } else {
              dom.rmPreviewImg.classList.add('hidden');
              dom.rmPreviewEmpty.classList.remove('hidden');
            }
          }
        });
        conn.on('close', () => {
          dom.rmRoomStatus.textContent = 'การเชื่อมต่อหลุด';
          dom.rmRoomStatus.classList.remove('ok');
        });
      });

      peer.on('error', () => {
        dom.rmJoinError.textContent = 'เชื่อมต่อห้องไม่ได้ — ตรวจสอบรหัสห้องและอินเทอร์เน็ต';
        dom.rmRoomStatus.textContent = 'เชื่อมต่อไม่สำเร็จ';
      });
    } catch (_) {
      dom.rmJoinError.textContent = 'โหลดระบบเชื่อมต่อไม่สำเร็จ';
    }
  }

  function bindRemoteControls() {
    const buzz = () => navigator.vibrate?.(12);
    dom.rmJoinBtn.addEventListener('click', () => connectRemoteClient(dom.rmJoinInput.value));
    dom.rmBackToHost.addEventListener('click', () => {
      dom.remoteApp.classList.add('hidden');
      dom.desktopApp.classList.remove('hidden');
      document.body.classList.remove('mode-remote');
      renderMainStage();
    });
    dom.rmPrev.addEventListener('click', () => { buzz(); sendRemote({ type: 'STEP', delta: -1 }); });
    dom.rmNext.addEventListener('click', () => { buzz(); sendRemote({ type: 'STEP', delta: 1 }); });
    dom.rmBlack.addEventListener('click', () => { buzz(); sendRemote({ type: 'BLACK' }); });
    dom.rmLock.addEventListener('click', () => { buzz(); sendRemote({ type: 'LOCK' }); });

    const sendRmZoom = (z) => {
      const rc = state.remoteClient;
      rc.zoom = clamp(z, 1, 4);
      if (rc.zoom <= 1.001) { rc.panX = 0; rc.panY = 0; }
      const maxPan = Math.max(0, (rc.zoom - 1) / 2);
      rc.panX = clamp(rc.panX, -maxPan, maxPan);
      rc.panY = clamp(rc.panY, -maxPan, maxPan);
      applyRemotePreviewTransform();
      sendRemote({ type: 'ZOOM', zoom: rc.zoom, panX: rc.panX, panY: rc.panY });
    };
    dom.rmZoomOut.addEventListener('click', () => sendRmZoom(state.remoteClient.zoom - 0.25));
    dom.rmZoomReset.addEventListener('click', () => sendRmZoom(1));
    dom.rmZoomIn.addEventListener('click', () => sendRmZoom(state.remoteClient.zoom + 0.25));

    dom.rmTabPad.addEventListener('click', () => {
      dom.rmTabPad.classList.add('active');
      dom.rmTabNote.classList.remove('active');
      dom.rmPadPanel.classList.remove('hidden');
      dom.rmNotePanel.classList.add('hidden');
    });
    dom.rmTabNote.addEventListener('click', () => {
      dom.rmTabNote.classList.add('active');
      dom.rmTabPad.classList.remove('active');
      dom.rmNotePanel.classList.remove('hidden');
      dom.rmPadPanel.classList.add('hidden');
    });

    // Touchpad laser
    let lastPadTs = 0;
    const handlePad = (e) => {
      const t = e.touches ? e.touches[0] : e;
      if (!t) return;
      const box = dom.rmTouchpad.getBoundingClientRect();
      const x = clamp((t.clientX - box.left) / box.width, 0, 1);
      const y = clamp((t.clientY - box.top) / box.height, 0, 1);
      dom.rmLaserDot.style.left = `${x * 100}%`;
      dom.rmLaserDot.style.top = `${y * 100}%`;
      dom.rmLaserDot.classList.remove('hidden');
      const now = Date.now();
      if (now - lastPadTs > 32) {
        lastPadTs = now;
        sendRemote({ type: 'LASER', active: true, x, y });
      }
    };
    dom.rmTouchpad.addEventListener('pointerdown', (e) => { dom.rmTouchpad.setPointerCapture?.(e.pointerId); handlePad(e); });
    dom.rmTouchpad.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') handlePad(e); });
    const endPad = () => { dom.rmLaserDot.classList.add('hidden'); sendRemote({ type: 'LASER', active: false }); };
    dom.rmTouchpad.addEventListener('pointerup', endPad);
    dom.rmTouchpad.addEventListener('pointercancel', endPad);

    // Preview swipe (at 100%) + Drag-to-pan (at >100%) + Pinch-to-zoom + Double-tap
    let panStart = null;
    let swipeStart = null;
    let pinchStart = null;
    let lastTap = 0;
    let lastPanTs = 0;

    dom.rmPreviewWrap.addEventListener('touchstart', (e) => {
      const rc = state.remoteClient;
      if (e.touches.length === 2) {
        pinchStart = {
          dist: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY),
          zoom: rc.zoom
        };
        panStart = null;
        swipeStart = null;
        return;
      }
      if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 270) {
          sendRmZoom(rc.zoom > 1.05 ? 1 : 2);
          lastTap = 0;
          return;
        }
        lastTap = now;
        const t = e.touches[0];
        if (rc.zoom > 1.01) {
          const box = dom.rmPreviewWrap.getBoundingClientRect();
          const fitScale = Math.min(box.width / (dom.rmPreviewImg.naturalWidth || 16), box.height / (dom.rmPreviewImg.naturalHeight || 9));
          panStart = {
            x: t.clientX,
            y: t.clientY,
            panX: rc.panX,
            panY: rc.panY,
            fitW: (dom.rmPreviewImg.naturalWidth || 16) * fitScale,
            fitH: (dom.rmPreviewImg.naturalHeight || 9) * fitScale
          };
          swipeStart = null;
        } else {
          swipeStart = { x: t.clientX, y: t.clientY };
          panStart = null;
        }
      }
    }, { passive: true });

    dom.rmPreviewWrap.addEventListener('touchmove', (e) => {
      const rc = state.remoteClient;
      if (e.touches.length === 2 && pinchStart) {
        e.preventDefault();
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        rc.zoom = clamp(pinchStart.zoom * (dist / Math.max(1, pinchStart.dist)), 1, 4);
        const maxPan = Math.max(0, (rc.zoom - 1) / 2);
        rc.panX = clamp(rc.panX, -maxPan, maxPan);
        rc.panY = clamp(rc.panY, -maxPan, maxPan);
        applyRemotePreviewTransform();
        return;
      }
      if (panStart && e.touches.length === 1) {
        e.preventDefault();
        const t = e.touches[0];
        const maxPan = Math.max(0, (rc.zoom - 1) / 2);
        rc.panX = clamp(panStart.panX + (t.clientX - panStart.x) / Math.max(1, panStart.fitW), -maxPan, maxPan);
        rc.panY = clamp(panStart.panY + (t.clientY - panStart.y) / Math.max(1, panStart.fitH), -maxPan, maxPan);
        applyRemotePreviewTransform();
        const now = Date.now();
        if (now - lastPanTs > 50) {
          lastPanTs = now;
          sendRemote({ type: 'PAN', panX: rc.panX, panY: rc.panY });
        }
      }
    }, { passive: false });

    dom.rmPreviewWrap.addEventListener('touchend', (e) => {
      const rc = state.remoteClient;
      if (pinchStart && e.touches.length < 2) {
        pinchStart = null;
        sendRemote({ type: 'ZOOM', zoom: rc.zoom, panX: rc.panX, panY: rc.panY });
      }
      if (panStart) {
        panStart = null;
        sendRemote({ type: 'PAN', panX: rc.panX, panY: rc.panY });
      }
      if (swipeStart && e.changedTouches[0]) {
        const dx = e.changedTouches[0].clientX - swipeStart.x;
        const dy = e.changedTouches[0].clientY - swipeStart.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          buzz();
          sendRemote({ type: 'STEP', delta: dx < 0 ? 1 : -1 });
        }
        swipeStart = null;
      }
    }, { passive: true });
  }

  // ================= EVENT BINDINGS =================
  function bindDesktopEvents() {
    dom.btnAddFiles.addEventListener('click', () => dom.fileInput.click());
    dom.fileInput.addEventListener('change', (e) => {
      addPdfFiles(e.target.files);
      e.target.value = '';
    });

    // Drag & drop PDF files onto stage
    dom.stageWrap.addEventListener('dragover', (e) => {
      e.preventDefault();
      dom.dropHint.classList.remove('hidden');
    });
    dom.stageWrap.addEventListener('dragleave', (e) => {
      if (!dom.stageWrap.contains(e.relatedTarget)) dom.dropHint.classList.add('hidden');
    });
    dom.stageWrap.addEventListener('drop', (e) => {
      e.preventDefault();
      dom.dropHint.classList.add('hidden');
      addPdfFiles(e.dataTransfer.files);
    });

    dom.btnDetectScreens.addEventListener('click', detectScreens);
    dom.btnWakeLock.addEventListener('click', toggleWakeLock);
    dom.btnSlideSorter.addEventListener('click', openSlideSorter);
    dom.sorterClose.addEventListener('click', () => dom.sorterModal.classList.add('hidden'));

    dom.btnMobileModal.addEventListener('click', () => {
      dom.customBaseUrl.value = getDefaultBaseUrl();
      renderQrCode();
      ensureHostPeer();
      dom.mobileModal.classList.remove('hidden');
    });
    dom.mobileClose.addEventListener('click', () => dom.mobileModal.classList.add('hidden'));
    dom.btnApplyUrl.addEventListener('click', () => {
      const val = dom.customBaseUrl.value.trim();
      if (val) localStorage.setItem(BASE_URL_KEY, val);
      renderQrCode();
      showToast('อัปเดตลิงก์ QR Code แล้ว');
    });
    dom.btnCopyUrl.addEventListener('click', async () => {
      const url = buildRemoteUrl();
      try {
        await navigator.clipboard.writeText(url);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast('คัดลอกลิงก์แล้ว');
    });
    dom.btnOpenRemoteSelf.addEventListener('click', () => {
      dom.mobileModal.classList.add('hidden');
      enterRemoteMode(state.roomCode);
    });
    dom.btnEnterRemote.addEventListener('click', () => enterRemoteMode(''));

    // Main stage controls
    dom.btnPrev.addEventListener('click', () => stepDisplay(getActiveDisplay(), -1));
    dom.btnNext.addEventListener('click', () => stepDisplay(getActiveDisplay(), 1));
    dom.btnZoomOut.addEventListener('click', () => { const d = getActiveDisplay(); setZoomAt(d, d.zoom - 0.25, undefined, undefined, dom.stageWrap, stageRect, stageOrig); });
    dom.btnZoomReset.addEventListener('click', () => { const d = getActiveDisplay(); setZoomAt(d, 1, undefined, undefined, dom.stageWrap, stageRect, stageOrig); });
    dom.btnZoomIn.addEventListener('click', () => { const d = getActiveDisplay(); setZoomAt(d, d.zoom + 0.25, undefined, undefined, dom.stageWrap, stageRect, stageOrig); });

    dom.btnLaser.addEventListener('click', () => {
      state.tool = state.tool === 'laser' ? 'none' : 'laser';
      renderMainStage();
    });
    dom.btnPen.addEventListener('click', () => {
      state.tool = state.tool === 'pen' ? 'none' : 'pen';
      renderMainStage();
    });
    dom.btnUndo.addEventListener('click', () => {
      const d = getActiveDisplay();
      const key = strokeKey(d);
      if (state.strokes[key]?.length) {
        state.strokes[key].pop();
        drawOverlayLayer(dom.overlayCanvas, dom.stageWrap, stageRect, d);
        syncProjector(d);
      }
    });
    dom.btnClearDraw.addEventListener('click', () => {
      const d = getActiveDisplay();
      delete state.strokes[strokeKey(d)];
      drawOverlayLayer(dom.overlayCanvas, dom.stageWrap, stageRect, d);
      syncProjector(d);
    });

    dom.btnLock.addEventListener('click', () => { const d = getActiveDisplay(); d.locked = !d.locked; onDisplayChanged(d, false); });
    dom.btnBlack.addEventListener('click', () => { const d = getActiveDisplay(); d.black = !d.black; if (d.black) d.white = false; onDisplayChanged(d, false); });
    dom.btnWhite.addEventListener('click', () => { const d = getActiveDisplay(); d.white = !d.white; if (d.white) d.black = false; onDisplayChanged(d, false); });

    dom.btnFullModal.addEventListener('click', () => {
      dom.fsModal.classList.remove('hidden');
      dom.fsModal.focus();
      requestAnimationFrame(renderFullscreenStage);
    });
    dom.fsClose.addEventListener('click', () => dom.fsModal.classList.add('hidden'));
    dom.fsPrev.addEventListener('click', () => stepDisplay(getActiveDisplay(), -1));
    dom.fsNext.addEventListener('click', () => stepDisplay(getActiveDisplay(), 1));
    dom.fsZoomOut.addEventListener('click', () => { const d = getActiveDisplay(); setZoomAt(d, d.zoom - 0.25, undefined, undefined, dom.fsWrap, fsRect, fsOrig); });
    dom.fsZoomReset.addEventListener('click', () => { const d = getActiveDisplay(); setZoomAt(d, 1, undefined, undefined, dom.fsWrap, fsRect, fsOrig); });
    dom.fsZoomIn.addEventListener('click', () => { const d = getActiveDisplay(); setZoomAt(d, d.zoom + 0.25, undefined, undefined, dom.fsWrap, fsRect, fsOrig); });
    dom.fsLock.addEventListener('click', () => { const d = getActiveDisplay(); d.locked = !d.locked; onDisplayChanged(d, false); renderFullscreenStage(); });
    dom.fsBlack.addEventListener('click', () => { const d = getActiveDisplay(); d.black = !d.black; onDisplayChanged(d, false); renderFullscreenStage(); });

    dom.btnAddDisplay.addEventListener('click', () => {
      const nextChar = String.fromCharCode(65 + state.displays.length);
      state.displays.push(makeDisplay(nextChar));
      renderDisplayCards();
      sendHostMeta();
    });

    dom.noteInput.addEventListener('input', () => {
      const d = getActiveDisplay();
      const key = strokeKey(d);
      if (!key) return;
      state.notes[key] = dom.noteInput.value;
      saveNotes();
      scheduleRemotePreview(d.id);
    });

    dom.btnTimerToggle.addEventListener('click', () => {
      if (state.timer.running) {
        clearInterval(state.timer.iv);
        state.timer.running = false;
        dom.btnTimerToggle.textContent = 'เริ่ม';
      } else {
        state.timer.running = true;
        dom.btnTimerToggle.textContent = 'พัก';
        state.timer.iv = setInterval(() => {
          state.timer.sec++;
          dom.timerText.textContent = formatTimer(state.timer.sec);
        }, 1000);
      }
    });
    dom.btnTimerReset.addEventListener('click', () => {
      clearInterval(state.timer.iv);
      state.timer.running = false;
      state.timer.sec = 0;
      dom.timerText.textContent = '00:00';
      dom.btnTimerToggle.textContent = 'เริ่ม';
    });

    // Global keyboard shortcuts (e.code works on Thai keyboard)
    window.addEventListener('keydown', (e) => {
      if (!dom.remoteApp.classList.contains('hidden')) return;
      if (e.target.closest('input, textarea, select')) return;

      const d = getActiveDisplay();
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        dom.btnUndo.click();
        return;
      }
      if (e.code === 'Escape') {
        dom.fsModal.classList.add('hidden');
        dom.sorterModal.classList.add('hidden');
        dom.mobileModal.classList.add('hidden');
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'Space' || e.code === 'PageDown') {
        e.preventDefault();
        stepDisplay(d, 1);
      } else if (e.code === 'ArrowLeft' || e.code === 'PageUp') {
        e.preventDefault();
        stepDisplay(d, -1);
      } else if (e.code === 'KeyL') {
        d.locked = !d.locked;
        onDisplayChanged(d, false);
      } else if (e.code === 'KeyB') {
        d.black = !d.black;
        if (d.black) d.white = false;
        onDisplayChanged(d, false);
      } else if (e.code === 'KeyW') {
        d.white = !d.white;
        if (d.white) d.black = false;
        onDisplayChanged(d, false);
      } else if (e.code === 'KeyP') {
        state.tool = state.tool === 'laser' ? 'none' : 'laser';
        renderMainStage();
      } else if (e.code === 'KeyC') {
        dom.btnClearDraw.click();
      } else if (e.code === 'KeyG') {
        openSlideSorter();
      } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        setZoomAt(d, d.zoom + 0.25, undefined, undefined, dom.stageWrap, stageRect, stageOrig);
      } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        setZoomAt(d, d.zoom - 0.25, undefined, undefined, dom.stageWrap, stageRect, stageOrig);
      } else if (e.code === 'Digit0' || e.code === 'Numpad0') {
        setZoomAt(d, 1, undefined, undefined, dom.stageWrap, stageRect, stageOrig);
      }
    });

    bindStagePointers(dom.stageWrap, dom.overlayCanvas, dom.baseCanvas, () => stageRect, () => stageOrig, false);
    bindStagePointers(dom.fsWrap, dom.fsOverlayCanvas, dom.fsBaseCanvas, () => fsRect, () => fsOrig, true);

    if ('ResizeObserver' in window) {
      new ResizeObserver(() => renderMainStage()).observe(dom.stageWrap);
      new ResizeObserver(() => {
        if (!dom.fsModal.classList.contains('hidden')) renderFullscreenStage();
      }).observe(dom.fsWrap);
    }
    window.addEventListener('resize', () => renderMainStage());
  }

  // ================= INIT =================
  function init() {
    setupBroadcast();
    bindDesktopEvents();
    bindRemoteControls();
    renderDeckList();
    renderDisplayCards();
    renderSlidePlaylist();

    const params = new URLSearchParams(window.location.search);
    const remoteRoom = params.get('remote');
    if (remoteRoom) {
      enterRemoteMode(remoteRoom);
    } else {
      renderMainStage();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

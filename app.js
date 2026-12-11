(() => {
  const ASSETS = {
    desktop: {
      title: '橫式',
      meta: '2560 × 1440',
      src: 'assets/moonlight-pier-desktop.png',
      filename: 'moonlight-pier-2560x1440.png',
      alt: '橫式原圖（2560×1440）',
    },
    phone: {
      title: '直式',
      meta: '1290 × 2796',
      src: 'assets/moonlight-pier-phone.png',
      filename: 'moonlight-pier-1290x2796.png',
      alt: '直式原圖（1290×2796）',
    },
    avatar: {
      title: '方形',
      meta: '800 × 800',
      src: 'assets/moonlight-reverb-avatar.png',
      filename: 'moonlight-pier-800x800.png',
      alt: '方形原圖（800×800）',
    },
  };

  const body = document.body;
  const arrival = document.getElementById('arrival');
  const openGiftBtn = document.getElementById('open-gift');
  const openMoonBtn = document.getElementById('open-moon');
  const keepsake = document.getElementById('keepsake');
  const stageViewport = document.getElementById('stage-viewport');
  const stageFrame = document.getElementById('stage-frame');
  const shimmerCanvas = document.getElementById('shimmer-canvas');
  const toggleShimmerBtn = document.getElementById('toggle-shimmer');
  const openOriginalsBtn = document.getElementById('open-originals');
  const liveStatus = document.getElementById('live-status');

  const sheet = document.getElementById('originals-dialog');
  const sheetTitle = document.getElementById('sheet-title');
  const sheetMeta = document.getElementById('sheet-meta');
  const sheetBackBtn = document.getElementById('sheet-back');
  const sheetCloseBtn = document.getElementById('sheet-close');
  const sheetList = document.getElementById('sheet-list');
  const sheetViewer = document.getElementById('sheet-viewer');
  const viewerImg = document.getElementById('viewer-img');
  const viewerRaw = document.getElementById('viewer-raw');
  const viewerDownload = document.getElementById('viewer-download');

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let userPausedShimmer = prefersReducedMotion.matches;
  let canvasInView = true;
  let rafId = null;

  function announce(msg) {
    liveStatus.textContent = msg;
  }

  /* ---------------------------------------------------------
     1. Opening Veil
     --------------------------------------------------------- */
  function openKeepsake() {
    if (!body.classList.contains('veil-active')) return;
    body.classList.remove('veil-active');
    keepsake.removeAttribute('aria-hidden');
    arrival.classList.add('is-leaving');

    const finish = () => {
      arrival.hidden = true;
    };

    if (prefersReducedMotion.matches || arrival.getAnimations().length === 0) {
      finish();
    } else {
      arrival.addEventListener('transitionend', finish, { once: true });
      window.setTimeout(() => { if (!arrival.hidden) finish(); }, 980);
    }

    syncShimmerLoop();
  }

  openGiftBtn.addEventListener('click', openKeepsake);
  openMoonBtn.addEventListener('click', openKeepsake);

  /* ---------------------------------------------------------
     2. Direct Pinch-to-Zoom, Trackpad Zoom, Drag Pan & Double-Tap
     --------------------------------------------------------- */
  const MIN_SCALE = 1;
  const MAX_SCALE = 3.6;
  let scale = 1;
  let panX = 0;
  let panY = 0;
  const activePointers = new Map();
  let lastPinchDist = 0;
  let lastMidX = 0;
  let lastMidY = 0;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let safariGestureBaseScale = 1;
  let usingSafariGesture = false;

  function clampTransform() {
    scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
    const rect = stageViewport.getBoundingClientRect();
    const minX = rect.width * (1 - scale);
    const minY = rect.height * (1 - scale);
    panX = Math.max(minX, Math.min(0, panX));
    panY = Math.max(minY, Math.min(0, panY));
    if (scale <= 1.005) {
      scale = 1;
      panX = 0;
      panY = 0;
    }
  }

  function applyTransform(animate = false) {
    clampTransform();
    stageFrame.classList.toggle('is-animating', animate);
    stageFrame.style.transform = `translate3d(${panX.toFixed(2)}px, ${panY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    stageViewport.classList.toggle('is-zoomed', scale > 1.01);
  }

  function zoomAroundPoint(newScale, clientX, clientY, animate = false) {
    const rect = stageViewport.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, newScale));
    const ratio = clamped / scale;
    panX = cx - (cx - panX) * ratio;
    panY = cy - (cy - panY) * ratio;
    scale = clamped;
    applyTransform(animate);
  }

  function resetZoom(animate = true) {
    scale = 1;
    panX = 0;
    panY = 0;
    applyTransform(animate);
  }

  // Multi-touch mobile pinch + single-pointer drag when zoomed
  stageViewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stageViewport.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      if (scale > 1.01) stageViewport.classList.add('is-dragging');
      // Detect gentle double-tap on touch devices
      if (e.pointerType !== 'mouse') {
        const now = performance.now();
        const dist = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY);
        if (now - lastTapTime < 300 && dist < 32) {
          lastTapTime = 0;
          if (scale > 1.08) {
            resetZoom(true);
          } else {
            zoomAroundPoint(2.2, e.clientX, e.clientY, true);
          }
          return;
        }
        lastTapTime = now;
        lastTapX = e.clientX;
        lastTapY = e.clientY;
      }
    } else if (activePointers.size === 2) {
      stageViewport.classList.remove('is-dragging');
      const [p1, p2] = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      lastMidX = (p1.x + p2.x) * 0.5;
      lastMidY = (p1.y + p2.y) * 0.5;
    }
  });

  stageViewport.addEventListener('pointermove', (e) => {
    const prev = activePointers.get(e.pointerId);
    if (!prev) return;

    if (activePointers.size === 1) {
      if (scale > 1.01) {
        panX += e.clientX - prev.x;
        panY += e.clientY - prev.y;
        applyTransform(false);
      }
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    } else if (activePointers.size === 2) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [p1, p2] = Array.from(activePointers.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;

      if (lastPinchDist > 0) {
        panX += midX - lastMidX;
        panY += midY - lastMidY;
        zoomAroundPoint(scale * (dist / lastPinchDist), midX, midY, false);
      }
      lastPinchDist = dist;
      lastMidX = midX;
      lastMidY = midY;
    }
  });

  function releasePointer(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;
    if (activePointers.size === 0) stageViewport.classList.remove('is-dragging');
  }

  stageViewport.addEventListener('pointerup', releasePointer);
  stageViewport.addEventListener('pointercancel', releasePointer);

  // Desktop double-click to zoom / reset cleanly
  stageViewport.addEventListener('dblclick', (e) => {
    if (scale > 1.08) {
      resetZoom(true);
    } else {
      zoomAroundPoint(2.2, e.clientX, e.clientY, true);
    }
  });

  // Mac trackpad pinch (ctrlKey + wheel), trackpad 2-finger pan when zoomed, and mouse wheel zoom
  stageViewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (usingSafariGesture) return;

    if (e.ctrlKey) {
      // macOS Chrome / Firefox / Safari trackpad pinch
      const factor = Math.exp(-e.deltaY * 0.01);
      zoomAroundPoint(scale * factor, e.clientX, e.clientY, false);
    } else if (scale > 1.01) {
      // Two-finger pan on trackpad while zoomed in
      panX -= e.deltaX;
      panY -= e.deltaY;
      applyTransform(false);
    } else if (Math.abs(e.deltaY) >= 4 && e.deltaX === 0) {
      // Gentle scroll-wheel zoom when starting from 1x
      const factor = Math.exp(-e.deltaY * 0.0025);
      if (factor > 1) {
        zoomAroundPoint(scale * factor, e.clientX, e.clientY, false);
      }
    }
  }, { passive: false });

  // Safari native GestureEvent (macOS trackpad & iOS Safari pinch without zooming page chrome)
  stageViewport.addEventListener('gesturestart', (e) => {
    e.preventDefault();
    usingSafariGesture = true;
    safariGestureBaseScale = scale;
  });

  stageViewport.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    const rect = stageViewport.getBoundingClientRect();
    const cx = typeof e.clientX === 'number' && e.clientX > 0 ? e.clientX : rect.left + rect.width * 0.5;
    const cy = typeof e.clientY === 'number' && e.clientY > 0 ? e.clientY : rect.top + rect.height * 0.5;
    zoomAroundPoint(safariGestureBaseScale * e.scale, cx, cy, false);
  });

  stageViewport.addEventListener('gestureend', (e) => {
    e.preventDefault();
    usingSafariGesture = false;
  });

  // Keyboard zoom shortcuts (+, -, 0 / Esc to reset when modal is closed)
  document.addEventListener('keydown', (e) => {
    if (body.classList.contains('veil-active') || sheet.open) return;
    const rect = stageViewport.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    if (e.key === '+' || e.key === '=') {
      zoomAroundPoint(scale * 1.25, cx, cy, true);
    } else if (e.key === '-') {
      zoomAroundPoint(scale / 1.25, cx, cy, true);
    } else if ((e.key === '0' || e.key === 'Escape') && scale > 1.01) {
      resetZoom(true);
    }
  });

  window.addEventListener('resize', () => applyTransform(false));

  /* ---------------------------------------------------------
     3. Subtle Ambient Starlight, Lighthouse & Water Shimmer
     --------------------------------------------------------- */
  const sctx = shimmerCanvas.getContext('2d');
  const particles = [];
  const waterGlints = [];

  function initShimmerData() {
    particles.length = 0;
    waterGlints.length = 0;
    let seed = 202612;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 40; i++) {
      particles.push({
        x: 0.04 + rand() * 0.92,
        y: 0.04 + rand() * 0.42,
        r: 0.85 + rand() * 1.25,
        phase: rand() * Math.PI * 2,
        speed: 0.5 + rand() * 0.85,
        warm: rand() > 0.55,
      });
    }

    for (let i = 0; i < 14; i++) {
      particles.push({
        x: 0.56 + rand() * 0.18,
        y: 0.36 + rand() * 0.17,
        r: 0.95 + rand() * 1.25,
        phase: rand() * Math.PI * 2,
        speed: 0.65 + rand() * 0.8,
        warm: true,
        drift: true,
      });
    }

    for (let i = 0; i < 14; i++) {
      waterGlints.push({
        x: 0.59 + (rand() - 0.5) * 0.075,
        y: 0.55 + rand() * 0.28,
        w: 0.016 + rand() * 0.026,
        phase: rand() * Math.PI * 2,
        speed: 0.6 + rand() * 0.7,
      });
    }
  }

  function resizeShimmerCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(shimmerCanvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(shimmerCanvas.clientHeight * dpr));
    if (shimmerCanvas.width !== w || shimmerCanvas.height !== h) {
      shimmerCanvas.width = w;
      shimmerCanvas.height = h;
    }
  }

  function drawShimmer(now) {
    resizeShimmerCanvas();
    const w = shimmerCanvas.width;
    const h = shimmerCanvas.height;
    const t = now * 0.001;

    sctx.clearRect(0, 0, w, h);

    // Faint breathing glow on the distant lighthouse
    const lhPulse = 0.55 + 0.45 * Math.sin(t * 0.85);
    const lhx = w * 0.816;
    const lhy = h * 0.496;
    const lhRadius = w * (0.013 + 0.005 * lhPulse);
    const lhGrad = sctx.createRadialGradient(lhx, lhy, 0, lhx, lhy, lhRadius);
    lhGrad.addColorStop(0, `rgba(255, 240, 195, ${(0.36 * lhPulse).toFixed(3)})`);
    lhGrad.addColorStop(0.5, `rgba(245, 215, 145, ${(0.11 * lhPulse).toFixed(3)})`);
    lhGrad.addColorStop(1, 'rgba(245, 215, 145, 0)');
    sctx.fillStyle = lhGrad;
    sctx.beginPath();
    sctx.arc(lhx, lhy, lhRadius, 0, Math.PI * 2);
    sctx.fill();

    // Subtle distant plane blink
    const planeBlink = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.45), 3);
    sctx.fillStyle = `rgba(255, 244, 218, ${(0.42 * planeBlink).toFixed(3)})`;
    sctx.beginPath();
    sctx.arc(w * 0.826, h * 0.385, Math.max(1.1, w * 0.0012), 0, Math.PI * 2);
    sctx.fill();

    for (const p of particles) {
      const alpha = 0.08 + 0.48 * (0.5 + 0.5 * Math.sin(t * p.speed + p.phase));
      const dx = p.drift ? Math.sin(t * 0.4 + p.phase) * w * 0.0028 : 0;
      const dy = p.drift ? Math.cos(t * 0.35 + p.phase) * h * 0.0035 : 0;
      const px = p.x * w + dx;
      const py = p.y * h + dy;
      const pr = p.r * (w / 1100);
      sctx.fillStyle = p.warm
        ? `rgba(255, 238, 196, ${alpha.toFixed(3)})`
        : `rgba(220, 235, 255, ${(alpha * 0.85).toFixed(3)})`;
      sctx.beginPath();
      sctx.arc(px, py, Math.max(0.7, pr), 0, Math.PI * 2);
      sctx.fill();
    }

    for (const g of waterGlints) {
      const a = 0.04 + 0.13 * (0.5 + 0.5 * Math.sin(t * g.speed + g.phase));
      const gx = g.x * w + Math.sin(t * 0.45 + g.phase) * w * 0.002;
      const gy = g.y * h;
      const gw = g.w * w;
      const gh = Math.max(1.1, h * 0.002);
      const grad = sctx.createLinearGradient(gx - gw, gy, gx + gw, gy);
      grad.addColorStop(0, 'rgba(255, 238, 196, 0)');
      grad.addColorStop(0.5, `rgba(255, 238, 196, ${a.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 238, 196, 0)');
      sctx.fillStyle = grad;
      sctx.fillRect(gx - gw, gy - gh * 0.5, gw * 2, gh);
    }

    rafId = window.requestAnimationFrame(drawShimmer);
  }

  function updateShimmerButtonLabel() {
    toggleShimmerBtn.textContent = userPausedShimmer ? '微光' : '靜止';
  }

  function syncShimmerLoop() {
    const shouldRun = !userPausedShimmer && canvasInView && !document.hidden && !body.classList.contains('veil-active');
    shimmerCanvas.classList.toggle('is-paused', userPausedShimmer);

    if (shouldRun && rafId === null) {
      rafId = window.requestAnimationFrame(drawShimmer);
    } else if (!shouldRun && rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
      if (userPausedShimmer) {
        sctx.clearRect(0, 0, shimmerCanvas.width, shimmerCanvas.height);
      }
    }
  }

  toggleShimmerBtn.addEventListener('click', () => {
    userPausedShimmer = !userPausedShimmer;
    updateShimmerButtonLabel();
    syncShimmerLoop();
    announce(userPausedShimmer ? '已暫停微光' : '已開啟微光');
  });

  document.addEventListener('visibilitychange', syncShimmerLoop);

  if ('contentVisibility' in document.documentElement.style) {
    shimmerCanvas.addEventListener('contentvisibilityautostatechange', (event) => {
      canvasInView = !event.skipped;
      syncShimmerLoop();
    });
  } else if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        canvasInView = entry.isIntersecting;
      }
      syncShimmerLoop();
    }, { rootMargin: '120px' });
    observer.observe(shimmerCanvas);
  }

  initShimmerData();
  updateShimmerButtonLabel();

  /* ---------------------------------------------------------
     4. Quiet Originals Sheet (<dialog closedby="any"> + Fallbacks)
     --------------------------------------------------------- */
  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    window.getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = window.getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
  }

  function showListView() {
    sheet.classList.remove('is-viewing');
    sheetTitle.textContent = '原圖';
    sheetMeta.hidden = true;
    sheetBackBtn.hidden = true;
    sheetViewer.hidden = true;
    sheetList.hidden = false;
  }

  function showAssetView(key) {
    const item = ASSETS[key];
    if (!item) return;
    sheet.classList.add('is-viewing');
    sheetTitle.textContent = item.title;
    sheetMeta.textContent = item.meta;
    sheetMeta.hidden = false;
    sheetBackBtn.hidden = false;
    viewerImg.src = item.src;
    viewerImg.alt = item.alt;
    viewerRaw.href = item.src;
    viewerDownload.href = item.src;
    viewerDownload.download = item.filename;
    sheetList.hidden = true;
    sheetViewer.hidden = false;
  }

  async function closeSheet() {
    if (!sheet.open) return;
    if (!supportsTopLayerExit()) {
      sheet.setAttribute('data-closing', '');
      const animations = sheet.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => window.setTimeout(r, 800)),
        ]);
      }
      if (!sheet.hasAttribute('data-closing')) return;
      sheet.removeAttribute('data-closing');
    }
    sheet.close();
  }

  openOriginalsBtn.addEventListener('click', () => {
    sheet.removeAttribute('data-closing');
    showListView();
    sheet.showModal();
  });

  document.querySelectorAll('[data-preview]').forEach((btn) => {
    btn.addEventListener('click', () => showAssetView(btn.dataset.preview));
  });

  sheetBackBtn.addEventListener('click', showListView);
  sheetCloseBtn.addEventListener('click', closeSheet);

  sheet.addEventListener('cancel', (event) => {
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      closeSheet();
    }
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    sheet.addEventListener('click', (event) => {
      if (event.target !== sheet) return;
      const rect = sheet.getBoundingClientRect();
      const inside = (
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      );
      if (!inside) {
        closeSheet();
      }
    });
  }
})();

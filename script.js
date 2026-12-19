/* =========================================================
   I love you — a heart made of words
   Vanilla canvas animation, no dependencies.
   ========================================================= */

(() => {
  'use strict';

  const WORD = 'I love you';
  const FONT_STACK = 'Georgia, "Times New Roman", "Noto Serif", serif';
  const FONT_WEIGHT = 500;

  /* All reasons live here: edit, reorder or add lines freely. */
  const LOVE_REASONS = [
    'Ты очень красивая.',
    'Ты такая милая.',
    'Мне очень хорошо с тобой.',
    'Рядом с тобой я счастлив.',
    'С тобой никогда не бывает скучно.',
    'Ты всегда поднимаешь мне настроение.',
    'Ты заботишься обо мне.',
    'У тебя очень доброе сердце.',
    'Ты моя любимая врединка.',
    'Ты переживаешь за меня.',
    'Ты такая нежная.',
    'Ты такая ласковая.',
    'С тобой я чувствую себя уютно.',
  ];

  /* Share of the heart's height given to the lid; the rest is the base. */
  const SEAM = 0.48;

  /* red -> rose -> blush -> white -> back to rose */
  const PALETTE = [
    [255, 38, 78],
    [255, 72, 110],
    [255, 112, 146],
    [255, 156, 182],
    [255, 205, 221],
    [255, 238, 244],
    [255, 150, 178],
  ];

  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const note = document.getElementById('note');
  const heartBox = document.getElementById('heartBox');
  const lidFace = document.getElementById('lidFace');
  const baseFace = document.getElementById('baseFace');
  const lidCtx = lidFace.getContext('2d');
  const baseCtx = baseFace.getContext('2d');
  const letterStage = document.getElementById('letterStage');
  const notesGrid = document.getElementById('notesGrid');
  const finale = document.getElementById('finale');
  const replayBtn = document.getElementById('replayBtn');

  const wordLayer = document.createElement('canvas');
  const wctx = wordLayer.getContext('2d');
  const glowLayer = document.createElement('canvas');
  const gctx = glowLayer.getContext('2d');

  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reduceMQ.matches;

  const supportsFilter = (() => {
    try {
      const probe = document.createElement('canvas').getContext('2d');
      if (!probe) return false;
      probe.filter = 'blur(1px)';
      return probe.filter === 'blur(1px)';
    } catch (err) {
      return false;
    }
  })();

  /* ---------------- helpers ---------------- */

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);

  function pointInPoly(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0];
      const yi = pts[i][1];
      const xj = pts[j][0];
      const yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  /* shortest distance from a point to the closed polygon outline */
  function distanceToPolygon(px, py, pts) {
    let best = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0];
      const ay = pts[j][1];
      const vx = pts[i][0] - ax;
      const vy = pts[i][1] - ay;
      const len2 = vx * vx + vy * vy;
      let t = len2 ? ((px - ax) * vx + (py - ay) * vy) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - (ax + vx * t);
      const dy = py - (ay + vy * t);
      const d = Math.hypot(dx, dy);
      if (d < best) best = d;
    }
    return best;
  }

  /* distance from a word footprint to the heart outline: the smallest gap
     between any of the word's four rotated corners and the border.
     Outer words (whatever side they hug) get the smallest values. */
  function wordDepth(p, pts) {
    const c = Math.cos(p.rot || 0);
    const s = Math.sin(p.rot || 0);
    const hw = p.w * 0.5;
    const hh = p.size * 0.62;
    let best = Infinity;
    for (let k = 0; k < 4; k++) {
      const lx = k === 0 || k === 3 ? -hw : hw;
      const ly = k < 2 ? -hh : hh;
      const d = distanceToPolygon(p.x + lx * c - ly * s, p.y + lx * s + ly * c, pts);
      if (d < best) best = d;
    }
    return best;
  }

  function colorAt(u) {
    const n = PALETTE.length;
    const x = (((u % 1) + 1) % 1) * n;
    const i = Math.floor(x);
    const f = x - i;
    const a = PALETTE[i % n];
    const b = PALETTE[(i + 1) % n];
    return [
      a[0] + (b[0] - a[0]) * f,
      a[1] + (b[1] - a[1]) * f,
      a[2] + (b[2] - a[2]) * f,
    ];
  }

  function heartbeat(t) {
    if (t < 0) return 0;
    const p = (t % 1.45) / 1.45;
    const bump = (x, c, s) => Math.exp(-((x - c) * (x - c)) / (2 * s * s));
    return bump(p, 0.055, 0.045) + 0.6 * bump(p, 0.2, 0.055) + 0.1 * bump(p, 0.33, 0.1);
  }

  /* ---------------- pre-rendered sprites ---------------- */

  function makeDotSprite(size, core, edge, tail) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, core);
    grad.addColorStop(0.3, edge);
    grad.addColorStop(1, tail);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  const dotSprites = [
    makeDotSprite(64, 'rgba(255,255,255,.95)', 'rgba(255,196,220,.5)', 'rgba(255,120,160,0)'),
    makeDotSprite(64, 'rgba(255,224,236,.9)', 'rgba(255,120,160,.45)', 'rgba(255,60,110,0)'),
  ];

  const heartGlowSprite = (() => {
    const s = 256;
    const c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, 'rgba(255,66,116,.5)');
    grad.addColorStop(0.42, 'rgba(255,36,86,.2)');
    grad.addColorStop(1, 'rgba(110,0,36,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    return c;
  })();

  /* ---------------- heart geometry ---------------- */

  /* Classic heart: a 45° square with two semicircles on its upper edges.
     Its V-shaped tip can be filled with horizontal words far closer to the
     point than the common parametric heart curve. Unit shape first, then
     normalised to a 0..1 box. */
  const HEART_PTS = (() => {
    const pts = [[0, 1], [-1, 0]];
    const r = Math.SQRT1_2;
    const arc = (ox, oy, a0, a1, n) => {
      for (let i = 1; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
      }
    };
    arc(-0.5, -0.5, (135 * Math.PI) / 180, (315 * Math.PI) / 180, 44);
    arc(0.5, -0.5, (225 * Math.PI) / 180, (405 * Math.PI) / 180, 44);
    pts.push([1, 0]);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const sx = maxX - minX;
    const sy = maxY - minY;
    return pts.map(([x, y]) => [(x - minX) / sx, (y - minY) / sy]);
  })();

  const HEART_ASPECT = 0.914; // height / width of the silhouette above

  /* ---------------- state ---------------- */

  let W = 0;
  let H = 0;
  let dpr = 1;
  let cx = 0;
  let cy = 0;
  let heartW = 0;
  let heartH = 0;
  let words = [];
  let particles = [];
  let startTime = 0;
  let lastFrame = 0;
  let running = false;
  let active = false;      /* the animation should be looping while visible */
  let staticView = false;  /* reduced-motion resting state: finished heart, no loop */
  let rafId = 0;
  let formed = false;
  let formationEnd = 3.4;
  let revealStart = 1;
  let resizeTimer = 0;
  let glowFrame = 0;

  /* box / letters state */
  let state = 'filling';     /* filling -> formed -> opening -> letters -> finale */
  let sceneBoxed = false;    /* canvas now shows only the particle backdrop */
  let pendingAutoOpen = false;
  let autoFollow = true;
  let noteCards = [];
  let timers = [];
  let snapshot = null;
  let boxLeft = 0;
  let boxTop = 0;
  let dockScale = 0.4;
  let dockDy = 0;
  let lettersTop = 0;
  let dockedTop = 0;
  let dockedBottom = 0;

  const NOTE_TILTS = [-1.1, 0.8, -0.6, 1, -0.8, 0.6, -0.9, 0.9, -0.5, 1, -0.7, 0.5, 0];
  const TIMINGS = {
    motion: { lead: 1.32, stagger: 0.36, fly: 0.82, finaleGap: 0.32, scrollLead: 0.3 },
    reduced: { lead: 0.28, stagger: 0.17, fly: 0.28, finaleGap: 0.16, scrollLead: 0 },
  };

  /* ---------------- layout ---------------- */

  function layout() {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);

    const rawDpr = window.devicePixelRatio || 1;
    const maxPixels = 5.5e6;
    dpr = Math.min(rawDpr, 2);
    if (W * H * dpr * dpr > maxPixels) {
      dpr = Math.max(1, Math.round(Math.sqrt(maxPixels / (W * H)) * 20) / 20);
    }

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    wordLayer.width = canvas.width;
    wordLayer.height = canvas.height;
    glowLayer.width = Math.max(1, Math.round(canvas.width * 0.4));
    glowLayer.height = Math.max(1, Math.round(canvas.height * 0.4));

    const compact = W < 620;
    const short = H < 520;
    const noteH = short ? 56 : 76;
    const topPad = short ? Math.max(14, H * 0.04) : Math.max(26, H * 0.055);
    const gap = short ? Math.max(10, H * 0.03) : Math.max(20, H * 0.032);
    const availH = Math.max(140, H - topPad - noteH - gap);

    heartW = Math.min(W * (compact ? 0.95 : 0.8), availH / HEART_ASPECT, 900);
    heartH = heartW * HEART_ASPECT;
    cx = W / 2;
    cy = topPad + availH / 2;

    buildWords();
    buildParticles();
    glowFrame = 0;

    /* sit the caption right under the lowest word, not the abstract bounding box */
    const wordsBottom = words.reduce((m, w) => Math.max(m, w.y + wordHalfHeight(w)), cy);
    const noteTop = Math.min(wordsBottom + gap, H - noteH + 6);
    note.style.setProperty('--note-top', Math.round(noteTop) + 'px');

    updateBoxGeometry();
  }

  /* ---------------- heart-box geometry, notes, snapshot ---------------- */

  function heartClipPolygon() {
    return 'polygon(' + HEART_PTS.map(([x, y]) =>
      (x * 100).toFixed(2) + '% ' + (y * 100).toFixed(2) + '%').join(', ') + ')';
  }

  function updateBoxGeometry() {
    boxLeft = cx - heartW / 2;
    boxTop = cy - heartH / 2;

    const cols = W >= 1180 ? 5 : W >= 880 ? 4 : W >= 640 ? 3 : W >= 480 ? 2 : 1;
    let top;
    let gapBelow;
    if (cols === 1) {
      dockScale = clamp(W / 760, 0.42, 0.52);
      top = Math.max(14, Math.round(H * 0.022));
      gapBelow = 12;
    } else if (cols === 2) {
      dockScale = 0.34;
      top = 16;
      gapBelow = 14;
    } else if (H < 560) {
      dockScale = clamp(H / 1700, 0.22, 0.3);
      top = 10;
      gapBelow = 10;
    } else {
      dockScale = clamp(H / 2450, 0.27, 0.4);
      top = clamp(H * 0.018, 10, 20);
      gapBelow = clamp(H * 0.015, 10, 16);
    }

    /* the raised lid reaches above the box silhouette: keep it inside the viewport */
    const lidRoom = heartH * dockScale * 0.15 + 8;
    if (top < lidRoom) top = lidRoom;

    dockDy = top - boxTop;
    dockedTop = top;
    dockedBottom = top + heartH * dockScale;
    lettersTop = Math.round(dockedBottom + gapBelow);

    heartBox.style.left = boxLeft.toFixed(2) + 'px';
    heartBox.style.top = boxTop.toFixed(2) + 'px';
    heartBox.style.width = heartW.toFixed(2) + 'px';
    heartBox.style.height = heartH.toFixed(2) + 'px';
    document.documentElement.style.setProperty('--dock-dy', dockDy.toFixed(2) + 'px');
    document.documentElement.style.setProperty('--dock-scale', dockScale.toFixed(4));
    document.documentElement.style.setProperty('--letters-top', lettersTop + 'px');

    notesGrid.style.setProperty('--cols', String(cols));
    notesGrid.style.setProperty('--gap', cols === 1 ? '10px' : cols >= 5 ? '12px' : '14px');
  }

  function buildNotes() {
    notesGrid.textContent = '';
    noteCards = LOVE_REASONS.map((reason, i) => {
      const card = document.createElement('article');
      card.className = 'love-note';
      card.setAttribute('role', 'listitem');
      card.style.setProperty('--i', String(i));
      card.style.setProperty('--tilt', NOTE_TILTS[i % NOTE_TILTS.length] + 'deg');

      const mark = document.createElement('span');
      mark.className = 'note-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = String(i + 1).padStart(2, '0');

      const text = document.createElement('p');
      text.className = 'note-text';
      text.textContent = reason;

      const fold = document.createElement('span');
      fold.className = 'note-fold';
      fold.setAttribute('aria-hidden', 'true');

      card.append(mark, text, fold);
      notesGrid.appendChild(card);
      return card;
    });
  }

  /* start every note at the glowing cavity of the docked box */
  function setNoteOrigin(card) {
    const gridRect = notesGrid.getBoundingClientRect();
    const finalX = gridRect.left + card.offsetLeft + card.offsetWidth / 2;
    const finalY = gridRect.top + card.offsetTop + card.offsetHeight / 2;
    const cavityX = cx;
    const cavityY = dockedTop + heartH * dockScale * SEAM;
    card.style.setProperty('--fx', (cavityX - finalX).toFixed(1) + 'px');
    card.style.setProperty('--fy', (cavityY - finalY).toFixed(1) + 'px');
  }

  function scrollIntoStage(el, smooth) {
    const stageRect = letterStage.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    const topLimit = stageRect.top + 8;
    const bottomLimit = stageRect.bottom - 14;
    let delta = 0;
    if (rect.bottom > bottomLimit) delta = rect.bottom - bottomLimit + 12;
    else if (rect.top < topLimit) delta = rect.top - topLimit - 10;
    if (!delta) return;
    const top = Math.max(0, letterStage.scrollTop + delta);
    if (smooth && !reduced) {
      letterStage.scrollTo({ top, behavior: 'smooth' });
    } else {
      letterStage.scrollTop = top;
    }
  }

  /* draw the finished heart into a transparent snapshot at rest scale (pulse = 1) */
  function takeSnapshot() {
    const snap = document.createElement('canvas');
    snap.width = canvas.width;
    snap.height = canvas.height;
    const sctx = snap.getContext('2d');
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, snap.width, snap.height);

    drawWords(0, 1, true, 1);
    glowFrame = 0;
    compositeWords(sctx, snap, 0, 0);

    snapshot = {
      canvas: snap,
      dpr,
      left: cx - heartW / 2,
      top: cy - heartH / 2,
      w: heartW,
      h: heartH,
    };
  }

  /* crop the snapshot into two face canvases (lid + base); safe after resize */
  function paintBoxFaces() {
    if (!snapshot) return;
    const bw = Math.max(2, Math.round(heartW * dpr));
    const bh = Math.max(2, Math.round(heartH * dpr));
    const faces = [[lidFace, lidCtx], [baseFace, baseCtx]];
    for (const [cv, c2] of faces) {
      if (cv.width !== bw) cv.width = bw;
      if (cv.height !== bh) cv.height = bh;
      c2.setTransform(1, 0, 0, 1, 0, 0);
      c2.clearRect(0, 0, bw, bh);
      c2.imageSmoothingEnabled = true;
      c2.imageSmoothingQuality = 'high';
      c2.drawImage(
        snapshot.canvas,
        snapshot.left * snapshot.dpr,
        snapshot.top * snapshot.dpr,
        snapshot.w * snapshot.dpr,
        snapshot.h * snapshot.dpr,
        0, 0, bw, bh
      );
    }
  }

  function wordHalfHeight(w) {
    const cs = Math.abs(Math.cos(w.rot));
    const sn = Math.abs(Math.sin(w.rot));
    return sn * w.w * 0.5 + cs * w.size * 0.62;
  }

  function buildWords() {
    const left = cx - heartW / 2;
    const top = cy - heartH / 2;

    /* inset a touch so the glow never grows past the silhouette */
    const polygon = HEART_PTS.map(([nx, ny]) => [
      cx + (left + nx * heartW - cx) * 0.99,
      cy + (top + ny * heartH - cy) * 0.99,
    ]);

    const base = clamp(heartW * 0.0215, 9, 15.5);
    const maxWords = Math.round(clamp(heartW * 0.46, 60, 320));

    const sizes = [];
    for (let i = 0; i < 9; i++) sizes.push(base * (0.7 + i * 0.055));
    const fonts = sizes.map((s) => 'italic ' + FONT_WEIGHT + ' ' + s + 'px ' + FONT_STACK);
    const widths = fonts.map((f) => {
      wctx.font = f;
      return wctx.measureText(WORD).width;
    });

    const placed = [];
    const pad = Math.max(0.9, base * 0.09);
    const pickSize = () => Math.round(((Math.random() + Math.random()) / 2) * (sizes.length - 1));

    const fitsStrict = (x, y, hw, hh) =>
      pointInPoly(x - hw, y - hh, polygon) &&
      pointInPoly(x + hw, y - hh, polygon) &&
      pointInPoly(x - hw, y + hh, polygon) &&
      pointInPoly(x + hw, y + hh, polygon) &&
      pointInPoly(x, y, polygon) &&
      pointInPoly(x, y - hh, polygon) &&
      pointInPoly(x, y + hh, polygon);

    const fitsLoose = (x, y, hw, hh) =>
      pointInPoly(x, y, polygon) &&
      pointInPoly(x, y - hh, polygon) &&
      pointInPoly(x - hw, y - hh, polygon) &&
      pointInPoly(x + hw, y - hh, polygon);

    const tryPlace = (x, y, si, loose) => {
      if (placed.length >= maxWords) return;
      const w = widths[si];
      const hw = w / 2 + pad;
      const hh = sizes[si] * 0.62 + pad;
      if (!(loose ? fitsLoose(x, y, hw, hh) : fitsStrict(x, y, hw, hh))) return;
      for (let i = 0; i < placed.length; i++) {
        const q = placed[i];
        if (Math.abs(x - q.x) < hw + q.hw && Math.abs(y - q.y) < hh + q.hh) return;
      }
      placed.push({ x, y, hw, hh, size: sizes[si], w, font: fonts[si] });
    };

    /* pass 1 — jittered grid for even coverage */
    const step = base * 0.74;
    for (let gy = top; gy <= top + heartH; gy += step) {
      for (let gx = left; gx <= left + heartW; gx += step) {
        if (placed.length >= maxWords) break;
        const x = gx + (Math.random() - 0.5) * step * 0.85;
        const y = gy + (Math.random() - 0.5) * step * 0.85;
        tryPlace(x, y, pickSize(), false);
      }
      if (placed.length >= maxWords) break;
    }

    /* pass 2 — random fill */
    for (let i = 0; i < 7000 && placed.length < maxWords; i++) {
      tryPlace(left + Math.random() * heartW, top + Math.random() * heartH, pickSize(), false);
    }

    /* pass 3 — tiny words to soften the edges and the tip */
    for (let i = 0; i < 6000 && placed.length < maxWords; i++) {
      const x = left + Math.random() * heartW;
      const y = top + Math.random() * heartH;
      tryPlace(x, y, Math.floor(Math.random() * 4), true);
    }

    /* pass 4 — a handful of tiny tilted words that close the bottom point */
    const tipStart = top + heartH * 0.82;
    const tipBottom = top + heartH - 2;
    for (let i = 0; i < 3000 && placed.length < maxWords; i++) {
      const x = left + Math.random() * heartW;
      const y = tipStart + Math.random() * (tipBottom - tipStart);
      if (!pointInPoly(x, y, polygon)) continue;
      const si = Math.floor(Math.random() * 3);
      const size = sizes[si];
      const w = widths[si];
      const rot = (Math.random() - 0.5) * 1.15;
      const cs = Math.abs(Math.cos(rot));
      const sn = Math.abs(Math.sin(rot));
      const hw = cs * w * 0.5 + sn * size * 0.62 + pad;
      const hh = sn * w * 0.5 + cs * size * 0.62 + pad;
      let clash = false;
      for (let k = 0; k < placed.length; k++) {
        const q = placed[k];
        if (Math.abs(x - q.x) < hw + q.hw && Math.abs(y - q.y) < hh + q.hh) {
          clash = true;
          break;
        }
      }
      if (clash) continue;
      placed.push({ x, y, hw, hh, size, w, font: fonts[si], rot });
    }

    /* depth of each word = smallest gap between its footprint and the outline.
       Words are then cut into equal-width layers counted inward from the edge. */
    const thickness = base * 1.2;
    const items = placed.map((p) => ({
      x: p.x,
      y: p.y,
      size: p.size,
      w: p.w,
      font: p.font,
      rot: p.rot !== undefined ? p.rot : (Math.random() - 0.5) * 0.1,
      alpha: 0.55 + Math.random() * 0.45,
      cs: 0.5 + Math.random() * 0.9,
      cp: Math.random() * Math.PI * 2,
      c0: Math.random(),
      depth: wordDepth(p, polygon),
    }));

    let maxLayer = 0;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      p.layer = Math.floor(p.depth / thickness);
      if (p.layer > maxLayer) maxLayer = p.layer;
    }

    /* spread the layers over ~2.15 s regardless of how many there are */
    const layerGap = clamp(2.15 / (maxLayer + 1), 0.11, 0.21);
    let end = 0;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      const layerPos = clamp(p.depth / thickness - p.layer, 0, 1);
      /* outer layers go strictly first; inside a layer words cascade outward -> inward */
      p.revealDelay = revealStart + p.layer * layerGap + layerPos * layerGap * 0.6 + Math.random() * layerGap * 0.15;
      p.fadeDur = 0.48 + Math.random() * 0.14;
      if (p.revealDelay + p.fadeDur > end) end = p.revealDelay + p.fadeDur;
    }

    formationEnd = end;
    words = items;
    words.sort((a, b) => a.size - b.size);
  }

  function buildParticles() {
    const count = Math.round(clamp((W * H) / 24000, 24, 72));
    particles = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.35 + Math.random() * Math.random() * 2.5,
        vx: (Math.random() - 0.5) * 5,
        vy: -(2 + Math.random() * 9),
        ph: Math.random() * Math.PI * 2,
        tw: 0.5 + Math.random() * 1.7,
        a: 0.16 + Math.random() * 0.5,
        sprite: Math.random() < 0.7 ? 0 : 1,
      });
    }
  }

  /* ---------------- drawing ---------------- */

  function draw(now) {
    const time = Math.max(0, (now - startTime) / 1000);
    const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
    lastFrame = now;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    /* while the box and letters are on stage, the canvas keeps only its stars */
    if (sceneBoxed) {
      drawParticles(time, dt, staticView);
      return;
    }

    const still = staticView;
    const since = still ? 0 : time - formationEnd;
    const formedAmount = still ? 0 : clamp(since / 0.4, 0, 1);
    const beat = still ? 0 : heartbeat(since);
    /* whole heart pulses softly around its centre once it is complete */
    const pulse = still ? 1 : 1 + (0.028 * beat + 0.005 * Math.sin(Math.max(0, since) * 1.05)) * formedAmount;
    const fillAmount = still ? 1 : clamp((time - revealStart) / Math.max(0.001, formationEnd - revealStart), 0, 1);

    /* halo behind the heart: grows as the words fill the shape */
    const haloScale = (1.95 + 0.07 * beat * formedAmount) * pulse;
    const glowW = heartW * haloScale;
    const glowH = heartH * haloScale;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.08 + 0.3 * fillAmount + 0.1 * beat * formedAmount;
    ctx.drawImage(heartGlowSprite, cx - glowW / 2, cy - glowH / 2, glowW, glowH);

    drawParticles(time, dt, still);
    drawWords(time, pulse, still, formedAmount);
    compositeWords(ctx, canvas, beat, formedAmount);

    if (!still && time >= formationEnd - 0.04) {
      if (!formed) {
        formed = true;
        document.body.classList.add('is-formed');
        if (state === 'filling') state = 'formed';
      }
      /* a manual replay under reduced motion fills once, then rests still */
      if (reduced && time >= formationEnd) {
        renderStatic();
        if (pendingAutoOpen) {
          pendingAutoOpen = false;
          setTimeout(openBox, 90);
        }
        return;
      }
    }
  }

  function drawParticles(time, dt, still) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!still) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -24) {
          p.y = H + 24;
          p.x = Math.random() * W;
        }
        if (p.x < -24) p.x = W + 24;
        if (p.x > W + 24) p.x = -24;
      }
      const twinkle = still ? 0.8 : 0.55 + 0.45 * Math.sin(time * p.tw + p.ph);
      const size = p.r * 8;
      ctx.globalAlpha = p.a * twinkle;
      ctx.drawImage(dotSprites[p.sprite], p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawWords(time, pulse, still, formedAmount) {
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.clearRect(0, 0, wordLayer.width, wordLayer.height);
    wctx.textAlign = 'center';
    wctx.textBaseline = 'middle';

    let currentFont = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      /* words never travel: they bloom in place on their own layer's beat */
      const appear = still ? 1 : clamp((time - w.revealDelay) / w.fadeDur, 0, 1);
      if (appear <= 0) continue;

      const grow = easeOutCubic(appear);
      const scale = (0.8 + 0.2 * grow) * pulse;

      /* shimmer stays off until the whole heart has formed */
      const u = still ? w.c0 : (w.c0 + 0.16 * Math.sin(time * w.cs + w.cp) * formedAmount + 1) % 1;
      const c = colorAt(u);

      if (w.font !== currentFont) {
        wctx.font = w.font;
        currentFont = w.font;
      }

      const x = cx + (w.x - cx) * pulse;
      const y = cy + (w.y - cy) * pulse;
      const cs = Math.cos(w.rot) * scale * dpr;
      const sn = Math.sin(w.rot) * scale * dpr;
      wctx.setTransform(cs, sn, -sn, cs, x * dpr, y * dpr);
      wctx.globalAlpha = w.alpha * grow;
      wctx.fillStyle = 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')';
      wctx.fillText(WORD, 0, 0);
    }

    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.globalAlpha = 1;
  }

  function compositeWords(dest, destCanvas, beat, formedAmount) {
    /* the bloom is soft, so refreshing it every third frame is invisible
       and saves a full blur pass on weaker devices */
    if (glowFrame % 3 === 0) {
      gctx.setTransform(1, 0, 0, 1, 0, 0);
      gctx.clearRect(0, 0, glowLayer.width, glowLayer.height);
      if (supportsFilter) gctx.filter = 'blur(3px)';
      gctx.drawImage(wordLayer, 0, 0, glowLayer.width, glowLayer.height);
      if (supportsFilter) gctx.filter = 'none';
    }
    glowFrame++;

    /* device-pixel blit: the glow is scaled up, the word layer goes 1:1 */
    dest.setTransform(1, 0, 0, 1, 0, 0);
    dest.globalCompositeOperation = 'lighter';
    dest.globalAlpha = clamp(0.62 + 0.16 * beat * formedAmount, 0, 0.95);
    dest.drawImage(glowLayer, 0, 0, destCanvas.width, destCanvas.height);
    dest.globalAlpha = 1;
    dest.globalCompositeOperation = 'source-over';
    dest.drawImage(wordLayer, 0, 0);
  }

  /* ---------------- animation loop ---------------- */

  function tick(now) {
    if (!running) return;
    draw(now);
    if (running) rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (running || !active || staticView) return;
    running = true;
    lastFrame = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  /* start filling the heart from its outer edge, even in reduced-motion mode:
     the fill is only ever triggered by the initial load or by an explicit click.
     With reduced motion requested, the manual run fills once and then settles
     back into the static finished heart (see draw()). */
  function beginFill(when) {
    if (!words.length) return;
    sceneBoxed = false;
    staticView = false;
    active = true;
    formed = false;
    state = 'filling';
    document.body.classList.remove('is-formed');
    glowFrame = 0;
    startTime = when;
    lastFrame = performance.now();
    draw(lastFrame);
    start();
  }

  /* reduced-motion resting state: the finished heart, drawn once, no loop */
  function renderStatic() {
    active = false;
    staticView = true;
    stop();
    formed = true;
    state = 'formed';
    document.body.classList.add('is-formed');
    glowFrame = 0;
    const now = performance.now();
    startTime = now - 60000;
    lastFrame = now;
    draw(now);
  }

  /* ---------------- heart-box: open, letters, replay ---------------- */

  function clearTimers() {
    for (let i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers = [];
  }

  function schedule(fn, ms) {
    timers.push(setTimeout(fn, Math.max(0, ms)));
  }

  function openBox() {
    if (state !== 'formed' || sceneBoxed) return;
    clearTimers();
    stop();
    state = 'opening';
    pendingAutoOpen = false;
    autoFollow = true;

    noteCards.forEach((card) => card.classList.remove('show'));
    finale.classList.remove('show');
    letterStage.scrollTop = 0;

    /* freeze the finished heart at rest scale: it becomes lid + base */
    takeSnapshot();
    paintBoxFaces();

    sceneBoxed = true;
    document.body.classList.remove('is-formed');
    document.body.classList.add('is-boxed');
    letterStage.removeAttribute('inert');
    letterStage.setAttribute('aria-hidden', 'false');
    letterStage.scrollTop = 0;

    /* only the particle backdrop keeps living behind the box */
    const now = performance.now();
    startTime = now;
    lastFrame = now;
    staticView = reduced;
    active = !reduced;
    draw(now);
    if (!reduced) start();

    noteCards.forEach(setNoteOrigin);
    scheduleLetters();
  }

  function scheduleLetters() {
    const t = reduced ? TIMINGS.reduced : TIMINGS.motion;
    const n = noteCards.length;

    noteCards.forEach((card, i) => {
      const at = (t.lead + i * t.stagger) * 1000;
      /* bring the next paper into view a moment before it flies out */
      if (i > 0 && t.scrollLead > 0) {
        schedule(() => {
          if (autoFollow && (state === 'opening' || state === 'letters')) {
            scrollIntoStage(card, true);
          }
        }, at - t.scrollLead * 1000);
      }
      schedule(() => {
        if (state !== 'opening' && state !== 'letters') return;
        if (state === 'opening') state = 'letters';
        if (autoFollow && reduced) scrollIntoStage(card, false);
        setNoteOrigin(card);
        card.classList.add('show');
      }, at);
    });

    const endAt = (t.lead + (n - 1) * t.stagger + t.fly + t.finaleGap) * 1000;
    if (t.scrollLead > 0) {
      schedule(() => {
        if (autoFollow && (state === 'opening' || state === 'letters')) {
          scrollIntoStage(finale, true);
        }
      }, endAt - t.scrollLead * 1000);
    }
    schedule(() => {
      if (state !== 'opening' && state !== 'letters') return;
      if (autoFollow && reduced) scrollIntoStage(finale, false);
      state = 'finale';
      finale.classList.add('show');
    }, endAt);
  }

  function resetExperience() {
    clearTimers();
    stop();
    pendingAutoOpen = false;
    sceneBoxed = false;
    autoFollow = true;
    state = 'filling';
    formed = false;

    document.body.classList.remove('is-boxed', 'is-formed');
    letterStage.setAttribute('aria-hidden', 'true');
    letterStage.setAttribute('inert', '');
    letterStage.scrollTop = 0;
    noteCards.forEach((card) => card.classList.remove('show'));
    finale.classList.remove('show');

    layout();
    lastFrame = performance.now();
  }

  function replayAll() {
    if (state !== 'finale') return;
    resetExperience();
    if (reduced) renderStatic();
    else beginFill(performance.now() + 90);
    canvas.focus({ preventScroll: true });
  }

  /* tap / Enter on a complete heart: normal mode opens at once; under
     reduced motion the fill is replayed once (as before) and then opens */
  function activateHeart() {
    if (state !== 'formed' || sceneBoxed) return;
    if (reduced) {
      pendingAutoOpen = true;
      beginFill(performance.now() + 40);
    } else {
      openBox();
    }
  }

  /* ---------------- interaction ---------------- */

  function overHeart(x, y) {
    const dx = (x - cx) / (heartW * 0.56);
    const dy = (y - cy) / (heartH * 0.56);
    return dx * dx + dy * dy <= 1;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state === 'formed' && !sceneBoxed && overHeart(e.clientX, e.clientY)) activateHeart();
  });

  canvas.addEventListener('pointermove', (e) => {
    canvas.style.cursor =
      state === 'formed' && !sceneBoxed && overHeart(e.clientX, e.clientY) ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerleave', () => {
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      activateHeart();
    }
  });

  replayBtn.addEventListener('click', replayAll);

  /* if the reader scrolls by hand, stop auto-following the new notes */
  const stopAutoFollow = () => {
    if (state === 'opening' || state === 'letters') autoFollow = false;
  };
  letterStage.addEventListener('wheel', stopAutoFollow, { passive: true });
  letterStage.addEventListener('touchstart', stopAutoFollow, { passive: true });
  letterStage.addEventListener('pointerdown', (e) => {
    if (e.target !== replayBtn) stopAutoFollow();
  }, { passive: true });

  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      layout();
      if (sceneBoxed) {
        paintBoxFaces();
        noteCards.forEach((card) => {
          if (!card.classList.contains('show')) setNoteOrigin(card);
        });
        if (!running) {
          const now = performance.now();
          startTime = now;
          lastFrame = now;
          draw(now);
        }
      } else {
        const wasStatic = staticView;
        if (wasStatic) renderStatic();
        else if (running) lastFrame = performance.now();
      }
    }, 140);
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else if (active && !staticView) {
      start();
    }
  });

  const onReduceChange = (e) => {
    reduced = e.matches;
    document.body.classList.toggle('reduced', reduced);
    if (sceneBoxed) {
      staticView = reduced;
      active = !reduced;
      stop();
      if (reduced) {
        const now = performance.now();
        startTime = now;
        lastFrame = now;
        draw(now);
      } else {
        start();
      }
      return;
    }
    pendingAutoOpen = false;
    if (reduced) {
      renderStatic();
    } else {
      beginFill(performance.now() + 120);
    }
  };

  if (typeof reduceMQ.addEventListener === 'function') {
    reduceMQ.addEventListener('change', onReduceChange);
  } else if (typeof reduceMQ.addListener === 'function') {
    reduceMQ.addListener(onReduceChange);
  }

  /* ---------------- boot ---------------- */

  function init() {
    document.body.classList.toggle('reduced', reduced);
    heartBox.style.setProperty('--heart-clip', heartClipPolygon());
    buildNotes();
    layout();
    if (reduced) renderStatic();
    else beginFill(performance.now() + 150);
    requestAnimationFrame(() => document.body.classList.add('ready'));
  }

  init();
})();

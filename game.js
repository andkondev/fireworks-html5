/*
 * Fireworks: HTML5 port of the Andkon Arcade edition of "Fireworks!" by JGOware.
 *
 * This is a direct port of the original ActionScript 3 logic (decompiled from
 * fireworks.swf) onto a 2D canvas. Timings, particle counts, speeds, colours,
 * menus and controls follow the original code. Comments name the original
 * (obfuscated) routines so behaviour can be checked against the decompile.
 *
 * Why a port: the SWF pre-renders ~65,700 sprite frames with BitmapData.draw()
 * in a single frame during start-up. Flash Player does that in a fraction of a
 * second on the CPU. Ruffle renders every draw() on the GPU and reads it back,
 * so the same loop takes minutes and the web player aborts the script, which
 * leaves a black screen (ruffle-rs/ruffle#24112). Here tinted frames are built
 * once with ImageData and rotation is applied at draw time instead.
 */
(() => {
  'use strict';

  const W = 640, H = 480;
  const ARCADE_URL = 'https://andkon.com/arcade/';

  // ---------------------------------------------------------------- canvas
  const view = document.getElementById('game');
  const vctx = view.getContext('2d');
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  // _qt165: the show. _ln450: intro + menus (drawn above the show).
  const gameLayer = makeCanvas(W, H), gctx = gameLayer.getContext('2d');
  const menuLayer = makeCanvas(W, H), mctx = menuLayer.getContext('2d');
  gctx.fillStyle = mctx.fillStyle = '#000';
  gctx.fillRect(0, 0, W, H); mctx.fillRect(0, 0, W, H);
  const layers = {
    game: { visible: true, alpha: 1 },
    menu: { visible: true, alpha: 1 },
  };

  // ------------------------------------------------------------------ rng
  // _is35: Park-Miller minimal standard generator, as in the original.
  const rng = {
    seed: (Date.now() % 2147483646) + 1,
    next() { this.seed = (this.seed * 16807) % 2147483647; return this.seed; },
    float() { return this.next() / 2147483647; },
    range(a, b) { return a + (b - a) * this.float(); },          // _di774
    int(a, b) { a -= 0.4999; b += 0.4999; return Math.round(a + (b - a) * this.float()); }, // _jh733
  };
  const chance = (p = 50) => p > rng.int(0, 100);                // _tq178
  const DEG = Math.PI / 180;
  const cosd = (a, s) => s * Math.cos(a * DEG);                   // _kc394
  const sind = (a, s) => s * Math.sin(a * DEG);                   // _hj339

  // --------------------------------------------------------------- assets
  const IMG_FILES = {
    initializing: 'initializing.png', preloadBg: 'preload-bg.jpg', preloadLogo: 'preload-logo.png',
    fuse: 'fuse.png', sparkA: 'spark-a.png', sparkB: 'spark-b.png',
    streakA: 'streak-a.png', streakB: 'streak-b.png', streakC: 'streak-c.png',
    rocketA: 'rocket-a.png', rocketB: 'rocket-b.png', rocketC: 'rocket-c.png',
    smokeA: 'smoke-a.png', smokeB: 'smoke-b.png',
    flash100: 'flash-100.png', flash150: 'flash-150.png', flash200: 'flash-200.png', flash250: 'flash-250.png',
    sky: 'sky.png', bgVegas: 'bg-vegas.png', bgLiberty: 'bg-liberty.png', bgRushmore: 'bg-rushmore.png',
    bgCapitol: 'bg-capitol.png', menuBg: 'menu-bg.jpg',
    btnAuto: 'btn-auto.png', btnManual: 'btn-manual.png', btnQuick: 'btn-quick.png',
    btnArcade: 'btn-andkon-arcade.png', btnLogo: 'btn-andkon-logo.png',
    btnStart: 'btn-start.png', btnExit: 'btn-exit.png',
    panelAuto: 'panel-auto.png', panelManual: 'panel-manual.png', panelQuick: 'panel-quick.png',
    mascot: 'intro-mascot.png', font: 'font.png',
  };
  const SND_FILES = {
    launch1: 'launch-1.mp3', launch2: 'launch-2.mp3', launch3: 'launch-3.mp3',
    burst1: 'burst-1.mp3', burst2: 'burst-2.mp3', burst3: 'burst-3.mp3',
    bang1: 'bang-1.mp3', bang2: 'bang-2.mp3', bang3: 'bang-3.mp3',
    crackle: 'crackle.mp3', finale: 'finale.mp3',
  };
  // The preloader images load first so the loading screen can be drawn.
  const PRELOAD_KEYS = ['preloadBg', 'fuse', 'preloadLogo', 'initializing', 'sparkA'];
  const img = {};
  const snd = {};
  let loadedCount = 0, totalCount = 0, allLoaded = false;

  function loadImage(key) {
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => { img[key] = im; resolve(); };
      im.onerror = () => { console.error('Fireworks: could not load', IMG_FILES[key]); resolve(); };
      im.src = 'assets/img/' + IMG_FILES[key];
    });
  }

  // Audio. Web Audio when available, <audio> elements as a fallback (for
  // example when the page is opened from file://, where fetch() is blocked).
  const AC = window.AudioContext || window.webkitAudioContext;
  const audio = AC ? new AC() : null;
  function loadSound(key) {
    const url = 'assets/snd/' + SND_FILES[key];
    const useElement = () => { snd[key] = { el: url }; };
    if (!audio || location.protocol === 'file:') { useElement(); return Promise.resolve(); }
    return fetch(url)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((buf) => new Promise((res, rej) => audio.decodeAudioData(buf, res, rej)))
      .then((buffer) => { snd[key] = { buffer }; })
      .catch(() => useElement());
  }
  function play(key) {
    const s = snd[key];
    if (!s) return;
    if (s.buffer && audio) {
      if (audio.state === 'suspended') audio.resume();
      const src = audio.createBufferSource();
      src.buffer = s.buffer;
      src.connect(audio.destination);
      src.start();
      return src;
    }
    const el = new Audio(s.el);
    el.play().catch(() => {});
    return el;
  }
  function stopSound(h) {
    if (!h) return;
    try { if (h.stop) h.stop(); else h.pause(); } catch (e) { /* already ended */ }
  }
  function unlockAudio() {
    if (audio && audio.state === 'suspended') audio.resume();
  }

  function loadAll() {
    const rest = Object.keys(IMG_FILES).filter((k) => !PRELOAD_KEYS.includes(k));
    totalCount = rest.length + Object.keys(SND_FILES).length;
    const tick = () => { loadedCount++; };
    return Promise.all(PRELOAD_KEYS.map(loadImage)).then(() => {
      preloaderReady = true;
      return Promise.all([
        ...rest.map((k) => loadImage(k).then(tick)),
        ...Object.keys(SND_FILES).map((k) => loadSound(k).then(tick)),
      ]);
    }).then(() => { allLoaded = true; });
  }

  // ------------------------------------------------- pre-rendered frames
  // Flash ColorTransform: channel multipliers, clamped to 0..255.
  function transformed(src, opt) {
    const w = opt.w || src.width, h = opt.h || src.height;
    const c = makeCanvas(w, h), x = c.getContext('2d');
    x.translate(w / 2 - 0.5, h / 2 - 0.5);
    if (opt.rot) x.rotate((opt.rot > 180 ? opt.rot - 360 : opt.rot) * DEG);
    if (opt.scale !== undefined && opt.scale !== 1) x.scale(opt.scale, opt.scale);
    x.drawImage(src, -w / 2, -h / 2);
    const r = opt.r === undefined ? 1 : opt.r, g = opt.g === undefined ? 1 : opt.g;
    const b = opt.b === undefined ? 1 : opt.b, a = opt.a === undefined ? 1 : opt.a;
    if (r !== 1 || g !== 1 || b !== 1 || a !== 1) {
      const d = x.getImageData(0, 0, w, h), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        p[i] = Math.min(255, p[i] * r);
        p[i + 1] = Math.min(255, p[i + 1] * g);
        p[i + 2] = Math.min(255, p[i + 2] * b);
        p[i + 3] = p[i + 3] * a;
      }
      x.putImageData(d, 0, 0);
    }
    return c;
  }

  // Colour drift per frame for the six spark colours (_dv575 / _su331).
  const VARIANTS = [
    [0, 0, 0], [0.15, -0.015, -0.015], [-0.025, 0.15, -0.025],
    [-0.015, -0.015, 0.15], [0.15, 0.15, -0.025], [0.2, -0.02, 0.2],
  ];
  // Smoke tint for each spark colour (_uc11 / _ov492).
  const SMOKE_TINT = [[1, 1, 1], [3, 0.5, 0.5], [0.5, 3, 0.5], [0.5, 0.5, 3], [3, 3, 0.5], [3, 0.5, 3]];

  // _ns19: a 60-frame strip that fades out while the colour drifts.
  function buildStrip(src, variant, shrink, rotStep) {
    const w = src.width, h = src.height, frames = 60;
    const strip = makeCanvas(w * frames, h), sx = strip.getContext('2d');
    const [dr, dg, db] = VARIANTS[variant];
    let r = 1, g = 1, b = 1, a = 1, s = 1, rot = 0;
    for (let f = 0; f < frames; f++) {
      sx.drawImage(transformed(src, { r, g, b, a, scale: s, rot }), f * w, 0);
      a -= 1 / frames;
      r = Math.max(0, r + dr); g = Math.max(0, g + dg); b = Math.max(0, b + db);
      if (shrink) s = Math.max(0.4, s - 3 / frames);
      rot = (rot + rotStep) % 360;
    }
    return strip;
  }

  const sparkStrips = [];   // _te220 (12 strips: spark-a x6 colours, spark-b x6)
  const sparkVariant = [];  // _fv651
  const streakStrips = [];  // _gf265 (18 strips; rotated at draw time)
  const rocketImgs = [];    // _vj107 / _kq397 / _jb613 (rotated at draw time)
  const smokeImgs = [];     // [image][tint]
  const preloadSparks = []; // white, red, yellow
  let fontGlyphs = null;    // _tx213

  function prerender() { // _sm386 and friends, without the per-frame draw() calls
    [img.sparkA, img.sparkB].forEach((src) => {
      for (let v = 0; v < 6; v++) {
        sparkVariant[sparkStrips.length] = v;
        sparkStrips.push(buildStrip(src, v, true, 20));
      }
    });
    [img.streakA, img.streakB, img.streakC].forEach((src) => {
      for (let v = 0; v < 6; v++) streakStrips.push(buildStrip(src, v, false, 0));
    });
    rocketImgs.push(img.rocketA, img.rocketB, img.rocketC);
    [img.smokeA, img.smokeB].forEach((src) => {
      smokeImgs.push(SMOKE_TINT.map(([r, g, b]) => transformed(src, { r, g, b })));
    });
    // The timer font was copied without alpha onto an opaque bitmap, so
    // transparent pixels show as black boxes. Reproduce that.
    const f = img.font, fc = makeCanvas(f.width, f.height), fx = fc.getContext('2d');
    fx.drawImage(f, 0, 0);
    const d = fx.getImageData(0, 0, f.width, f.height);
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
    fx.putImageData(d, 0, 0);
    fontGlyphs = fc;
  }
  function preparePreloadSparks() {
    preloadSparks.push(img.sparkA, transformed(img.sparkA, { r: 3, g: 0, b: 0 }), transformed(img.sparkA, { r: 3, g: 3, b: 0 }));
  }

  // ------------------------------------------------------------- particle
  // _tw763: only the behaviours this game uses.
  class Particle {
    constructor(src, x, y, type, delay) {
      this.src = src;           // image, canvas or strip
      this.w = src.width; this.h = src.height;
      this.x = x; this.y = y;
      this.type = type;         // 0 = copyPixels (sprite as is), 1 = draw() with scale/alpha/blend
      this.delay = delay || 0;  // _fw421
      this.dead = false;
      this.alpha = 1;
      this.sx = 1; this.sy = 1;
      this.rotation = 0;
      this.blend = null;
      this.id = 0;
      this.timer = 0;           // _xd250
      this.callback = null;
      this.moving = false;
      this.vx = 0; this.vy = 0; this.ax = 0; this.ay = 0;
      this.minX = -10000; this.maxX = 10000; this.minY = -10000; this.maxY = 10000;
      this.dragI = 0; this.dragT = 0; this.dragF = 1;
      this.anim = null;         // strip animation
      this.frame = 0;
      this.fade = 0;            // alpha speed per ms (mode 1)
      this.hold = null;         // fade in, hold, fade out (mode 2)
      this.grow = null;         // scale tween
      this.rotQ = null;         // pre-rotation (degrees, multiple of 6)
    }
    velocity(vx, vy, ax = 0, ay = 0) { this.vx = vx; this.vy = vy; this.ax = ax; this.ay = ay; this.moving = true; } // _qj131
    launch(angle, speed, gravity) { this.velocity(cosd(angle, speed), sind(angle, speed), 0, gravity); }            // _xo548
    bounds(a, b, c, d) { this.minX = a; this.minY = b; this.maxX = c; this.maxY = d; }                             // _nq446
    drag(interval, factor) { this.dragI = interval; this.dragT = interval; this.dragF = factor; }                     // _ev258
    animate(strip, speed) { this.anim = { strip, speed, pos: 0 }; this.src = strip; this.strip = true; this.frame = 0; } // _ge646 (mode 4)
    update(dt) { // _ad433
      if (this.delay !== 0) {
        this.delay -= dt;
        if (this.delay < 1) this.delay = 0;
        return;
      }
      if (this.moving) {
        if (this.dragT > 0) {
          this.dragT -= dt;
          if (this.dragT < 1) { this.dragT = this.dragI; this.vx *= this.dragF; this.vy *= this.dragF; }
        }
        this.x += this.vx * dt; this.y += this.vy * dt;
        this.vx += this.ax * dt; this.vy += this.ay * dt;
        if (this.x < this.minX || this.x > this.maxX) this.dead = true;
        if (this.y < this.minY || this.y > this.maxY) this.dead = true;
      }
      if (this.grow) { // _ir502 / _yf115
        const gr = this.grow;
        this.sx += gr.speed * dt; this.sy += gr.speed * dt;
        if (this.sx >= gr.max) { this.sx = this.sy = gr.max; this.grow = null; if (gr.kill) this.dead = true; }
        else if (this.sx <= gr.min) { this.sx = this.sy = gr.min; this.grow = null; if (gr.kill) this.dead = true; }
      }
      if (this.hold) { // _oe333 mode 2
        const ho = this.hold;
        if (ho.left > 0) {
          ho.left -= dt;
          if (ho.left < 1) { this.fade = -ho.speed; this.hold = null; }
        } else {
          this.alpha += ho.speed * dt;
          if (this.alpha >= 1) { this.alpha = 1; ho.left = ho.time; }
        }
      } else if (this.fade) { // _oe333 mode 1
        this.alpha += this.fade * dt;
        if (this.alpha >= 1) { this.alpha = 1; this.fade = 0; }
        else if (this.alpha <= 0) { this.alpha = 0; this.fade = 0; this.dead = true; }
      }
      if (this.anim) { // _gc331 mode 4
        const an = this.anim;
        an.pos += an.speed * dt;
        if (an.pos >= 59) { an.pos = 59; this.anim = null; this.dead = true; }
        this.frame = Math.round(an.pos);
      }
      if (this.callback) this.callback(this);
    }
    draw(c) { // _fw599
      if (this.delay !== 0) return;
      const w = this.w; // frame width (strips hold 60 frames side by side)
      if (this.type === 0) {
        const px = Math.trunc(this.x - w / 2), py = Math.trunc(this.y - this.h / 2);
        const fx = this.strip ? this.frame * w : 0;
        if (this.rotQ) {
          c.save();
          c.translate(px + w / 2 - 0.5, py + this.h / 2 - 0.5);
          c.rotate((this.rotQ > 180 ? this.rotQ - 360 : this.rotQ) * DEG);
          c.drawImage(this.src, fx, 0, w, this.h, -w / 2, -this.h / 2, w, this.h);
          c.restore();
        } else {
          c.drawImage(this.src, fx, 0, w, this.h, px, py, w, this.h);
        }
      } else {
        if (this.alpha <= 0) return;
        c.save();
        c.globalAlpha = Math.min(1, this.alpha);
        if (this.blend) c.globalCompositeOperation = this.blend;
        c.translate(this.x, this.y);
        if (this.rotation) c.rotate((this.rotation > 180 ? this.rotation - 360 : this.rotation) * DEG);
        c.scale(this.sx, this.sy);
        c.drawImage(this.src, -this.w / 2, -this.h / 2);
        c.restore();
      }
    }
  }

  // _hw86._cq55: update newest-first, draw as we go (so older particles end up on top).
  function runList(list, dt, c) {
    const n = list.length;
    for (let i = n - 1; i >= 0; i--) {
      const p = list[i];
      p.update(dt);
      if (p.dead) list[i] = null;
      else p.draw(c);
    }
    let j = 0;
    for (let i = 0; i < list.length; i++) if (list[i]) list[j++] = list[i];
    list.length = j;
  }

  // --------------------------------------------------------------- state
  let me = 30;                     // _me712: smoothed frame time (ms)
  const frameTimes = new Array(20).fill(30);
  let frameIdx = 0, lastTick = 0;
  let gc = 0;                      // _gc50: 0 preloader, 1 show, 2 menus, 3 intro
  let cm = 1;                      // _cm305: 1 running, 3 Quick Launch results
  let uo = 1;                      // _uo493: 1 main menu, 2 auto, 3 manual, 4 quick panel
  let autoShow = false;            // _eq806
  let quick = false;               // _vv788
  let quickTime = 0;               // _qr530
  let quickScore = 0;              // _yl396
  let bg = 1;                      // _rw180
  let burstScale = 1;              // _xo696
  let startRequested = false;      // _it633
  let exitRequested = false;       // _cc797
  let starTimer = 0;               // _dx730
  const sparks = [];               // _dv89
  const smoke = [];                // _sk212
  let sfxLaunch = false, sfxBurst = false, sfxBang = false, sfxCrackle = false; // _bj520 _vv754 _en347 _xk561
  let crackleCooldown = 0;         // _gk158
  let finaleHandle = null;         // _mj330
  let intro = null;                // splash particle
  let results = null;              // Quick Launch results panel
  // Auto Show schedule (_io215 / _yl512)
  const auto = { wait: 0, interval: 0, next: 0, stageLen: 0, stageLeft: 0, stage: 1 };

  // ----------------------------------------------------------------- input
  const keyHeld = [], keyReleased = []; // _bv50, _yq169
  let mouseX = 0, mouseY = 0;
  let clicked = false;                   // _lk638: mouse went down this frame
  function clearKey(k) { keyHeld[k] = false; keyReleased[k] = false; } // _ec223
  function clearKeys() { for (let k = 0; k < 256; k++) clearKey(k); }  // _iw241
  clearKeys();

  function toStage(e) {
    const r = view.getBoundingClientRect();
    return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)];
  }
  view.addEventListener('pointermove', (e) => { [mouseX, mouseY] = toStage(e); });
  view.addEventListener('pointerdown', (e) => {
    [mouseX, mouseY] = toStage(e);
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    unlockAudio();
    view.focus();
    clicked = true;
    openLinkUnderPointer(); // window.open must run inside the event for popup blockers
    e.preventDefault();
  });
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    unlockAudio();
    const k = e.keyCode;
    if (k < 256 && !keyHeld[k]) { keyHeld[k] = true; keyReleased[k] = false; }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.keyCode;
    if (k < 256 && keyHeld[k]) { keyHeld[k] = false; keyReleased[k] = true; }
  });

  // --------------------------------------------------------------- buttons
  // _kv474 / _or150: grow to 1.2x on hover, fire on mouse down.
  class Button {
    constructor(image, x, y, onPress, link) {
      this.image = image; this.x = x; this.y = y; this.onPress = onPress; this.link = link;
      this.w = image.width; this.h = image.height; this.scale = 1; this.tween = 0;
    }
    hit(mx, my) {
      const w = this.w * this.scale, h = this.h * this.scale;
      const l = this.x - w / 2, t = this.y - h / 2;
      return mx > l && mx < l + w && my > t && my < t + h;
    }
    update(dt) {
      if (this.tween) {
        this.scale += this.tween * dt;
        if (this.scale >= 1.2) { this.scale = 1.2; this.tween = 0; }
        else if (this.scale <= 1) { this.scale = 1; this.tween = 0; }
      }
      if (this.hit(mouseX, mouseY)) {
        if (!this.tween && this.scale === 1) this.tween = 0.0015;
        if (clicked && this.onPress) this.onPress(this);
      } else if (!this.tween && this.scale !== 1) {
        this.tween = -0.0015;
      }
    }
    draw(c) {
      c.save();
      c.translate(this.x, this.y);
      c.scale(this.scale, this.scale);
      c.drawImage(this.image, -this.w / 2, -this.h / 2);
      c.restore();
    }
  }
  let mainButtons = [], panelButtons = [];
  function runButtons(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) { list[i].update(dt); list[i].draw(mctx); }
  }
  function drawButtons(list) {
    for (let i = list.length - 1; i >= 0; i--) list[i].draw(mctx);
  }
  function buildMenu() { // _qp233
    const choose = (panel) => () => { uo = panel; }; // _we199
    mainButtons = [
      new Button(img.btnAuto, 320, 135, choose(2)),
      new Button(img.btnManual, 320, 205, choose(3)),
      new Button(img.btnQuick, 320, 275, choose(4)),
      new Button(img.btnArcade, 320, 345, null, ARCADE_URL),
    ];
    const logo = img.btnLogo;
    mainButtons.push(new Button(logo, 640 - logo.width * 1.2 / 2, 485 - logo.height * 1.2 / 2, null, ARCADE_URL));
    panelButtons = [
      new Button(img.btnStart, 320 - 75, 395, pressStart),
      new Button(img.btnExit, 320 + 90, 395, () => { quick = false; uo = 1; }),
    ];
  }
  function pressStart() { // _ep780
    quick = false;
    if (uo === 2) { autoShow = true; startRequested = true; }
    else if (uo === 3) { autoShow = false; startRequested = true; }
    else if (uo === 4) { autoShow = false; startRequested = true; quick = true; quickTime = 30000; quickScore = 0; }
    else uo = 1;
  }
  function openLinkUnderPointer() {
    if (gc === 0 && preloaderLogo && preloaderLogo.hit(mouseX, mouseY)) {
      window.open(ARCADE_URL, '_blank', 'noopener');
      return;
    }
    if (gc !== 2 || uo !== 1) return;
    for (const b of mainButtons) {
      if (b.link && b.hit(mouseX, mouseY)) { window.open(b.link, '_blank', 'noopener'); return; }
    }
  }

  // ----------------------------------------------------------------- tweens
  const tweens = [];
  function tween(layer, to, ms, done) { // Tweener, linear
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].layer === layer) tweens.splice(i, 1);
    tweens.push({ layer, from: layer.alpha, to, ms, t: 0, done });
  }
  function runTweens(realDt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t = Math.min(tw.ms, tw.t + realDt);
      tw.layer.alpha = tw.from + (tw.to - tw.from) * (tw.t / tw.ms);
      if (tw.t >= tw.ms) { tweens.splice(i, 1); if (tw.done) tw.done(); }
    }
  }

  // -------------------------------------------------------------- rockets
  // _bq158: launch rockets. type 0 = random type (1-3 rockets), 1-7 = that type.
  function launchRockets(type = 0, count = 0) {
    let n = rng.int(1, 3);
    if (count > 0) n = count;
    const pick = rng.int(1, 3);
    const trail = rocketImgs[pick - 1];
    if (type > 0) n = 1;
    for (let i = 0; i < n; i++) {
      const p = new Particle(trail, -1, -1, 0, 0);
      p.x = 320; p.y = 490;
      p.velocity(rng.range(-0.09, 0.09), -rng.range(0.225, 0.31), 0, 0);
      p.bounds(-20, -100, 660, 490);
      p.callback = rocketFlight;
      p.id = type > 0 ? type : rng.int(1, 7);
      p.drag(30, 0.985);
      p.timer = rng.range(20, 200); // burst height
      let rot = Math.atan2(p.vy, p.vx) / DEG;
      if (rot < 0) rot += 360;
      p.rotQ = Math.min(59, Math.round(rot / 6)) * 6;
      sparks.push(p);
    }
    sfxLaunch = true;
  }

  function rocketFlight(p) { // _og674
    if (p.y >= p.timer) return;
    p.dead = true;
    p.callback = null;
    switch (p.id) {
      case 1: ringBurst(p); sfxBurst = true; break;        // _fr399
      case 2: peonyBurst(p); sfxBurst = true; break;       // _hb66
      case 3: flash(p.x, p.y); sfxBang = true; break;      // _ku44
      case 4: case 5: clusterBurst(p); sfxBurst = true; break; // _uk288
      case 6: cometBurst(p); sfxBurst = true; break;       // _np418
      case 7: palmBurst(p); sfxBurst = true; break;        // _gm722
    }
  }

  function newSpark(p, delay = 0) {
    const s = new Particle(img.sparkA, p.x, p.y, 0, delay);
    sparks.push(s);
    return s;
  }

  // _lp86: ring of evenly spaced sparks.
  function ring(p, lo = 5, hi = 36) {
    const n = Math.trunc(rng.int(lo, hi) * burstScale);
    const step = 360 / n;
    let angle = 0;
    const speed = rng.range(0.05, 0.1);
    rng.range(0.008, 0.05); rng.range(0.8, 1);
    const gravity = rng.range(0, 0.00008);
    chance(10);
    const strip = rng.int(0, 11);
    rng.range(250, 1500); rng.int(0, 11);
    let crackle = chance(5);
    const crackleAt = rng.range(500, 1500);
    let s = null;
    for (let i = 0; i < n; i++) {
      s = newSpark(p);
      s.animate(sparkStrips[strip], rng.range(0.008, 0.05));
      s.launch(angle, speed, gravity);
      angle += step;
      s.bounds(-20, -20, 660, 500);
      s.id = strip;
      if (crackle && chance()) {
        s.callback = crackleFuse;
        s.timer = rng.range(crackleAt, crackleAt + 500);
        crackle = false;
      }
    }
    if (s) smokePuff(s);
  }
  function ringBurst(p) { // _fr399
    ring(p);
    if (chance(30)) { p.x += rng.range(-40, 40); p.y += rng.range(-40, 40); ring(p, 5, 26); }
    if (chance(15)) { p.x += rng.range(-20, 20); p.y += rng.range(-20, 20); ring(p, 5, 10); }
  }
  function clusterBurst(p) { // _uk288
    const n = rng.int(3, 6);
    for (let i = 0; i < n; i++) {
      ring(p, 3, 8);
      p.x += rng.range(-20, 20);
      p.y += rng.range(-20, 20);
    }
  }

  // _qf209: big burst, sometimes only a half or a wedge of the sphere.
  function peony(p, lo = 50, hi = 400) {
    const n = Math.trunc(rng.int(lo, hi) * burstScale);
    rng.range(0.008, 0.05);
    const gravity = rng.range(0, 0.00005);
    const spread = rng.range(2000, 9000);
    const stagger = rng.range(0, 4);
    const shape = rng.int(1, 5);
    const arcs = [null, [0, 359], [20, 160], [200, 340], [160, 290], [260, 340]][shape];
    const strip = rng.int(0, 11);
    let crackle = chance(5);
    const crackleAt = rng.range(500, 1500);
    let s = null;
    for (let i = 0; i < n; i++) {
      s = newSpark(p, i * stagger);
      s.animate(sparkStrips[strip], rng.range(0.008, 0.05));
      const speed = rng.range(0.01, 0.1);
      s.launch(rng.range(arcs[0], arcs[1]), speed, gravity);
      s.bounds(-20, -20, 660, 500);
      s.x += s.vx * (speed * spread);
      s.y += s.vy * (speed * spread);
      s.id = strip;
      if (crackle && chance()) {
        s.callback = crackleFuse;
        s.timer = rng.range(crackleAt, crackleAt + 500);
        crackle = false;
      }
    }
    if (s) smokePuff(s);
  }
  function peonyBurst(p) { // _hb66
    peony(p);
    if (chance(10)) { p.x += rng.range(-80, 80); p.y += rng.range(-80, 80); peony(p, 30, 50); }
    if (chance(5)) { p.x += rng.range(-40, 40); p.y += rng.range(-40, 40); peony(p, 15, 30); }
  }

  // _gm722: fast burst that brakes hard.
  function palmBurst(p) {
    const n = Math.trunc(rng.int(50, 400) * burstScale);
    rng.range(0.008, 0.05);
    const brake = rng.range(0.8, 0.9);
    const spread = rng.range(20, 40);
    const stagger = rng.range(0, 2);
    const strip = rng.int(0, 11);
    let crackle = chance(5);
    const crackleAt = rng.range(500, 1500);
    let s = null;
    for (let i = 0; i < n; i++) {
      s = newSpark(p, i * stagger);
      s.animate(sparkStrips[strip], rng.range(0.025, 0.05));
      const speed = rng.range(0, 0.1) * 8;
      const gravity = rng.range(0, 0.0001);
      s.launch(rng.range(0, 359), speed, gravity);
      s.bounds(-20, -20, 660, 500);
      s.drag(30, brake);
      s.x += s.vx * (speed * spread);
      s.y += s.vy * (speed * spread);
      s.id = strip;
      if (crackle && chance()) {
        s.callback = crackleFuse;
        s.timer = rng.range(crackleAt, crackleAt + 500);
        crackle = false;
      }
    }
    if (s) smokePuff(s);
  }

  // _np418: comet streaks that point along their flight; some change colour.
  function cometBurst(p) {
    const n = Math.trunc(rng.int(50, 400) * burstScale);
    rng.range(0.008, 0.05);
    const gravity = rng.range(0.00001, 0.00006);
    const spread = rng.range(2000, 9000) / 4;
    const strip = rng.int(0, 17);
    const recolour = chance(30);
    let s = null;
    for (let i = 0; i < n; i++) {
      s = new Particle(img.streakA, p.x, p.y, 0, 0);
      sparks.push(s);
      s.animate(streakStrips[strip], rng.range(0.008, 0.08) * 2);
      const speed = rng.range(0.05, 0.15);
      const angle = rng.range(0, 359);
      s.launch(angle, speed, gravity);
      s.bounds(-20, -20, 660, 500);
      s.x += s.vx * (speed * spread);
      s.y += s.vy * (speed * spread);
      s.callback = cometFlight;
      s.timer = 1000;
      cometFlight(s);
      s.id = strip;
      s.timer = recolour ? rng.range(1500, 3000) : 100000;
    }
    if (s) smokePuff(s);
  }
  function cometFlight(s) { // _eb116
    let rot = Math.atan2(s.vy, s.vx) / DEG;
    if (rot < 0) rot += 360;
    s.rotQ = Math.min(59, Math.round(rot / 6)) * 6;
    s.src = streakStrips[s.id];
    s.timer -= me;
    if (s.timer < 1) { s.timer = 100000; s.id = rng.int(0, 17); }
  }

  // _bl48 -> _eh502: a spark that bursts into twinkling glitter.
  function crackleFuse(s) {
    s.timer -= me;
    if (s.timer >= 1) return;
    s.dead = true;
    s.callback = null;
    const n = Math.trunc(rng.int(50, 100) * burstScale);
    rng.range(0.008, 0.05); rng.range(0.8, 0.9);
    rng.int(0, 11);
    for (let i = 0; i < n; i++) {
      const g = newSpark(s);
      const strip = rng.int(0, 11);
      g.animate(sparkStrips[strip], rng.range(0.01, 0.013));
      g.launch(rng.range(0, 359), rng.range(0.01, 0.05), 0.000008);
      g.bounds(-20, -20, 660, 500);
      g.callback = glitter;
      g.id = strip;
    }
    sfxCrackle = true;
  }
  function glitter(g) { // _np510: jitter every frame
    g.x += rng.range(-4, 4);
    g.y += rng.range(-4, 4);
  }

  // _ku44: a single-frame flash ("salute").
  function flash(x, y) {
    const pics = [img.flash100, img.flash150, img.flash200, img.flash250];
    const pic = pics[rng.int(1, 4) - 1];
    gctx.drawImage(pic, Math.trunc(x - pic.width / 2), Math.trunc(y - pic.height / 2));
    rng.range(50, 500);
  }

  // _uc11: half the bursts leave a tinted puff of smoke.
  function smokePuff(s) {
    if (!chance()) return;
    const which = chance() ? 1 : 0;
    const v = sparkVariant[s.id] || 0;
    const p = new Particle(smokeImgs[which][v], s.x, s.y, 1, 0);
    p.fade = -rng.range(0.0006, 0.0015);
    p.sx = p.sy = 0.15;
    p.grow = { speed: 0.0019, min: 0, max: 50, kill: true };
    if (chance(15)) p.blend = 'lighter';
    smoke.push(p);
  }

  // ------------------------------------------------------------- the show
  function resetAuto() { // _io215
    burstScale = 1;
    auto.wait = 3000;
    auto.interval = 3000;
    auto.next = auto.interval;
    auto.stageLen = 10000;
    auto.stageLeft = auto.stageLen;
    auto.stage = 1;
    starTimer = rng.range(100, 3000);
  }

  function autoShowTick() { // _yl512
    if (auto.wait > 0) {
      auto.wait -= me;
      if (auto.wait < 1) auto.wait = 0;
      return;
    }
    auto.next -= me;
    if (auto.next < 1) {
      auto.next = rng.range(auto.interval - 50, auto.interval);
      const st = auto.stage;
      if (st >= 1 && st <= 7) launchRockets();
      else if (st === 8) { launchRockets(); if (chance(30)) launchRockets(3); }
      else if (st === 9) { launchRockets(); if (chance(40)) launchRockets(3); }
      else if (st === 10) { launchRockets(); if (chance(50)) launchRockets(3); }
      else if (st === 11) { // _lh671: the finale
        burstScale = 0.3;
        launchRockets();
        if (chance(50)) launchRockets();
        if (chance(70)) launchRockets(3);
        if (chance(40)) launchRockets(3);
        burstScale = 1;
        if (chance()) launchRockets();
      } else if (st === 13) { goToMenu(); return; }
    }
    auto.stageLeft -= me;
    if (auto.stageLeft < 1) {
      if (auto.stage < 13) {
        auto.stage += 1;
        if (auto.stage < 11) auto.interval -= 300;
        auto.stageLeft = auto.stageLen;
      }
      if (auto.stage === 12) playFinale();
    }
  }

  function playFinale() { // _yg159
    stopSound(finaleHandle);
    finaleHandle = play('finale');
  }

  function controls() { // _ma191
    if (keyReleased[66]) { // B: next backdrop
      clearKey(66);
      bg = bg + 1 > 4 ? 0 : bg + 1;
    }
    if (!autoShow && !quick) {
      if (clicked) launchRockets();
      for (let k = 49; k < 56; k++) {
        if (keyReleased[k]) { clearKey(k); launchRockets(k - 48); }
      }
      if (keyReleased[56]) { clearKey(56); playFinale(); }
      else if (keyReleased[65]) { clearKey(65); playFinale(); }
    } else if (autoShow) {
      autoShowTick();
    } else if (quick) {
      if (clicked) {
        burstScale = rng.range(0.25, 0.5);
        launchRockets(0, 1);
        quickScore += 1;
      }
    }
    if (keyReleased[27]) { clearKey(27); exitRequested = true; }
  }

  function playSounds() { // _qt734
    const pick = (a, b, c) => play([a, b, c][rng.int(1, 3) - 1]);
    if (sfxBurst) { pick('burst1', 'burst2', 'burst3'); sfxBurst = false; }
    if (sfxBang) { pick('bang1', 'bang2', 'bang3'); sfxBang = false; }
    if (sfxLaunch) { pick('launch1', 'launch2', 'launch3'); sfxLaunch = false; }
    if (crackleCooldown === 0) {
      if (sfxCrackle) { play('crackle'); sfxCrackle = false; crackleCooldown = 4500; }
    } else {
      crackleCooldown -= me;
      if (crackleCooldown < 1) { crackleCooldown = 0; sfxCrackle = false; }
    }
  }

  function drawTimer(text, cx, y) { // _tx213.draw, centred
    let x = Math.trunc(cx - text.length * 8 / 2);
    for (const ch of text) {
      let code = ch.charCodeAt(0);
      if (code > 160 || code < 32) code = 63;
      const sx = ((code - 32) % 16) * 16, sy = Math.trunc((code - 32) / 16) * 16;
      gctx.drawImage(fontGlyphs, sx, sy, 9, 16, x, y, 9, 16);
      x += 8;
    }
  }

  function showFrame() { // _wm132
    gctx.drawImage(img.sky, 0, 0);
    starTimer -= me; // a one-pixel twinkle now and then
    if (starTimer < 1) {
      starTimer = rng.range(0, 800);
      gctx.drawImage(img.flash100, 50, 50, 1, 1, Math.trunc(rng.range(0, 639)), Math.trunc(rng.range(0, 300)), 1, 1);
    }
    runList(smoke, me, gctx);
    runList(sparks, me, gctx);
    controls();
    if (bg === 1) gctx.drawImage(img.bgVegas, 0, 208);
    else if (bg === 2) gctx.drawImage(img.bgLiberty, 220, 178);
    else if (bg === 3) gctx.drawImage(img.bgRushmore, 0, 220);
    else if (bg === 4) gctx.drawImage(img.bgCapitol, 0, 480 - 286);
    if (quick) drawTimer(String(Math.trunc(quickTime / 1000)), 620, 10);
    playSounds();
    if (exitRequested) { goToMenu(); return; }
    if (quick) {
      quickTime -= me;
      if (quickTime < 1) { cm = 3; showResults(quickScore); }
    }
  }

  // ------------------------------------------------- Quick Launch results
  // The original showed a MochiAds leaderboard here; that service closed in
  // 2014. This panel shows the score and keeps a best score in the browser.
  function readBest() {
    try { return parseInt(localStorage.getItem('andkon-fireworks-quick-best'), 10) || 0; } catch (e) { return 0; }
  }
  function writeBest(v) {
    try { localStorage.setItem('andkon-fireworks-quick-best', String(v)); } catch (e) { /* storage blocked */ }
  }
  function showResults(score) {
    const best = readBest();
    const isBest = score > best;
    if (isBest) writeBest(score);
    results = { score, best: Math.max(score, best), isBest, shownAt: performance.now() };
  }
  function drawResults(c) {
    const r = results;
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(0, 0, W, H);
    const pw = 360, ph = 230, px = (W - pw) / 2, py = (H - ph) / 2;
    c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 18; c.shadowOffsetX = 6; c.shadowOffsetY = 6;
    c.fillStyle = '#2b2b2b';
    c.fillRect(px, py, pw, ph);
    c.shadowColor = 'transparent';
    c.strokeStyle = '#4a4a4a'; c.lineWidth = 2;
    c.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
    c.drawImage(img.btnQuick, W / 2 - img.btnQuick.width / 2, py + 10);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.font = '16px "Trebuchet MS", Verdana, sans-serif';
    c.fillText("Time's up! You launched", W / 2, py + 98);
    c.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
    c.fillStyle = '#ffd23f';
    c.fillText(String(r.score), W / 2, py + 146);
    c.font = '16px "Trebuchet MS", Verdana, sans-serif';
    c.fillStyle = '#fff';
    c.fillText(r.score === 1 ? 'firework in 30 seconds.' : 'fireworks in 30 seconds.', W / 2, py + 170);
    c.fillStyle = r.isBest ? '#7dff7a' : '#bbb';
    c.fillText(r.isBest ? 'New best on this computer!' : 'Your best: ' + r.best, W / 2, py + 196);
    c.fillStyle = '#9ad0ff';
    c.font = '13px "Trebuchet MS", Verdana, sans-serif';
    c.fillText('Click to continue', W / 2, py + 218);
    c.restore();
  }

  // ------------------------------------------------------- scene changes
  function goToMenu() { // _mg550
    sparks.length = 0; smoke.length = 0;
    buildMenu();
    clearKeys();
    startRequested = false;
    gc = 2; uo = 1;
    results = null;
    layers.game.visible = false;
    layers.menu.visible = true;
    layers.menu.alpha = 0;
    tween(layers.menu, 1, 2000);
  }

  function startShow() { // _qc486
    layers.game.visible = true;
    layers.menu.visible = true;
    layers.game.alpha = 0;
    tween(layers.menu, 0, 2000, () => { layers.menu.visible = false; });
    tween(layers.game, 1, 2000);
    exitRequested = false;
    sparks.length = 0; smoke.length = 0;
    cm = 1; gc = 1;
    startRequested = false;
    resetAuto();
  }

  function menuFrame(dt) { // _wq401
    mctx.drawImage(img.menuBg, 0, 0);
    if (uo === 1) {
      runButtons(mainButtons, dt);
    } else {
      drawButtons(mainButtons);
      const panel = uo === 2 ? img.panelAuto : uo === 3 ? img.panelManual : img.panelQuick;
      mctx.drawImage(panel, Math.trunc(320 - panel.width / 2), Math.trunc(250 - panel.height / 2));
      runButtons(panelButtons, dt);
    }
    if (startRequested) startShow();
  }

  function startIntro() { // _lg617
    intro = new Particle(img.mascot, 320, 240, 1, 0);
    intro.alpha = 0;
    intro.hold = { speed: 0.0008, time: 2800, left: 0 };
    layers.menu.alpha = 1;
    layers.menu.visible = true;
    gc = 3;
  }
  function introFrame(dt) { // _hm741
    mctx.fillStyle = '#000';
    mctx.fillRect(0, 0, W, H);
    intro.update(dt);
    if (!intro.dead) intro.draw(mctx);
    else { intro = null; goToMenu(); }
  }

  // ------------------------------------------------------------ preloader
  // _wx473: a burning fuse while the files load, then "Initializing".
  let preloaderReady = false;
  let preloaderLogo = null;
  let preloadStart = 0;
  let preloadEmit = 0;
  const preloadParticles = [];
  function preloaderFrame(realDt) {
    vctx.fillStyle = '#000';
    vctx.fillRect(0, 0, W, H);
    if (!preloaderReady) return;
    if (!preloaderLogo) {
      preloaderLogo = new Button(img.preloadLogo, 320, 380, null, ARCADE_URL);
      preparePreloadSparks();
      preloadStart = performance.now();
    }
    const dt = realDt * 0.7; // the original stepped its particles 20 ms per 28.6 ms frame
    const progress = totalCount ? loadedCount / totalCount : 0;
    const pct = Math.round(progress * 100);
    const fx = Math.trunc(640 * (pct / 100));
    vctx.drawImage(img.preloadBg, 0, 0);
    if (pct < 97) {
      vctx.drawImage(img.fuse, fx, 0, 640 - fx, 21, fx, 215, 640 - fx, 21);
      preloadEmit += 5 * realDt / (1000 / 35);
      while (preloadEmit >= 1) {
        preloadEmit -= 1;
        const pick = chance() ? 1 : chance() ? 2 : 0;
        const s = new Particle(preloadSparks[pick], fx, 224, 1, 0);
        const a = rng.range(0, 359);
        s.velocity(cosd(a, rng.range(0.1, 0.3)), sind(a, rng.range(0.1, 0.3)), 0, 0.00005);
        s.bounds(-20, -20, 660, 500);
        s.fade = -rng.range(0.002, 0.01);
        preloadParticles.push(s);
      }
      runList(preloadParticles, dt, vctx);
      preloaderLogo.draw(vctx);
    } else {
      vctx.drawImage(img.initializing, Math.trunc(320 - img.initializing.width / 2), Math.trunc(224 - img.initializing.height / 2));
      preloaderLogo.draw(vctx);
    }
    // logo grows on hover; clicking it opens the arcade (handled in pointerdown)
    const lg = preloaderLogo;
    if (lg.tween) {
      lg.scale += lg.tween * dt;
      if (lg.scale >= 1.2) { lg.scale = 1.2; lg.tween = 0; } else if (lg.scale <= 1) { lg.scale = 1; lg.tween = 0; }
    }
    if (lg.hit(mouseX, mouseY)) { if (!lg.tween && lg.scale !== 1.2) lg.tween = 0.0025; }
    else if (!lg.tween && lg.scale !== 1) lg.tween = -0.0025;

    if (allLoaded && performance.now() - preloadStart >= 2000) {
      prerender();          // Init(): well under a second here
      preloadParticles.length = 0;
      startIntro();
    }
  }

  // ---------------------------------------------------------------- loop
  // The show is stepped at the original 35 fps. The sky image is 96%
  // transparent, so every step only darkens the previous picture a little:
  // that is what gives sparks their trails and lets smoke build up. Stepping
  // at the same rate as the SWF keeps trails and smoke the same length and
  // density. Presentation still happens on every display refresh.
  const STEP = 1000 / 35;
  let acc = 0;
  function tick(dt, now) { // _lb449
    frameTimes[frameIdx] = dt;
    frameIdx = (frameIdx + 1) % frameTimes.length;
    me = Math.min(50, frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length);
    if (gc === 1) {
      if (cm === 1) showFrame();
      else if (cm === 3 && results && now - results.shownAt > 1500 &&
               (clicked || keyReleased[13] || keyReleased[27] || keyReleased[32])) goToMenu();
    }
    else if (gc === 2) menuFrame(me);
    else if (gc === 3) introFrame(me);
    clicked = false;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const realDt = lastTick ? Math.min(250, now - lastTick) : STEP;
    lastTick = now;

    if (gc === 0) { preloaderFrame(realDt); clicked = false; return; }
    acc += realDt;
    const steps = Math.floor((acc + 0.5) / STEP);
    if (steps > 0 && steps <= 2) {
      for (let i = 0; i < steps; i++) tick(STEP, now);
      acc = Math.max(0, acc - steps * STEP);
    } else if (steps > 2) { // falling behind: bigger steps, as Flash did (capped at 50 ms)
      const dt = Math.min(50, acc / 2);
      tick(dt, now); tick(dt, now);
      acc = 0;
    }
    runTweens(realDt);

    vctx.globalAlpha = 1;
    vctx.fillStyle = '#000';
    vctx.fillRect(0, 0, W, H);
    if (layers.game.visible && layers.game.alpha > 0) { vctx.globalAlpha = layers.game.alpha; vctx.drawImage(gameLayer, 0, 0); }
    if (layers.menu.visible && layers.menu.alpha > 0) { vctx.globalAlpha = layers.menu.alpha; vctx.drawImage(menuLayer, 0, 0); }
    vctx.globalAlpha = 1;
    if (gc === 1 && cm === 3 && results) drawResults(vctx);
  }

  // Test hook: lets automated checks read state without changing behaviour.
  window.__fireworks = {
    get state() {
      return {
        scene: ['loading', 'show', 'menu', 'intro'][gc], panel: uo, autoShow, quick,
        quickTime, quickScore, backdrop: bg, sparks: sparks.length, smoke: smoke.length,
        autoStage: auto.stage, results: results && { score: results.score, best: results.best },
        gameAlpha: layers.game.alpha, menuAlpha: layers.menu.alpha,
        audio: audio ? audio.state : 'none',
        soundsDecoded: Object.values(snd).filter((s) => s.buffer).length,
      };
    },
  };

  loadAll();
  requestAnimationFrame(frame);
})();

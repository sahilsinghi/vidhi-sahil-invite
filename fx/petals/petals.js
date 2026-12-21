/* Falling blossoms overlay (own art + code). API: Petals.start(opts) / stop() / burst(n) / scrollBy(dy) / clear()
   The blossom is a real 3D frangipani (tools/fx/petals/paint.py renders a small 3D model, tilted ~27 deg toward the viewer,
   at 12 spin angles = one 72 deg loop of its 5-fold symmetry, 3 colourways). In the page each blossom:
   - tumbles: its spin phase picks/cross-fades between the sheet frames, a slow wobble squashes it along the tilt axis
     (tilt changing) and the whole sprite wobbles in-plane, so petals foreshorten and the silhouette keeps changing;
   - turns slowly in-plane (5-10 deg/s), falls on a slight diagonal (5-13 deg off vertical), sizes vary (small = far = slower);
   - 3-4 live at once, enter from the top, ride the page 1:1 when it scrolls, opaque (soft fade only at the very bottom).
   One fixed canvas, pointer-events:none, aria-hidden, sized to the page column (--stageW). */
(function () {
  'use strict';
  var root = document.documentElement;
  var DEF = {
    count: 4,       // maximum live blossoms (steady state is 3-4)
    minCount: 3,    // refill immediately below this
    sheet: null,    // url of blossoms.webp (defaults next to this script)
    z: 25,      // below the sound button (z 30) and any fixed control
    speed: 1,       // global speed multiplier
    scroll: true    // follow window scroll 1:1 (parallax 1.0) like the reference; or call Petals.scrollBy(dy)
  };
  // sprite rows in blossoms.webp: 0 peach/orange two-tone, 1 blush, 2 ivory-peach (no hibiscus)
  var PICK = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2];   // rows: 0 peach-pink two-tone (55%), 1 blush (30%), 2 ivory-pink (15%)
  var CELL = 96, NF = 12;      // blossoms.webp: 3 rows (peach, blush, ivory) x 12 spin frames of 96 px; 12 frames = one 72 deg loop
  var TAU = 6.283185307;
  var cv, ctx, probe, sheet, ready = false, loading = false;
  var P = [], running = false, continuous = false, opts = {}, raf = 0, last = 0, sinceSpawn = 0;
  var W = 0, H = 0, dpr = 1, cost = 0, costN = 0, lastScroll = 0, scrollBound = false, scrollDirty = false;

  function rm() {
    return root.classList.contains('rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  var DIR = (function () { var s = document.currentScript; return s ? s.src.replace(/[^\/]*$/, '') : ''; })();
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function build() {
    if (cv) return;
    cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true'); cv.className = 'petals-canvas';
    var st = cv.style;
    st.position = 'fixed'; st.top = '0'; st.left = '50%'; st.pointerEvents = 'none';
    st.transform = 'translateX(-50%)'; st.zIndex = String(opts.z); st.display = 'none';
    document.body.appendChild(cv);
    ctx = cv.getContext('2d'); ctx.imageSmoothingQuality = 'high';
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:-9999px;top:0;height:1px;width:var(--stageW,min(100vw,56.25vh));pointer-events:none;visibility:hidden';
    document.body.appendChild(probe);
    window.addEventListener('resize', size);
    document.addEventListener('visibilitychange', vis);
  }
  function size() {
    if (!cv) return;
    var w = Math.round(probe.getBoundingClientRect().width) || Math.min(innerWidth, innerHeight * 0.5625);
    var h = innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === W && h === H && cv.width === Math.round(w * dpr)) return;
    var sx = W ? w / W : 1, sy = H ? h / H : 1;
    for (var i = 0; i < P.length; i++) { P[i].x0 *= sx; P[i].y *= sy; P[i].s *= sx; P[i].vy *= sx; P[i].vx *= sx; P[i].amp *= sx; }
    W = w; H = h;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  function load(cb) {
    if (ready) return cb();
    if (loading) return; loading = true;
    var img = new Image();
    img.onload = function () { sheet = img; ready = true; loading = false; cb(); };
    img.onerror = function () { loading = false; };
    img.src = opts.sheet || (DIR + 'assets/blossoms.webp');
  }

  function liveCount() { var n = 0; for (var i = 0; i < P.length; i++) if (!P[i].dead) n++; return n; }

  // choose an x that is far from the other live blossoms so they never bunch up
  function pickX(margin, y) {
    var best = W / 2, bd = -1;
    for (var c = 0; c < 10; c++) {
      var x = rnd(margin, W - margin), d = 1e9;
      for (var i = 0; i < P.length; i++) if (!P[i].dead) {
        var dx = Math.abs(P[i].x0 - x), dy = Math.abs(P[i].y - y) * 0.5;
        d = Math.min(d, Math.hypot(dx, dy));
      }
      if (d > bd || bd < 0) { bd = d; best = x; }
    }
    return best;
  }

  function spawn(p, y, shower) {
    var d = Math.random();                         // 0 = small/far .. 1 = big/near
    var s = W * (0.040 + 0.0225 * d);              // cell size 4-6.25% of width: exactly half the old 8-12.5% (client: flowers were too big)
    p.idx = PICK[(Math.random() * PICK.length) | 0];
    p.s = s;
    p.y = y == null ? -s * 0.95 : y;   // new blossoms are born just above the top edge and drift in
    p.x0 = pickX(s * 1.4, p.y);
    p.vy = W * (0.072 + 0.062 * Math.random()) * (0.84 + 0.16 * d) * (shower ? 2 : 1) * (opts.speed || 1);   // 7-13% W/s, far ones slower
    var lean = (5 + Math.random() * 8) * Math.PI / 180 * (Math.random() < 0.55 ? -1 : 1);   // slight diagonal, 5-13 deg off vertical
    p.vx = p.vy * Math.tan(lean);
    p.amp = W * rnd(0.003, 0.008);                 // tiny sway
    p.fx = rnd(0.10, 0.18);
    p.ph = rnd(0, TAU);
    p.rot = rnd(-0.6, 0.6);                        // start roughly upright (like the reference), then turn slowly
    p.vr = rnd(0.10, 0.17) * (Math.random() < 0.75 ? -1 : 1);   // 6-10 deg/s
    p.wob = rnd(0.10, 0.20); p.wph = rnd(0, TAU); p.wamp = rnd(0.10, 0.22);   // in-plane wobble (rad, Hz)
    p.tph = rnd(0, TAU); p.tf = rnd(0.12, 0.22); p.tamp = rnd(0.06, 0.12);    // tilt-change (squash) wobble
    p.b = rnd(0, NF); p.vb = rnd(1.8, 3.2) * (Math.random() < 0.5 ? -1 : 1);   // spin frames/s: 12 frames = 72 deg -> ~14-26 deg/s
    p.alpha = 1; p.fin = 0;                        // fin > 0: fade-in seconds (seeded blossoms only)
    p.t = 0; p.dead = false;
  }
  function add(y, shower) {
    var q = null, j; for (j = 0; j < P.length; j++) if (P[j].dead) { q = P[j]; break; }
    if (!q) { q = { dead: true }; P.push(q); }   // dead until spawn() finishes, so pickX never sees a half-built entry (x0 undefined -> NaN -> everything landed at W/2)
    spawn(q, y, shower); return q;
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    var dt = Math.min((now - last) / 1000, 0.05); last = now;
    var t0 = performance.now(), i, p;
    if (continuous) {
      var live = liveCount(); sinceSpawn += dt;
      // even spacing: one new blossom roughly every (crossing time / 3.5)
      var gap = (H / (W * 0.10)) / 3.5;
      if (live < opts.minCount || (live < opts.count && sinceSpawn > gap * rnd(0.85, 1.15))) { add(null, false); sinceSpawn = 0; }
    }
    // follow the page scroll: scrollY is read once per frame (never inside the blossom loop), and only if a scroll event came in
    if (scrollDirty) {
      scrollDirty = false;
      var sc = window.pageYOffset || root.scrollTop || 0, sd = sc - lastScroll; lastScroll = sc;
      if (opts.scroll) Petals.scrollBy(sd);
    }
    // Dirty rectangles: only the pixels a blossom covered last frame and covers now are cleared (a fixed square of
    // the sprite's circumradius + margin, device pixels rounded outwards), then every live blossom is drawn again.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var any = false, CW = cv.width, CH = cv.height, edge = H * 0.05;
    for (i = 0; i < P.length; i++) {
      p = P[i];
      if (p.dr) { ctx.clearRect(p.rx, p.ry, p.rw, p.rh); p.dr = false; }   // where it was drawn last frame
      if (p.dead) continue;
      p.t += dt;
      p.y += p.vy * dt;
      p.x0 += p.vx * dt;
      p.rot += p.vr * dt;
      p.b += p.vb * dt;
      if (p.y > H + p.s || p.y < -p.s * 3) { p.dead = true; continue; }
      var x = p.x0 + Math.sin(p.t * TAU * p.fx + p.ph) * p.amp;
      if (x < -p.s || x > W + p.s) { p.dead = true; continue; }
      any = true;
      var a = p.alpha;
      if (p.fin > 0 && p.t < p.fin) { var u = p.t / p.fin; a *= u * u * (3 - 2 * u); }   // seeded blossoms ease in, never pop
      if (p.y > H - edge) a *= Math.max(0, (H - p.y) / edge);      // soft leave at the bottom
      p.X = x; p.A = a;
      var rr = p.s * 0.78 + 3;                                      // circumradius of the sprite square (1.09 s side) + margin, css px
      var rx0 = Math.max(0, Math.floor((x - rr) * dpr)), ry0 = Math.max(0, Math.floor((p.y - rr) * dpr));
      var rx1 = Math.min(CW, Math.ceil((x + rr) * dpr)), ry1 = Math.min(CH, Math.ceil((p.y + rr) * dpr));
      if (rx1 > rx0 && ry1 > ry0) { p.rx = rx0; p.ry = ry0; p.rw = rx1 - rx0; p.rh = ry1 - ry0; p.dr = true; ctx.clearRect(rx0, ry0, p.rw, p.rh); }
    }
    for (i = 0; i < P.length; i++) {
      p = P[i]; if (p.dead) continue;
      var ang = p.rot + Math.sin(p.t * TAU * p.wob + p.wph) * p.wamp;
      var k = 1 - p.tamp * (1 + Math.sin(p.t * TAU * p.tf + p.tph));   // 1 .. 1-2*tamp: tilt axis foreshortening
      var c = Math.cos(ang), sn = Math.sin(ang), d = p.s * 1.09 / CELL, a = p.A;
      // sprite -> rotate(ang) -> squash along the sprite's y (tilt) axis -> translate
      ctx.setTransform(dpr * c * d, dpr * sn * d, -dpr * sn * k * d, dpr * c * k * d, dpr * p.X, dpr * p.y);
      var bf = ((p.b % NF) + NF) % NF, f0 = bf | 0, fr = bf - f0, f1 = (f0 + 1) % NF, sy = p.idx * CELL;
      ctx.globalAlpha = a;
      ctx.drawImage(sheet, f0 * CELL, sy, CELL, CELL, -CELL / 2, -CELL / 2, CELL, CELL);
      if (fr > 0.02) { ctx.globalAlpha = a * fr; ctx.drawImage(sheet, f1 * CELL, sy, CELL, CELL, -CELL / 2, -CELL / 2, CELL, CELL); }
    }
    ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
    cost += performance.now() - t0; costN++;
    if (!any && !continuous) { running = false; cv.style.display = 'none'; ctx.clearRect(0, 0, cv.width, cv.height); return; }
    raf = requestAnimationFrame(frame);
  }

  function kick() {
    if (running) { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } return; }
    running = true; cv.style.display = 'block'; size();
    lastScroll = window.pageYOffset || 0; scrollDirty = false;   // scroll that happened while idle moves nothing
    if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function vis() {
    if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; }
    else if (running && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function onScroll() {
    scrollDirty = true;              // no layout-dependent read here: frame() reads scrollY once
  }

  var Petals = window.Petals = {
    start: function (o) {
      if (rm()) return;
      opts = {}; for (var k in DEF) opts[k] = (o && o[k] != null) ? o[k] : DEF[k];
      build(); size();
      load(function () {
        if (rm() || continuous) return;
        continuous = true; sinceSpawn = 0;
        // never start empty, never pop: 3 blossoms already drifting near the top and the sides, each easing in over ~1 s (and the
        // canvas itself is faded in by the page together with the hero); everything after that is born above the top edge
        var n = 3, i, sd = Math.random() < 0.5 ? 1 : -1;
        for (i = 0; i < n; i++) {
          var q = add(H * (0.03 + 0.09 * i + rnd(0, 0.05)), false), left = (i % 2 === 0) === (sd > 0);
          q.x0 = W * (left ? rnd(0.07, 0.26) : rnd(0.74, 0.93)); q.fin = rnd(0.9, 1.2);
        }
        if (opts.scroll && !scrollBound) { lastScroll = window.pageYOffset || 0; window.addEventListener('scroll', onScroll, { passive: true }); scrollBound = true; }
        kick();
      });
    },
    preload: function () { load(function () {}); },   // fetch the sprite sheet ahead of start()
    stop: function () { continuous = false; },      // no new blossoms; live ones finish falling out
    clear: function () {
      continuous = false; running = false; P.length = 0;
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (cv) { cv.style.display = 'none'; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
    },
    // Page scrolled down by dy px -> blossoms ride the page (parallax 1.0, as measured in the reference)
    scrollBy: function (dy) {
      if (!dy) return;
      for (var i = 0; i < P.length; i++) if (!P[i].dead) P[i].y -= dy;
    },
    burst: function (n) {                           // optional one-off shower (not used by default)
      if (rm()) return;
      if (!cv) { opts = {}; for (var k in DEF) opts[k] = DEF[k]; build(); }
      size();
      load(function () {
        if (rm()) return;
        n = n || 10;
        for (var i = 0; i < n; i++) add(-W * 0.07 - rnd(0, 0.35) * H, true);
        kick();
      });
    },
    _stats: function () { var r = { avgMs: costN ? cost / costN : 0, frames: costN, live: liveCount() }; cost = 0; costN = 0; return r; },
    _state: function () { return P.filter(function (p) { return !p.dead; }).map(function (p) { return { x: p.x0, y: p.y, s: p.s, row: p.idx }; }); }
  };
})();

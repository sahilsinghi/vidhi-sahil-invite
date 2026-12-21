/*
 * Vidhi weds Sahil - sealed-envelope opening + first screen (sample).
 *
 * DEBUG / FREEZE FRAMES
 *   index.html?t=SECONDS   freezes the opening at SECONDS after the tap (0 = untouched envelope,
 *                          0.6 = seal pressed, 1.5 = flap lifting with the seal, 2.4 = flap over, 3.7 = card rising,
 *                          4.7 = hold, 5.6 = push-in, 6.8 = names arriving, 7.7 or more = finished hero).
 *                          Beat times live in the TIMING TABLE (T) above state(); PACE scales them all. Sound is off, idle loops stop, scroll is not locked.
 *   index.html?rm=1        force the reduced-motion (simple crossfade) path.
 *   index.html?ghost=1     overlays the original lettering images at 45% for alignment checks.
 *   In the console: __vidhi.seek(seconds) re-freezes at another moment (works after ?t= was used),
 *                   __vidhi.duration is the length of the opening in seconds.
 *
 * Everything that moves is baked from one pure function state(t) into Web Animations (transform/opacity only,
 * compositor-friendly) that share one start time, so the freeze frames and the real-time run are identical.
 * The pearls are drawn on a canvas from the same clock.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  var DBG = q.has('t') ? parseFloat(q.get('t')) : null;
  var FROZEN = DBG !== null && !isNaN(DBG);
  var RM = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || q.has('rm');
  var T_RM = 1.4;             // reduced motion: a simple crossfade
  var T_END;                  // set below from the timing table x PACE
  var root = document.documentElement;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var c01 = function (v) { return clamp(v, 0, 1); };
  var eo3 = function (x) { x = c01(x); return 1 - Math.pow(1 - x, 3); };
  var eo4 = function (x) { x = c01(x); return 1 - Math.pow(1 - x, 4); };
  var ei2 = function (x) { x = c01(x); return x * x; };
  var eio3 = function (x) { x = c01(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var eioS = function (x) { x = c01(x); return .5 - Math.cos(Math.PI * x) / 2; };
  var backOut = function (x, c1) { x = c01(x); var c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  var smooth = function (a, b, x) { return eioS((x - a) / (b - a)); };
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var f2 = function (n) { return (Math.round(n * 100) / 100); };

  /* ---------------- sound (always guarded) ---------------- */
  var snd = {
    init: function () { try { if (window.Sound && Sound.init) Sound.init(); } catch (e) {} },
    play: function (n) { if (FROZEN) return; try { if (window.Sound && Sound.play) Sound.play(n); } catch (e) {} },
    music: function () { if (FROZEN) return; try { if (window.Sound && Sound.startMusic) Sound.startMusic(); } catch (e) {} }
  };

  /* ---------------- assets ---------------- */
  var ENV = ['env_shadow', 'env_pocket_shadow', 'env_back', 'env_pocket', 'env_flap_out', 'env_flap_in', 'env_flap_shadow', 'seal', 'seal_shadow', 'card', 'pearl_1', 'pearl_2', 'pearl_3', 'pearl_4'];
  var DEF = {
    env_pocket_shadow: { x: 70, y: 400, w: 940, h: 1120 }, env_shadow: { x: 0, y: 330, w: 1080, h: 1300 }, env_back: { x: 70, y: 400, w: 940, h: 1120 }, env_pocket: { x: 70, y: 400, w: 940, h: 1120 },
    env_flap_out: { x: 70, y: 400, w: 940, h: 660 }, env_flap_in: { x: 70, y: 400, w: 940, h: 660 },
    env_flap_shadow: { x: 70, y: 400, w: 940, h: 700 },
    seal: { x: 330, y: 775, w: 420, h: 420 },
    seal_shadow: { x: 330, y: 775, w: 420, h: 420 }, card: { x: 110, y: 300, w: 860, h: 1180 },
    pearl_1: { w: 256, h: 256 }, pearl_2: { w: 256, h: 256 }, pearl_3: { w: 256, h: 256 }, pearl_4: { w: 256, h: 256 }
  };
  var P = {};            // final piece boxes
  var URL = {};          // resolved urls
  var IMG = {};          // loaded Image objects

  function loadImg(src, tries) {
    tries = tries == null ? 2 : tries;                 // a dropped connection gets two quiet retries before it counts as a failure
    return new Promise(function (res, rej) {
      var im = new Image(); im.decoding = 'async';
      im.onload = function () { (im.decode ? im.decode().catch(function () {}) : Promise.resolve()).then(function () { res(im); }); };
      im.onerror = function () {
        if (tries > 0) setTimeout(function () { loadImg(src, tries - 1).then(res, rej); }, 350);
        else rej(new Error('img ' + src));
      };
      im.src = src;
    });
  }
  function normPieces(j) {
    var out = {}; if (!j) return out;
    var src = j.pieces || j.layers || j.items || j;
    var put = function (k, v) {
      if (!v || typeof v !== 'object') return;
      k = String(k).replace(/\.(webp|png)$/i, '').replace(/^.*\//, '');
      var b = { x: v.x != null ? v.x : v.left, y: v.y != null ? v.y : v.top, w: v.w != null ? v.w : v.width, h: v.h != null ? v.h : v.height };
      out[k] = b;
    };
    if (Array.isArray(src)) src.forEach(function (p) { put(p.name || p.id || p.file || p.key, p); });
    else Object.keys(src).forEach(function (k) { put(k, src[k]); });
    return out;
  }
  // What the opening needs. SHELL = the closed envelope (shown as soon as these four are in). NEEDED = the rest of what the opening draws.
  // Everything else (shadows, pearls) is decoration: if one fails the opening simply goes on without it.
  var SHELL = ['env_back', 'env_pocket', 'env_flap_out', 'seal'];
  var NEEDED = ['card', 'env_flap_in'];
  var missing = {}, waiters = {}, decor = [];
  function loadAll() {
    ENV.forEach(function (k) { URL[k] = 'assets/env/' + k + '.webp'; });
    var pieces = fetch('assets/env/pieces.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) {
      var n = normPieces(j);
      ENV.forEach(function (k) { var d = DEF[k], g = n[k] || {}; P[k] = { x: g.x != null ? g.x : d.x, y: g.y != null ? g.y : d.y, w: g.w || d.w, h: g.h || d.h }; });
      P.card.y = 430;
    });
    var get = function (k) { return loadImg(URL[k]).then(function (im) { IMG[k] = im; (waiters[k] || []).forEach(function (f) { f(); }); waiters[k] = []; }); };
    var shell = Promise.all(SHELL.map(get));
    // the envelope goes first; everything else starts only once it is in, so on a slow link the first thing the visitor sees arrives sooner
    var rest = shell.catch(function () {});
    var needed = rest.then(function () { return Promise.all(NEEDED.map(get)); });
    ENV.forEach(function (k) {
      if (SHELL.indexOf(k) >= 0 || NEEDED.indexOf(k) >= 0) return;
      decor.push(rest.then(function () { return get(k); }).catch(function () { missing[k] = true; }));   // decoration: never fatal
    });
    var heroStatics = rest.then(function () {
      // the hero pictures sit in the HTML with data-src so they do not compete with the envelope; they get their src once the shell is in
      return Promise.all(Array.prototype.map.call(document.querySelectorAll('img[data-src]'), function (el) {
        return loadImg(el.getAttribute('data-src')).then(function () { el.src = el.getAttribute('data-src'); }, function () { el.style.visibility = 'hidden'; });
      }));
    });
    return { pieces: pieces, shell: shell, needed: needed, hero: heroStatics, decor: Promise.all(decor) };
  }


  /* live text: sized and placed so its ink matches the original lettering boxes (design px).
   * Step 1 estimates from a canvas; step 2 measures the REAL rendered box in the DOM and corrects size and letter-spacing until
   * it is within 1% of the intended width, so web views that enlarge text (text zoom, larger text sizes) cannot throw the layout.
   * Each line is anchored by its centre, so any leftover error stays symmetrical. Step 3 guarantees a gap beside "weds". */
  var NOFIT = q.has('nofit');                       // debug only: skip the DOM correction (to reproduce the old behaviour)
  function fitText() {
    var cv = document.createElement('canvas').getContext('2d');
    var els = Array.prototype.slice.call(document.querySelectorAll('.t'));
    var px = sA || s;                                // stage px per design px for the art
    var setV = function (e) {
      var k = e._fz; e.style.setProperty('--fz', k.toFixed(3)); e.style.setProperty('--ls', e._ls.toFixed(3));
      e.style.setProperty('--y', (e._base - ((k - (e._fA + e._fD) * k) / 2 + e._fA * k)).toFixed(2));
    };
    els.forEach(function (e) {
      var cs = getComputedStyle(e), fam = cs.fontFamily, wt = cs.fontWeight, st = cs.fontStyle;
      cv.font = st + ' ' + wt + ' 100px ' + fam;
      var txt = e.textContent, m = cv.measureText(txt), n = txt.length;
      var inkW = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
      var cap = parseFloat(e.dataset.cap), tw = parseFloat(e.dataset.w), fz, ls = 0;
      if (cap) { var hm = cv.measureText('H'); fz = cap / (hm.actualBoundingBoxAscent / 100); ls = (tw - inkW * fz / 100) / (n - 1); }
      else fz = 100 * tw / inkW;
      e._fz = fz; e._ls = ls; e._tw = tw; e._cx = parseFloat(e.dataset.x) + tw / 2; e._base = parseFloat(e.dataset.base);
      e._fA = (m.fontBoundingBoxAscent || 90) / 100; e._fD = (m.fontBoundingBoxDescent || 30) / 100; e._n = n;
      e.style.setProperty('text-size-adjust', '100%'); e.style.setProperty('-webkit-text-size-adjust', '100%');
      setV(e);
    });
    var box = function (e) { return e.getBoundingClientRect().width / px; };   // rendered box in design units (includes the trailing letter-spacing)
    var ink = function (e) { return box(e) - e._ls; };
    var place = function (e) { e.style.setProperty('--x', (e._cx - ink(e) / 2).toFixed(2)); };
    if (!NOFIT) {
      els.forEach(function (e) {
        for (var i = 0; i < 6; i++) {
          var w = ink(e); if (!(w > 0)) break;
          var ratio = e._tw / w; if (Math.abs(ratio - 1) < .01) break;
          e._fz *= ratio; e._ls *= ratio; setV(e);
        }
      });
    }
    els.forEach(place);
    // the three names keep at least 2% of the stage width clear on each side of "weds"; if not, they shrink together
    var V = $('tVidhi'), Wd = $('tWeds'), S = $('tSahil'), minGap = .02 * W / px, names = [V, Wd, S];
    var gaps = function () {
      var rv = V.getBoundingClientRect(), rw = Wd.getBoundingClientRect(), rs = S.getBoundingClientRect();
      return Math.min((rw.left - (rv.right - V._ls * px)) / px, (rs.left - rw.right) / px);
    };
    for (var g = 0; g < 10 && !NOFIT && gaps() < minGap; g++) {
      names.forEach(function (e) { e._fz *= .97; e._ls *= .97; e._tw *= .97; setV(e); place(e); });
    }
    fitInfo = { gap: gaps() * px, minGap: minGap * px };
  }
  var fitInfo = null;

  /* ---------------- geometry ---------------- */
  var sA = .4, oxA = 0, oyA = 0, kA = 1;
  var W = 390, H = 844, s = .4, ox = 0, oy = 0, fsc = .4, ku = 1, sE = .4, oxE = 0, oyE = 0;
  var G = {};     // derived geometry in stage px
  var hero = $('hero');
  var X = function (x) { return ox + x * s; };
  var Y = function (y) { return oy + y * s; };
  var XE = function (x) { return oxE + x * sE; };
  var YE = function (y) { return oyE + y * sE; };

  function layout() {
    W = hero.clientWidth || 390; H = hero.clientHeight || 844;
    s = Math.max(W / 1080, H / 1921); ox = (W - 1080 * s) / 2; oy = (H - 1921 * s) / 2;
    fsc = Math.min(s, W / 1080 * 1.2); ku = s / .439;
    // the envelope scene has its own scale so the body is ~88% of the stage width on any phone
    sE = Math.min(s, .88 * W / 940); oxE = W / 2 - 540 * sE; oyE = H * .47 - 960 * sE;
    var cs = $('camera').style; cs.setProperty('--s', sE + 'px'); cs.setProperty('--ox', oxE + 'px'); cs.setProperty('--oy', oyE + 'px');
    var st = hero.style;
    st.setProperty('--s', s + 'px'); st.setProperty('--ox', ox + 'px'); st.setProperty('--oy', oy + 'px'); st.setProperty('--H', H + 'px');
    // hero art (monogram, names, rule, venue) is scaled about (540,650) so the names keep ~12% side margins on tall phones
    kA = Math.min(1.03, .75 * (W / s) / 787); sA = s * kA; oxA = X(540) - 540 * sA; oyA = Y(650) - 650 * sA;
    var as = $('art').style; as.setProperty('--s', sA + 'px'); as.setProperty('--ox', oxA + 'px'); as.setProperty('--oy', oyA + 'px');
    $('bou').style.width = 660 * fsc + 'px'; $('palm').style.width = 290 * fsc + 'px';

    // envelope geometry
    var card = P.card, body = P.env_back, fl = P.env_flap_out, se = P.seal;
    G.hingeY = YE(fl.y); G.flapH = fl.h * sE;
    var margin = .04 * H, kuE = sE / .439;
    G.drift = Math.max(90 * kuE, margin - (G.hingeY - G.flapH));
    G.rise = Math.max(120, card.y - 130);           // design px the card climbs
    G.mw = .50 * card.w * sE; G.mh = G.mw * 325 / 390;
    G.mcx = XE(card.x + card.w / 2); G.mcy = YE(card.y + .28 * card.h);
    G.F = { x: XE(card.x + card.w / 2), y: YE(card.y + card.h / 2) - G.rise * sE + G.drift };
    G.K = clamp(Math.max(W / (card.w * sE), H / (card.h * sE)) * 1.04, 1.35, 2.5);
    G.HC = { x: oxA + 530 * sA, y: oyA + 452.5 * sA };
    G.sealC = { x: XE(se.x + se.w / 2), y: YE(se.y + se.h / 2) };

    // static placement of envelope layers
    var place = function (el, p) { el.style.setProperty('--x', p.x); el.style.setProperty('--y', p.y); el.style.setProperty('--w', p.w); el.style.setProperty('--h', p.h); };
    place($('back'), P.env_back); place($('sealShadowBox') || $('envShadow'), P.env_shadow); place($('pocket'), P.env_pocket); place($('pocketShadow'), P.env_pocket_shadow); place($('cardG'), P.card);
    place($('flapShadow'), P.env_flap_shadow); place($('flap'), P.env_flap_out); place($('sweep'), P.env_back); place($('gapShade'), P.env_pocket);
    var pk = P.env_pocket, sg = $('sealG').style;       // seal box: percent of the flap box
    sg.left = (se.x - fl.x) / fl.w * 100 + '%'; sg.top = (se.y - fl.y) / fl.h * 100 + '%'; sg.width = se.w / fl.w * 100 + '%'; sg.height = se.h / fl.h * 100 + '%';
    // the dark inside of the envelope, seen under the flap as it lifts: the pocket's V-shaped mouth (LIP), from the top of the body down to the lip
    var gp = ['0% 0%']; LIP.forEach(function (q) { gp.push(((q[0] - pk.x) / pk.w * 100).toFixed(2) + '% ' + ((q[1] - pk.y) / pk.h * 100).toFixed(2) + '%'); }); gp.push('100% 0%');
    $('gapShade').style.clipPath = $('gapShade').style.webkitClipPath = 'polygon(' + gp.join(',') + ')';
    // (the seal box and its shadow are placed in percent of the flap box, see placeSeal)
    var sh = P.seal_shadow, ss = $('sealShadow').style;
    ss.left = (sh.x - se.x) / se.w * 100 + '%'; ss.top = (sh.y - se.y) / se.h * 100 + '%'; ss.width = sh.w / se.w * 100 + '%'; ss.height = sh.h / se.h * 100 + '%';
    // embedded monogram on the card
    var cm = $('cardMono'); cm.style.width = 50 + '%'; cm.style.left = '25%';
    cm.style.top = ((.28 * card.h - (.50 * card.w * 325 / 390) / 2) / card.h * 100) + '%';
    place($('envShadow'), P.env_shadow);
    var bb = P.env_back, b = bb; $('cardClip').style.clipPath = 'inset(-300% 0 ' + (H - YE(bb.y + bb.h)) + 'px 0)';
    // prompt / fallback
    $('prompt').style.top = YE(b.y + b.h + 130) + 'px';
    $('fallback').style.top = YE(b.y + b.h + 130) + 84 + 'px';
    // canvases
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    ['fxF'].forEach(function (id) { var c = $(id); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
    G.dpr = dpr;
    [['shadeOut', URL.env_flap_out], ['shadeIn', URL.env_flap_in]].forEach(function (p) { var e = $(p[0]).style; e.webkitMaskImage = e.maskImage = 'url(' + p[1] + ')'; });
    // masks for light sweeps
    var mk = 'url(' + URL.env_back + ')'; $('sweep').style.webkitMaskImage = mk; $('sweep').style.maskImage = mk;
    var mk2 = 'url(' + URL.seal + ')'; $('sealSheenWrap').style.webkitMaskImage = mk2; $('sealSheenWrap').style.maskImage = mk2;
    // on a phone whose screen is (about) no wider than the column, the blurred surround is hidden behind the page: do not render it.
    // iPhone Safari: the visible height (svh) is below the large viewport, so the column can be ~8-22 px narrower than the screen;
    // that still counts as full (a flat sky strip instead of the blur). Any viewport under 600 css px is a phone.
    setStageFull();
    // lamps and glints (design coordinates)
    drawLampsOnce();
    fitText();
  }

  function setStageFull() { root.classList.toggle('stage-full', (hero.clientWidth || W) >= innerWidth - 24 || innerWidth < 600); }

  var lampsDone = false;
  function drawLampsOnce() {
    if (lampsDone) return; lampsDone = true;
    var L = [[507, 1412], [577, 1414], [502, 1441], [585, 1441], [487, 1480], [595, 1480], [477, 1530], [607, 1530], [460, 1578], [625, 1578], [442, 1620], [642, 1620]];
    var lw = $('lamps');
    L.forEach(function (p, i) { var d = document.createElement('i'); d.className = 'lamp'; d.style.setProperty('--x', p[0]); d.style.setProperty('--y', p[1]); d.style.setProperty('--d', (-(i * 0.73) % 5) + 's'); lw.appendChild(d); });
    var Gl = [[830, 1415], [905, 1430], [960, 1450], [1010, 1478], [870, 1472], [945, 1492], [1000, 1520], [1040, 1498]];
    var gw = $('glints');
    Gl.forEach(function (p, i) { var d = document.createElement('i'); d.className = 'glint'; d.style.setProperty('--x', p[0]); d.style.setProperty('--y', p[1]); d.style.setProperty('--d', (-(i * 0.9) % 4.6) + 's'); gw.appendChild(d); });
  }

  /* ---------------- the timeline: one pure function ---------------- */
  /* ---- TIMING TABLE: every beat of the opening, in seconds after the tap, at PACE = 1.
   * Tune the pace of the whole sequence with PACE alone (1.15 = 15% slower); change a beat by editing its row. ---- */
  var PACE = 1;
  var T = {
    press:   [0.00, 0.35],   // seal presses in and releases (it stays whole: no crack, no split)
    flap:    [0.90, 2.10],   // the flap lifts with the seal stuck to its tip and folds up and over the top: soft start, gentle settle, a hair of overshoot
    card:    [3.00, 4.40],   // card rises with a long soft ease-out
    pearls:  [3.80, 7.55],   // a soft spill of pearls over the pocket's lip as the card settles: launch 3.80 to 4.15 from inside the envelope, fall in front of it to the floor (bottom of the screen), bounce, settle, then fade out together over ~1.6 s (see PFADE)
    hold:    [4.40, 5.00],   // card and monogram rest, readable
    push:    [5.00, 6.50],   // push-in to the hero
    plate:   [5.60, 6.90],   // resort scene fades in (long ease-in-out; the card fades out over a generous overlap, see cardG)
    hero:    6.15,           // the hero group (names, rule, venue, scroll cue) AND the falling blossoms begin here, together
    vidhi:   [6.15, 7.25], sahil: [6.19, 7.29], weds: [6.23, 7.33],   // one group: a 40 ms stagger only, so it reads as a single moment
    rule:    [6.25, 7.35],
    venue:   [6.27, 7.37],
    cue:     [6.30, 7.40],
    end:     7.70            // finished (SCROLL cue fades in after this)
  };
  T_END = T.end * PACE;
  var TL = { push0: T.push[0] };
  // cues: [time, names...] (nominal seconds; multiplied by PACE when scheduled)
  var CUES = [[.25, 'seal'], [T.flap[0], 'paper'], [3.3, 'music'], [4.0, 'pearls'], [5.0, 'bloom', 'whoosh'], [6.3, 'shimmer']];

  var seg = function (r, t) { return c01((t - r[0]) / (r[1] - r[0])); };   // 0..1 progress inside a beat
  var soft = function (x) { return eioS(x); };                                // zero speed at both ends

  function flapAngle(t) {
    var u = seg(T.flap, t);
    var base = 180 * soft(c01(u / .88));                                       // reaches 180 at 88% with zero speed
    var v = c01((u - .88) / .12);
    return base + 3 * Math.pow(Math.sin(Math.PI * v), 2);                     // 3 degree overshoot, settles with zero speed
  }
  function envDrift(t) { return G.drift * soft(seg(T.flap, t)); }
  function cardEase(t) { var x = soft(seg(T.card, t)); return 1 - (1 - x) * (1 - x); }   // soft start, long ease-out
  function cardRise(t) { return G.rise * sE * cardEase(t); }

  function camera(t) {
    var e = eio3(seg(T.push, t)), k = 1 + (G.K - 1) * e;
    var c0x = G.F.x + (W / 2 - G.F.x) * e, c0y = G.F.y + (H / 2 - G.F.y) * e;
    return { k: k, tx: c0x - k * G.F.x, ty: c0y - k * G.F.y, c0x: c0x, c0y: c0y };
  }

  function state(tReal, rm) {
    var o = {};
    var set = function (id, v) { o[id] = v; };
    if (rm) {
      var t0 = tReal, a = eioS(t0 / 1.0), b = 1 - eioS(t0 / .7);
      set('camera', { opacity: b });
      set('flapWrap', { opacity: f2(1 - eioS((t0 - .05) / .5)) });   // the flap with its seal simply crossfades away: no rotation
      set('prompt', { opacity: b });
      ['plateG', 'tVidhi', 'tWeds', 'tSahil', 'venue', 'rule'].forEach(function (id) { set(id, { opacity: a }); });
      set('mono', { opacity: a, transform: 'translate(0px,0px) scale(1)' });
      return o;
    }
    var t = tReal / PACE;                                  // nominal time: everything below reads the table
    // seal: press in and release; then it rides up on the flap (it is a child of the flap's outer face) and rises off the paper
    var pr = soft(seg([0, .2], t)) - soft(seg([.2, .35], t));
    var lift = soft(seg([T.flap[0], T.flap[0] + .4], t));            // 0..1 while the flap peels away from the pocket
    set('seal', { transform: 'scale(' + f2(1 - .05 * pr + .05 * lift) + ')' });
    // the seal rises off the paper: its own ring shadow stays matched to it (its hole must keep covering the seal), and a soft, longer shadow
    // grows beneath it, down and to the right
    set('sealShadow', { transform: 'scale(' + f2(1 - .09 * pr + .035 * lift) + ')', opacity: f2(1 - .25 * lift) });
    set('sealLift', { transform: 'translate(' + f2(9 * sE * lift) + 'px,' + f2(22 * sE * lift) + 'px) scale(' + f2(.86 + .22 * lift) + ')', opacity: f2(.8 * lift) });
    // flap
    var th = flapAngle(t), rad = th * Math.PI / 180;
    var sn = Math.abs(Math.sin(rad));
    var envFade = 1 - smooth(T.push[0], T.push[0] + .5, t);        // the whole envelope dissolves together at the start of the push-in, leaving the card
    var sink = 0;                                                  // the envelope stays one rigid object during the push-in (it used to slide down a full screen, which left the flap and liner alone under the card); the camera zoom carries it off
    var sinkT = 'translate(0px,' + f2(sink) + 'px)';
    // 2D fold: scaleY(cos) about the hinge; the outer face shows up to 90 deg, the (pre-flipped) inner face after, swapped by opacity exactly at 90
    var cs = Math.abs(Math.cos(rad));
    // (past 90 the folded flap is the inner face, upright, hanging ABOVE the hinge: translate it up by its own scaled height, so the end state is a pure translation, no mirror resampling)
    set('flap', { transform: th < 90 ? 'scaleY(' + f2(cs * 10000) / 10000 + ')' : 'translateY(' + f2(-cs * 10000) / 100 + '%) scaleY(' + f2(cs * 10000) / 10000 + ')' });
    set('flapOut', { opacity: th < 90 ? 1 : 0 });
    set('flapIn', { opacity: th < 90 ? 0 : 1 });
    set('shadeOut', { opacity: th < 90 ? f2(.5 * sn) : 0 });
    set('shadeIn', { opacity: th > 90 ? f2(.45 * sn) : 0 });
    set('flapWrap', { transform: sinkT, opacity: f2(envFade), zIndex: th > 90 ? 1 : 6 });
    // the dark inside of the envelope, seen under the flap's edge while it lifts; the card then covers it
    var gl = soft(seg([T.flap[0], T.flap[0] + .35], t)) * (1 - soft(seg([T.flap[0] + .45, T.flap[0] + .9], t)));
    set('gapShade', { opacity: f2(.8 * gl) });
    set('flapShadow', { transform: 'translate(0px,' + f2(sink) + 'px) scaleY(' + f2(1 - clamp(th / 100, 0, .65)) + ')', opacity: f2(clamp(1 - th / 75, 0, 1) * envFade) });
    set('back', { transform: sinkT, opacity: f2(envFade) });
    set('pocket', { opacity: f2(envFade) });
    set('pocketShadow', { opacity: f2(envFade) });
    set('sweep', { opacity: f2(envFade * (t < .25 ? 1 : 0)) });
    set('envShadow', { transform: 'translate(0px,' + f2(sink) + 'px)', opacity: f2(envFade * (1 - soft(seg([T.flap[0], T.flap[1]], t)) * .35)) });
    set('envG', { transform: 'translate(0px,' + f2(envDrift(t)) + 'px)' });
    // letter
    var tilt = 2.8 * (1 - cardEase(t));
    set('cardG', { transform: 'translate(0px,' + f2(-cardRise(t)) + 'px) rotate(' + f2(tilt) + 'deg)', opacity: f2(smooth(T.flap[0] + .5, T.flap[0] + .9, t) * (1 - smooth(T.push[0] + .65, T.push[0] + 1.9, t))) });
    set('cardMono', { opacity: t < TL.push0 ? 1 : 0 });
    // camera
    var cm = camera(t);
    set('camera', { transform: 'translate(' + f2(cm.tx) + 'px,' + f2(cm.ty) + 'px) scale(' + f2(cm.k * 1000) / 1000 + ')' });
    set('prompt', { opacity: f2(1 - soft(seg([0, .3], t))) });
    // hero monogram: follows the card, then lands on its hero place
    if (t < TL.push0) set('mono', { opacity: 0, transform: 'translate(0px,0px) scale(1)' });
    else {
      var M = { x: G.mcx, y: G.mcy - G.rise * sE + G.drift };
      var mx = cm.c0x + cm.k * (M.x - G.F.x), my = cm.c0y + cm.k * (M.y - G.F.y);
      var sc0 = cm.k * G.mw / (390 * sA);
      var w = eio3((t - TL.push0) / (T.push[1] - T.push[0] - .1));
      var cx = lerp(mx, G.HC.x, w), cy = lerp(my, G.HC.y, w), sc = lerp(sc0, 1, w);
      set('mono', { opacity: 1, transform: 'translate(' + f2(cx - G.HC.x) + 'px,' + f2(cy - G.HC.y) + 'px) scale(' + (Math.round(sc * 10000) / 10000) + ')' });
    }
    // hero reveal
    var pl = soft(seg(T.plate, t));
    set('plateG', { opacity: f2(pl), transform: 'translate(0px,' + f2((1 - pl) * 22 * ku) + 'px)' });
    var rise = function (id, r) { var p = soft(seg(r, t)) * .35 + eo3(seg(r, t)) * .65; set(id, { opacity: f2(p), transform: 'translate(0px,' + f2((1 - p) * 16 * ku) + 'px)' }); };
    rise('tVidhi', T.vidhi); rise('tSahil', T.sahil); rise('tWeds', T.weds); rise('venue', T.venue);
    set('rule', { opacity: f2(eo3(seg(T.rule, t))) });
    set('cue', { opacity: f2(eo3(seg(T.cue, t))) });
    var fs = 1 + .04 * soft(seg([4.4, 6.0], t)) * (1 - soft(seg([6.0, 7.6], t)));
    set('flBou', { transform: 'scale(' + f2(fs * 1000) / 1000 + ')' }); set('flPalm', { transform: 'scale(' + f2(fs * 1000) / 1000 + ')' });
    return o;
  }

  /* ---------------- bake state() into WAAPI animations ---------------- */
  var anims = [], master = null, dur = T_END;
  var HERO_IDS = {};
  function el(id) { return $(id); }

  function bake(rm) {
    cancelAnims();
    dur = rm ? T_RM : T_END;
    var N = Math.ceil(dur * 60), per = {};
    for (var i = 0; i <= N; i++) {
      var t = Math.min(dur, i / 60), st = state(t, rm);
      for (var id in st) { (per[id] = per[id] || []).push(Object.assign({ offset: i / N }, st[id])); }
    }
    var start = document.timeline.currentTime;
    Object.keys(per).forEach(function (id) {
      var e = el(id); if (!e) return;
      var kfs = per[id].map(function (k) {
        var o = { offset: k.offset, easing: 'linear' };
        if (k.transform != null) o.transform = k.transform;
        if (k.opacity != null) o.opacity = k.opacity;
        if (k.zIndex != null) o.zIndex = k.zIndex;
        if (k.strokeDashoffset != null) o.strokeDashoffset = k.strokeDashoffset;
        return o;
      });
      var a = e.animate(kfs, { duration: dur * 1000, fill: 'both', easing: 'linear' });
      a.pause(); anims.push(a);
    });
    master = anims[0];
    return start;
  }
  function cancelAnims() { anims.forEach(function (a) { try { a.cancel(); } catch (e) {} }); anims = []; master = null; }
  function seek(t) { anims.forEach(function (a) { a.pause(); a.currentTime = t * 1000; }); curT = t; drawFx(t); }
  var curT = 0;
  function playFrom0() {
    var now = document.timeline.currentTime;
    anims.forEach(function (a) { a.startTime = now; });
  }
  function nowT() { if (!master) return 0; var c = master.currentTime; return c == null ? 0 : clamp(c / 1000, 0, dur); }

  /* ---------------- canvas: the pearl burst ---------------- */
  /* The pearls are packed inside the envelope with the card, and spill over the lip of the pocket as the card rises out.
   * Both effects draw on #fxF (top of the envelope scene, so a pearl that has cleared the lip is in front of the back, the flap, the card and the pocket).
   * Until a pearl has risen completely above the pocket's top edge (its `tOut`) it is drawn clipped to the region above that edge, which is the
   * same as being hidden behind the pocket front; from tOut on it is drawn whole. At tOut both drawings are identical, so there is no pop.
   * The lip is the V-shaped top edge of env_pocket.webp (design coordinates, measured from the art's alpha). Nothing is ever drawn behind the envelope. */
  var pearls = [], PEARL_FILL = .84, lipPath = null, LIPS = [];
  var PG = { g: 1700, k: .25 };                          // gentle fountain: modest gravity (px/s^2 at 390 wide, scaled), a little air drag
  var PFADE = { dur: 1.5, stag: .25, gap: .15, end: 7.5 };   // soft fade after the LAST pearl has come to rest: each takes `dur`, starts staggered by up to `stag`; all gone by `end`
  var PBOUNCE = .36, PSTEP = 1 / 60, CHECK_END = 5.0;     // restitution; track sample step; monogram clearance is checked while the card is up
  var pFade0 = 5.8;
  function simTrack(p) {                                 // pre-sampled path: the fountain (closed form) until the floor, then bounces and a short roll
    var dt = 1 / 240, n = Math.ceil(4.2 / PSTEP), X = new Float32Array(n + 1), Y = new Float32Array(n + 1), tt = 0, landed = false, x, y, vx = 0, vy = 0, rest = -1, nb = 0, k = 0, nextS = 0;
    var fl = p.fy - p.r, u = p.u, eps = 70 * u;
    for (var i = 0; i <= n; i++) {
      var T_ = i * PSTEP;
      while (tt < T_ - 1e-9) {
        if (!landed) {
          tt += dt; var st = pearlPos(p, tt); x = st.x; y = st.y;
          if (y >= fl && tt > .1) { var s0 = pearlPos(p, tt - dt); vx = (x - s0.x) / dt; vy = (y - s0.y) / dt; y = fl; landed = true; p.tl = p.ts + tt; vy = -PBOUNCE * vy; vx *= .75; nb = 1; }
        } else {
          tt += dt; vy += p.g * dt; y += vy * dt; x += vx * dt;
          if (x < p.r + 4) { x = p.r + 4; vx = Math.abs(vx) * .4; } else if (x > W - p.r - 4) { x = W - p.r - 4; vx = -Math.abs(vx) * .4; }
          if (y >= fl) { y = fl; if (Math.abs(vy) > eps) { vy = -PBOUNCE * vy; vx *= .75; nb++; } else { vy = 0; } }
          if (y >= fl - .01 && vy === 0) { vx *= Math.exp(-3.2 * dt); if (Math.abs(vx) < 3 * u) { vx = 0; if (rest < 0) rest = p.ts + tt; } }
        }
      }
      X[i] = x; Y[i] = y;
    }
    p.trX = X; p.trY = Y; p.rest = rest < 0 ? p.ts + 4.2 : rest; if (!landed) p.rest = p.ts + 4.2;
  }
  function trackAt(p, t) {
    var f = Math.max(0, (t - p.ts) / PSTEP), i = Math.min(Math.floor(f), p.trX.length - 2), w = Math.min(1, f - i);
    return { x: p.trX[i] + (p.trX[i + 1] - p.trX[i]) * w, y: p.trY[i] + (p.trY[i + 1] - p.trY[i]) * w };
  }
  function pearlAlpha(p, t) {                            // fully opaque until the whole pile has settled, then a gentle staggered fade: never blinks
    var fs = pFade0 + p.fd; return p.a * (1 - smooth(fs, fs + PFADE.dur, t));
  }
  var LIP = [[70, 400], [110, 455], [150, 507], [190, 557], [230, 605], [270, 651], [310, 697], [350, 742], [390, 786], [430, 828], [470, 870], [510, 911], [540, 934], [570, 910], [610, 869], [650, 827], [690, 785], [730, 741], [770, 696], [810, 650], [850, 603], [890, 555], [930, 506], [970, 453], [1010, 400]];
  function pearlPos(p, tt) {                             // closed form, no per-frame simulation
    var e = (1 - Math.exp(-PG.k * tt)) / PG.k;
    return { x: p.x0 + p.vx * e, y: p.y0 + p.vy * e + .5 * p.g * tt * tt };
  }
  function rectSD(px, py, x0, y0, x1, y1) {
    var dx = Math.max(x0 - px, px - x1), dy = Math.max(y0 - py, py - y1);
    return dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy);
  }
  function lipAt(x) {                                    // y (envelope-scene px) of the pocket's top edge at x
    var L = LIPS, n = L.length; if (x <= L[0][0]) return L[0][1]; if (x >= L[n - 1][0]) return L[n - 1][1];
    for (var i = 1; i < n; i++) if (x <= L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * (x - L[i - 1][0]) / (L[i][0] - L[i - 1][0]);
  }
  function lipRange(x0, x1) {                            // [lowest, highest] position of the edge over x0..x1 (piecewise linear: ends and corners)
    var lo = Math.min(lipAt(x0), lipAt(x1)), hi = Math.max(lipAt(x0), lipAt(x1));
    for (var i = 0; i < LIPS.length; i++) if (LIPS[i][0] > x0 && LIPS[i][0] < x1) { lo = Math.min(lo, LIPS[i][1]); hi = Math.max(hi, LIPS[i][1]); }
    return [lo, hi];
  }
  function buildLip() {
    LIPS = LIP.map(function (q) { return [XE(q[0]), YE(q[1]) + .6 * sE]; });   // a hair below the art's edge so the pocket's soft rim covers the seam
    lipPath = new Path2D(); var a = LIPS[0], z = LIPS[LIPS.length - 1];
    lipPath.moveTo(a[0] - 80, -80); lipPath.lineTo(a[0] - 80, a[1]);
    LIPS.forEach(function (q) { lipPath.lineTo(q[0], q[1]); });
    lipPath.lineTo(z[0] + 80, z[1]); lipPath.lineTo(z[0] + 80, -80); lipPath.closePath();
  }
  function monoRect(t) {                                 // the monogram printed on the card (moves with the card): pearls keep clear of it
    var cd = P.card, cw = cd.w * sE, cy = YE(cd.y + .28 * cd.h) - cardRise(t);
    return [XE(cd.x) + .25 * cw, cy - G.mh / 2, XE(cd.x) + .75 * cw, cy + G.mh / 2];
  }
  function pearlPx(p) { return Math.max(8, Math.round(p.d / PEARL_FILL * G.dpr / 4) * 4); }   // 4 px steps: a handful of cached sizes
  var spritesWarm = false;
  function warmSprites() {                               // build every sprite now (idle / tap), never in the middle of the burst
    if (spritesWarm || RM) return;
    var ok = true; pearls.forEach(function (p) { if (!spriteFor(p.img, pearlPx(p))) ok = false; });
    spritesWarm = ok;
  }
  var sprites = {};                                      // pre-scaled copies, so a frame draws ~1:1 instead of squeezing a 256 px image 20 times
  function spriteFor(img, px) {
    var key = img + ':' + px; if (sprites[key]) return sprites[key];
    var src = IMG['pearl_' + img]; if (!src) return null;
    var w = src.naturalWidth || 256, cur = src;
    while (w / 2 >= px) {                                // halve step by step: clean mip-like downscale
      var h = document.createElement('canvas'); w = Math.round(w / 2); h.width = h.height = w; h.getContext('2d').drawImage(cur, 0, 0, w, w); cur = h;
    }
    var c = document.createElement('canvas'); c.width = c.height = px; var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, px, px);
    return (sprites[key] = c);
  }
  function buildFx() {
    pearls = []; sprites = {}; spritesWarm = false;
    var r = rng(11);
    if (!RM && G.rise) {
      buildLip();
      var u = clamp(W / 390, .8, 1.35), T0 = T.pearls[0], T1 = T.pearls[1], N = 22, GOLD = .6180339887;
      var bx0 = XE(70), bx1 = XE(1010), bw = bx1 - bx0, cx = (bx0 + bx1) / 2;
      for (var i2 = 0; i2 < N; i2++) {
        // sizes (css px at 390 wide): most 10 to 15, a third 15 to 22, a few up to 26
        var m = (i2 * 7) % 15, dcss = m < 9 ? 10 + r() * 5 : m < 14 ? 15 + r() * 7 : 22 + r() * 4;
        var d = dcss * u, rad = d / 2, ok = null, alpha = dcss < 13 ? .8 : .96, slot = (i2 * 7) % N;
        for (var a = 0; a < 160 && !ok; a++) {
          var ts = T0 + .35 * ((i2 * GOLD) % 1);
          // born inside the pocket, somewhere along the mouth (inside the envelope's width), a little below the lip
          var x0 = bx0 + bw * (.12 + .76 * ((slot + .15 + .7 * r()) / N)), dx = x0 - cx, sgn = dx < 0 ? -1 : 1;
          var y0 = lipAt(x0) + rad + (5 + 22 * r()) * u;
          // gentle fountain: up and a little outward (more outward toward the corners), then gravity
          var up = (360 + 200 * r()) * u, vx = sgn * (20 + 110 * r()) * u * (.35 + .65 * Math.min(1, Math.abs(dx) / (bw * .42)));
          var p = { u: u, fy: H - G.drift - (10 + 30 * r()) * u, fd: PFADE.stag * r(), ts: ts, x0: x0, y0: y0, vx: vx, vy: -up, g: PG.g * u, r: rad, d: d, a: alpha, img: 1 + (i2 % 4), tOut: -1 };
          var lr0 = lipRange(x0 - rad, x0 + rad); if (y0 - rad <= lr0[1]) continue;        // must start completely hidden
          var good = true, tOut = -1;
          simTrack(p);
          for (var t = ts; t <= CHECK_END; t += 1 / 120) {
            var st = trackAt(p, t), lr = lipRange(st.x - rad, st.x + rad);
            if (tOut < 0 && st.y + rad + 1.5 < lr[0]) tOut = t;                             // risen completely above the lip
            if (st.x < bx0 - .1 * bw || st.x > bx1 + .1 * bw || st.x < p.r || st.x > W - p.r) { good = false; break; }     // stays around the envelope
            var M = monoRect(t); if (rectSD(st.x, st.y, M[0], M[1], M[2], M[3]) < rad + 8 * u) { good = false; break; }   // never over the monogram
          }
          if (good && tOut > 0 && tOut - ts < .45) { p.tOut = tOut; ok = p; }
        }
        if (ok) pearls.push(ok);
      }
      var lastRest = 0; pearls.forEach(function (p) { lastRest = Math.max(lastRest, p.rest); });
      pFade0 = Math.min(lastRest + PFADE.gap, PFADE.end - PFADE.dur - PFADE.stag);
    }
  }
  // debug: pearls that are on screen at SECONDS, with their circle (px of the envelope scene), alpha, whether still behind the pocket front (`inside`), and the gap above the lip
  function pearlGeom(tReal) {
    var t = tReal / PACE, out = [];
    if (RM || t < T.pearls[0] || t > T.pearls[1]) return out;
    pearls.forEach(function (p, id) {
      if (t < p.ts) return; var st = trackAt(p, t), al = pearlAlpha(p, t);
      if (st.x < -p.r || st.x > W + p.r || st.y < -p.r || st.y > H + p.r) return;
      out.push({ id: id, x: st.x, y: st.y, r: p.r, a: al, inside: t < p.tOut, gap: lipAt(st.x) - st.y - p.r });
    });
    return out;
  }
  function pearlsVisible(tReal) {
    var g = pearlGeom(tReal).filter(function (q) { return q.a > .05; }), L = 0, R = 0;
    g.forEach(function (q) { if (q.x < W / 2) L++; else R++; });
    return { visible: g.length, left: L, right: R };
  }
  var fxf, cxF, dirtyF = false;
  // The canvas is full-screen (780 x 1688 device px at 390 wide), and every clearRect or draw makes the browser upload and composite
  // the whole surface again. So it is touched only while it has something to show: the pearls from the first launch to the end of the fade. Outside those windows it is cleared once and left alone.
  function drawFx(tReal) {
    var t = tReal / PACE;                                // nominal time
    if (!fxf) { fxf = $('fxF'); cxF = fxf.getContext('2d'); }
    var wantP = !RM && t >= T.pearls[0] - .05 && t <= T.pearls[1], wantF = wantP;
    if (wantF || dirtyF) { cxF.setTransform(1, 0, 0, 1, 0, 0); cxF.clearRect(0, 0, fxf.width, fxf.height); dirtyF = wantF; }
    if (!wantF) return;
    var d = G.dpr;
    cxF.setTransform(d, 0, 0, d, 0, 0);
    var cam = camera(t);                                 // the canvas rides the camera: draw in screen space so the floor stays at the bottom of the screen during the push-in
    var D = envDrift(t); cxF.setTransform(d / cam.k, 0, 0, d / cam.k, -d * cam.tx / cam.k, d * ((D - cam.ty) / cam.k - D));   // scene -> screen is k*(p + drift) + camera; undo the camera part so a pearl keeps its screen position
    if (wantP && t >= T.pearls[0]) {
      cxF.imageSmoothingQuality = 'high';
      for (var i = 0; i < pearls.length; i++) {
        var p = pearls[i]; if (t < p.ts) continue;
        var st = trackAt(p, t);
        if (st.x < -p.r || st.x > W + p.r || st.y < -p.r || st.y > H + p.r) continue;
        var al = pearlAlpha(p, t); if (al < .004) continue;
        var box = p.d / PEARL_FILL, sp = spriteFor(p.img, pearlPx(p));
        if (!sp) continue;
        var inside = t < p.tOut;                           // still partly behind the pocket front: show only what is above its edge
        if (inside) { cxF.save(); cxF.clip(lipPath); }
        else {
          var st2 = trackAt(p, t + .02), vxs = (st2.x - st.x) / .02, vys = (st2.y - st.y) / .02, spd = Math.sqrt(vxs * vxs + vys * vys);
          var sm = smooth(560 * (W / 390), 720 * (W / 390), spd);   // fast pearls: a faint short smear along the velocity, eased in with speed
          if (sm > 0) {
            var len = Math.min(.028 * spd, 1.8 * p.d), ux = vxs / spd, uy = vys / spd;
            for (var q = 1; q <= 3; q++) {
              var bx = st.x - ux * len * q / 3, by = st.y - uy * len * q / 3, ba = al * .22 * (1 - q / 4) * sm;
              if (ba > .01) { cxF.globalAlpha = ba; cxF.drawImage(sp, bx - box / 2, by - box / 2, box, box); }
            }
          }
        }
        cxF.globalAlpha = al; cxF.drawImage(sp, st.x - box / 2, st.y - box / 2, box, box);
        if (inside) cxF.restore();
      }
      cxF.globalAlpha = 1;
    }
  }
  var heroVisible = true;

  /* ---------------- interaction ---------------- */
  var opened = false, ready = false, built = false, shown = false, pendingOpen = false, idleT = 0, openedAt = 0;
  var evts = [], windOn = false;
  function scheduleEvents() {
    evts = [];
    CUES.forEach(function (c) { c.slice(1).forEach(function (n) { evts.push({ t: c[0] * PACE, done: false, f: function () { if (n === 'music') snd.music(); else snd.play(n); } }); }); });
    scheduleGusts();
    evts.push({ t: T.hero * PACE, done: false, f: startPetals });
  }
  // wind gusts, once each, in table order (flap opens, card lifts, names rise); the sound cues above share the same clock
  var GUSTS = [[T.flap[0], .9, 3.2], [T.card[0] + .3, .4, 2.5], [T.vidhi[0], .7, 3]];
  function scheduleGusts() {
    GUSTS.forEach(function (g) { evts.push({ t: g[0] * PACE, done: false, f: function () { if (windOn) { try { Wind.gust(g[1], g[2] * PACE); } catch (e) {} } } }); });
  }
  function fireEvents(t) { evts.forEach(function (e) { if (!e.done && t >= e.t) { e.done = true; e.f(); } }); }

  function unlock() { root.classList.remove('locked'); }
  // falling blossoms: begin with the hero (never before the tap), the canvas fading in on the hero's own curve; petals.js skips reduced motion
  var petalsOn = false;
  function startPetals() {
    if (petalsOn) return; petalsOn = true;
    try {
      if (!window.Petals || RM) return;
      Petals.start();
      var c = document.querySelector('.petals-canvas');
      if (c) {
        c.style.opacity = '0'; c.style.transition = 'none'; void c.offsetWidth;
        c.style.transition = 'opacity 1.15s cubic-bezier(.45,0,.25,1)'; c.style.opacity = '1';
      }
    } catch (e) {}
  }
  var revealed = false;
  // the opening is over: let screen readers and the keyboard into the page, say so once, and put focus on the title
  function reveal(quiet) {
    if (revealed) return; revealed = true;
    ['art', 'sections'].forEach(function (id) { var e = $(id); if (e) { e.removeAttribute('inert'); e.removeAttribute('aria-hidden'); } });
    document.dispatchEvent(new Event('vws:open'));   // sections start their motion; fires once (guarded by `revealed`)
    startPetals();   // normally already running since the hero began (T.hero); this is the fallback for the instant path
    if (quiet) return;
    $('live').textContent = 'The invitation is open. Vidhi weds Sahil. Scroll down to continue.';
    try { $('title').focus({ preventScroll: true }); } catch (e) {}
  }
  function finish() {
    if (windOn && !plateLive) { plateLive = true; try { Wind.hold(false); Wind.deferUploads(false); Wind.rate(1); } catch (e) {} }
    reveal(); unlock(); $('intro').classList.add('gone'); $('cue').style.transition = 'opacity .8s'; $('cue').style.opacity = 1;
    var c = $('fxF'); if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    if (opened) snd.music();   // reduced-motion / skipped openings never reach the 'music' cue; startMusic is idempotent
  }
  var watchdog = 0, baked = false, pendTimer = 0;
  // bake the whole timeline while the visitor is still looking at the closed envelope, so the tap itself only starts the clock
  function idleBake() {
    var run = function () { if (!opened && !baked) { try { bake(RM); baked = true; } catch (e) {} } };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1200 }); else setTimeout(run, 400);
  }
  function open() {
    if (opened) return;
    if (!ready) {                                       // tapped while the last pieces are still arriving: queue it, and say so
      pendingOpen = true; $('prompt').textContent = 'One moment\u2026';
      clearTimeout(pendTimer); pendTimer = setTimeout(function () { if (!opened) showFallback(); }, 8000);
      return;
    }
    pendingOpen = false; clearTimeout(pendTimer);
    opened = true; $('seal').disabled = true; $('seal').setAttribute('aria-hidden', 'true'); $('fallback').hidden = true;
    openedAt = performance.now();
    try {
      if (!baked) { bake(RM); baked = true; }
      warmSprites();
      try { if (window.Petals && !RM) Petals.preload(); } catch (e) {}
      playFrom0(); scheduleEvents();
      master.onfinish = function () { finish(); };
      // the clock is already running (transform/opacity animations live on the compositor); only now does the sound engine set itself up,
      // still inside the tap, so a slow phone's audio start-up cannot hold back the first frames
      snd.init();
      watchdog = setTimeout(function () { if (!$('intro').classList.contains('gone')) instant(); }, (dur + 2.5) * 1000);
    } catch (err) { instant(); }
  }
  function instant() {
    // last resort: jump straight to the finished hero
    try { cancelAnims(); bake(RM); seek(dur); } catch (e) {}
    $('intro').classList.add('gone'); finish();
  }

  /* ---------------- loops ---------------- */
  var px = 0, py = 0, tpx = 0, tpy = 0, lastTs = 0, hidden = false;
  // The resort picture (and its wind layer) is invisible until T.plate, so the wind layer over it is not painted before then; its
  // textures and shader are warmed once while the closed envelope is on screen, and nothing is uploaded while the pearls fly.
  var plateLive = false, lastDefer = false;
  function windPhase() {
    if (plateLive) return;
    var t = (opened && master) ? nowT() / PACE : (opened ? 99 : -1);   // opened without a clock (instant path): treat as finished
    if (t >= T.plate[0] - .12) { plateLive = true; try { Wind.hold(false); Wind.deferUploads(false); Wind.rate(1); } catch (e) {} return; }
    var defer = t >= T.pearls[0] - .2;   // the pearl burst: no texture uploads, and the (slow) sway is drawn on every second frame so the pearls get the frame budget
    if (defer !== lastDefer) { lastDefer = defer; try { Wind.deferUploads(defer); Wind.rate(defer ? 2 : 1); } catch (e) {} }
  }
  var lastBou = '', lastPalm = '';
  function tick(ts) {
    requestAnimationFrame(tick);
    if (windOn) windPhase();
    if (windOn) { try { Wind.frame(ts / 1000); } catch (e) { windOn = false; try { Wind.destroy(); } catch (e2) {} } }
    if (hidden) { lastTs = ts; return; }
    var dt = Math.min(.05, (ts - lastTs) / 1000 || 0); lastTs = ts; idleT += dt;
    if (!FROZEN) {
      var fe = $('floatG');
      var decay = opened ? 1 - eioS(nowT() / .4) : 1;
      var fy = Math.sin(idleT * 1.25) * 4 * decay * ku;
      fe.style.transform = 'translate3d(0,' + f2(fy) + 'px,0)';
    }
    if (opened && master) { var t = nowT(); fireEvents(t); curT = t; drawFx(t); }
    if (!FROZEN && !RM) {
      px += (tpx - px) * .06; py += (tpy - py) * .06;
      var sy = clamp(window.scrollY, 0, 900);
      var swL = Math.sin(idleT * .55) * .5, swR = Math.sin(idleT * .5 + 1.3) * .5;
      var tb = 'translate3d(' + f2(-px * 5) + 'px,' + f2(-py * 3 - sy * .05) + 'px,0)' + (windOn ? '' : ' rotate(' + f2(swL) + 'deg)');
      var tp = 'translate3d(' + f2(-px * 6) + 'px,' + f2(-py * 3 - sy * .06) + 'px,0)' + (windOn ? '' : ' rotate(' + f2(swR) + 'deg)');
      if (tb !== lastBou) { lastBou = tb; $('bou').style.transform = tb; }       // an unchanged value is not written: no style recalc per frame
      if (tp !== lastPalm) { lastPalm = tp; $('palm').style.transform = tp; }
    }
  }

  document.addEventListener('visibilitychange', function () {
    hidden = document.hidden; root.classList.toggle('paused', hidden);
    if (master && opened && !FROZEN) {
      if (hidden) { anims.forEach(function (a) { a.pause(); }); clearTimeout(watchdog); }
      else if (!$('intro').classList.contains('gone')) {
        anims.forEach(function (a) { a.play(); });
        clearTimeout(watchdog); watchdog = setTimeout(function () { if (!$('intro').classList.contains('gone')) instant(); }, (dur - nowT() + 2.5) * 1000);
      }
    }
  });
  window.addEventListener('pointermove', function (e) { tpx = e.clientX / innerWidth - .5; tpy = e.clientY / innerHeight - .5; }, { passive: true });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { heroVisible = en[0].isIntersecting; root.classList.toggle('hero-off', !heroVisible); }, { threshold: 0 }).observe(hero);

  /* ---------------- sound button ---------------- */
  var sb = $('sound'), muted = false;
  try { muted = !!(window.Sound && Sound.isMuted && Sound.isMuted()); } catch (e) {}
  sb.setAttribute('aria-pressed', muted ? 'false' : 'true');
  sb.addEventListener('click', function (e) {
    e.stopPropagation(); snd.init();
    muted = !muted; try { if (window.Sound && Sound.setMuted) Sound.setMuted(muted); } catch (er) {}
    sb.setAttribute('aria-pressed', muted ? 'false' : 'true');
    if (!muted && !opened) snd.play('tap');
  });

  /* The fixed sound button must never sit on top of text, a countdown tile or a control. While its home spot would cover one, it
     tucks to the right edge (a small tab stays tappable) and slides back out as soon as the spot is clear. */
  (function () {
    var texts = [], boxes = [], queued = false, tucked = 0, PAD = 6, rg = document.createRange();
    function collect() {
      texts = []; boxes = [];
      var w = document.createTreeWalker($('page'), NodeFilter.SHOW_TEXT, null, false), n;
      while ((n = w.nextNode())) {
        if (!n.nodeValue.trim()) continue;
        var el = n.parentElement; if (!el || el.closest('.sr-only')) continue;
        texts.push(n);
      }
      boxes = Array.prototype.slice.call($('page').querySelectorAll('.cd-tile, .cel-arrow, .cel-dot, #sections a, #sections button'));
    }
    function hits(a, r) { return r.width > 0 && r.height > 0 && r.right > a.left && r.left < a.right && r.bottom > a.top && r.top < a.bottom; }
    function check() {
      queued = false;
      var r = sb.getBoundingClientRect(), tx = 0;
      try { tx = new DOMMatrix(getComputedStyle(sb).transform).m41 || 0; } catch (e) {}
      var a = { left: r.left - tx - PAD, right: r.right - tx + PAD, top: r.top - PAD, bottom: r.bottom + PAD };
      if (a.bottom < 0 || a.top > innerHeight) return;
      var shift = Math.max(0, Math.min(r.width + 20, innerWidth - 15 - (r.left - tx)));   // slide just past the page column (desktop) or leave a 15px tab (phone)
      var b = { left: a.left + PAD + shift, right: a.right - PAD + shift, top: a.top + PAD, bottom: a.bottom - PAD };
      function covered(box) {
        var i, j, rs;
        for (i = 0; i < boxes.length; i++) if (hits(box, boxes[i].getBoundingClientRect())) return true;
        for (i = 0; i < texts.length; i++) {
          var t = texts[i]; if (!t.isConnected) continue;
          if (!hits(box, t.parentElement.getBoundingClientRect())) continue;    // cheap reject: the block is nowhere near
          rg.selectNodeContents(t); rs = rg.getClientRects();
          for (j = 0; j < rs.length; j++) if (hits(box, rs[j])) return true;
        }
        return false;
      }
      var state = covered(a) ? (covered(b) ? 2 : 1) : 0;   // 1 = tucked tab, 2 = even the tab would sit on something: step out of the way
      sb.style.setProperty('--tx', shift + 'px');
      if (state !== tucked) { tucked = state; sb.classList.toggle('tuck', state > 0); sb.classList.toggle('gone', state === 2); }
    }
    function q() { if (!queued) { queued = true; requestAnimationFrame(check); } }
    window.addEventListener('scroll', q, { passive: true, capture: true });
    var colW = -1;
    window.addEventListener('resize', function () { if (innerWidth !== colW) { colW = innerWidth; collect(); } q(); });   // phones fire resize while scrolling: re-walk the page text only when the width changed
    var again = function () { collect(); q(); };
    document.addEventListener('vws:open', function () { again(); setTimeout(again, 1200); setTimeout(again, 3500); });
    window.addEventListener('load', again);
  })();

  /* ---------------- boot ---------------- */
  function showFallback() { var f = $('fallback'); if (!opened) f.hidden = false; }
  function start() {
    if (RM) root.classList.add('rm');
    if (FROZEN) root.classList.add('frozen');
    // envelope images (created before layout so layout can position them)
    // only the closed envelope is requested straight away; the rest gets its src once it has arrived, so nothing competes with the shell on a slow link
    var lazySrc = function (i, name) { if (SHELL.indexOf(name) >= 0 || NEEDED.indexOf(name) >= 0 || IMG[name]) i.src = URL[name]; else if (!missing[name]) (waiters[name] = waiters[name] || []).push(function () { i.src = URL[name]; }); };
    var mk = function (parent, name, cls) { var i = document.createElement('img'); i.alt = ''; i.decoding = 'async'; i.onerror = function () { i.style.visibility = 'hidden'; }; lazySrc(i, name); if (cls) i.className = cls; parent.appendChild(i); return i; };
    mk($('envShadow'), 'env_shadow'); mk($('back'), 'env_back'); mk($('pocket'), 'env_pocket'); mk($('pocketShadow'), 'env_pocket_shadow'); mk($('flapShadow'), 'env_flap_shadow');
    mk($('flapOut'), 'env_flap_out'); mk($('flapIn'), 'env_flap_in');
    mk($('cardG'), 'card');
    var cmono = document.createElement('img'); cmono.id = 'cardMono'; cmono.onerror = function () { cmono.style.visibility = 'hidden'; }; cmono.src = 'assets/mono.webp'; cmono.alt = ''; cmono.decoding = 'async'; $('cardG').appendChild(cmono);
    mk($('sealShadow'), 'seal_shadow');
    var sb2 = $('sealBody'), si = document.createElement('img'); si.onerror = function () { si.style.visibility = 'hidden'; }; lazySrc(si, 'seal'); si.alt = ''; sb2.insertBefore(si, sb2.firstChild);
    $('flapOut').appendChild($('sealG'));              // the seal is stuck to the flap's outer face, so it rotates with it (and is hidden with it once the flap turns over)
    layout(); buildFx();
    if (!FROZEN && window.Wind && !q.has('nowind')) { try { windOn = !!Wind.init(); if (windOn) Wind.hold(true); } catch (e) { windOn = false; } }
    hero.classList.add('built');
    if (q.has('ghost')) ghost();

    built = true;
    $('seal').disabled = false;
    var shellUrls = SHELL.map(function (k) { return URL[k]; }), imgs = Array.prototype.slice.call($('intro').querySelectorAll('img')).filter(function (i) { return shellUrls.some(function (u) { return i.getAttribute('src') === u; }); }), showIt = function () { $('intro').classList.add('ready'); shown = true; if (!failed) { $('fallback').hidden = true; $('prompt').style.visibility = ''; } };
    if (FROZEN) { $('intro').style.transition = 'none'; showIt(); }
    else Promise.race([Promise.all(imgs.map(function (i) { return i.decode ? i.decode().catch(function () {}) : 0; })), new Promise(function (r) { setTimeout(r, 1500); })]).then(showIt);

    if (FROZEN) {
      // frozen frame
      try { bake(RM); seek(clamp(DBG, 0, dur)); } catch (e) { console.warn(e); }
      if (DBG >= dur) { reveal(true); $('intro').classList.add('gone'); unlock(); $('cue').style.opacity = 1; } else root.classList.add('locked');
      opened = DBG > 0;
      requestAnimationFrame(tick);
      window.__vidhi = { seek: function (t) { if (!anims.length) bake(RM); seek(clamp(t, 0, dur)); if (t >= dur) { $('intro').classList.add('gone'); } else $('intro').classList.remove('gone'); }, duration: dur, pearlsVisible: pearlsVisible, pearlGeom: pearlGeom, fit: function () { return fitInfo; } };
      $('seal').disabled = true;
      return;
    }
    idleBake();
    L.decor.then(function () { var w = function () { if (!opened) warmSprites(); }; if (window.requestIdleCallback) requestIdleCallback(w, { timeout: 1500 }); else setTimeout(w, 300); });
    window.__vidhi = { seek: function () {}, duration: T_END, pearlsVisible: pearlsVisible, pearlGeom: pearlGeom, fit: function () { return fitInfo; } };
    root.classList.add('locked');
    requestAnimationFrame(tick);
    try { $('seal').focus({ preventScroll: true }); } catch (e) {}
  }

  $('seal').addEventListener('click', function (e) { e.stopPropagation(); open(); });
  $('scene').addEventListener('click', function (e) {   // tapping the envelope body also opens
    if (e.target.closest && e.target.closest('#seal')) return; open();
  });
  $('intro').addEventListener('click', function (e) { if (e.target === $('intro') || e.target.id === 'camera') return; });
  $('fallback').addEventListener('click', function () { snd.init(); $('fallback').hidden = true; if (!started) { go(); } opened = true; $('seal').disabled = true; clearTimeout(pendTimer); instant(); });
  window.addEventListener('error', function () { if (!opened && !built) showFallback(); });

  // re-measure the live text whenever something that changes its size can have happened
  var rf = 0, refit = function () { clearTimeout(rf); rf = setTimeout(function () { if (built) fitText(); }, 60); };
  try { if (document.fonts) { document.fonts.ready.then(refit); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', refit); } } catch (e) {}
  window.addEventListener('pageshow', refit); window.addEventListener('orientationchange', function () { setTimeout(refit, 250); });
  window.addEventListener('load', refit);
  var rz = 0, lastDpr = window.devicePixelRatio || 1;
  window.addEventListener('resize', function () {
    clearTimeout(rz); rz = setTimeout(function () {
      if (!built) return;
      // Phone browsers fire resize while the page scrolls (the address bar slides away): the hero is 100svh, so nothing changed. Skip the work then.
      var nw = hero.clientWidth || 390, nh = hero.clientHeight || 844, nd = window.devicePixelRatio || 1;
      if (nw === W && nh === H && nd === lastDpr && $('intro').classList.contains('gone')) { setStageFull(); return; }
      lastDpr = nd;
      var t = nowT(); layout(); buildFx();
      if (opened && !$('intro').classList.contains('gone') && !FROZEN) { var wasPlaying = anims.length && anims[0].playState === 'running'; bake(RM); seek(t); if (wasPlaying) anims.forEach(function (a) { a.currentTime = t * 1000; a.play(); }); master.onfinish = finish; }
      else if (FROZEN) { bake(RM); seek(curT); }
      else if (!opened) { baked = false; idleBake(); }
    }, 120);
  });

  function ghost() {
    var g = [['vidhi', 130, 650, 310, 95], ['weds', 455, 630, 190, 115], ['sahil', 640, 650, 315, 95], ['venue', 205, 865, 670, 105]];
    g.forEach(function (a) { var i = document.createElement('img'); i.src = 'assets/' + a[0] + '.webp'; i.alt = ''; i.className = 'dl'; i.style.cssText = '--x:' + a[1] + ';--y:' + a[2] + ';--w:' + a[3] + ';--h:' + a[4] + ';opacity:.45;z-index:9;pointer-events:none;mix-blend-mode:multiply'; $('art').appendChild(i); });
  }

  // global keys: Enter / Space open when focus is on the page itself
  window.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && !opened && built && (document.activeElement === document.body || document.activeElement === $('seal'))) {
      if (document.activeElement === $('seal')) return; e.preventDefault(); open();
    }
  });

  // Staged loading. The closed envelope is shown as soon as its four pieces are in; the rest streams while the visitor looks at it.
  // A tap that comes before everything has arrived is queued and runs the moment it has. The plain "Open invitation" button is offered
  // only on a real failure of something the opening needs, or if even the envelope has not appeared after 7 s; it is withdrawn if loading then succeeds.
  var started = false, failed = false, wantInstant = false;
  function go() { if (started) return; started = true; try { start(); } catch (e) { console.warn(e); failed = true; showFallbackNow(); } }
  function showFallbackNow() { $('intro').classList.add('ready'); $('prompt').style.visibility = 'hidden'; $('fallback').hidden = false; }
  function fail() { failed = true; showFallbackNow(); }
  var to = setTimeout(function () { if (!shown) showFallbackNow(); }, 7000);
  var fontsOk = (document.fonts && document.fonts.load) ? Promise.race([Promise.all(['500 40px Cinzel', '500 40px "Cormorant SC"', '400 40px "Pinyon Script"', 'italic 500 24px "Cormorant Garamond"'].map(function (f) { return document.fonts.load(f).catch(function () {}); })), new Promise(function (r) { setTimeout(r, 2500); })]) : Promise.resolve();
  var L = loadAll();
  var becomeReady = function () {
    ready = true; clearTimeout(to);
    if (!failed) { $('fallback').hidden = true; $('prompt').style.visibility = ''; }
    if (wantInstant && !opened) { opened = true; $('seal').disabled = true; instant(); return; }
    if (pendingOpen && !opened) open();
  };
  L.needed.catch(function () { fail(); });
  L.shell.then(function () { return FROZEN ? Promise.all([L.pieces, fontsOk]) : L.pieces;   /* live visitors see the envelope without waiting for fonts; fitText() re-fits when they arrive */ }, function () { fail(); return new Promise(function () {}); })
    .then(function () { if (FROZEN) return Promise.all([L.needed, L.hero, L.decor]).catch(function () {}); }).then(function () { go(); });
  Promise.all([L.pieces, L.shell, L.needed, Promise.race([L.hero, new Promise(function (r) { setTimeout(r, 6000); })])]).then(function () { go(); becomeReady(); }, function () {});
})();

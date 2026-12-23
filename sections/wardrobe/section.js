/* Wardrobe Planner. Mounts into <section id="wardrobe">.
   One fixed painted backdrop; only the couples (a transparent layer per event), the copy and the swatches change.
   Tabs follow the WAI-ARIA tabs pattern. Transitions use the Web Animations API on transform/opacity only. */
(function(){
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var BASE = SRC.replace(/section\.js[^\/]*$/, '') + 'assets/';

  // a site variant may add tabs in front (window.SITE, see site-config.js); the main site adds none
  var EVENTS = ((window.SITE && window.SITE.extraWardrobe) || []).concat([
    { id:'bhaat', tab:'Bhaat', h:'Gulaabi Chowk', sub:'A Royal Rajasthani Affair', long:true,
      lines:['Think vibrant Rajasthani hues, mirror work','and all things traditionally festive.'],
      pal:['pink','gold','orange','magenta','teal'],
      alt:'Bhaat outfits, two couples on the beach: a woman in an emerald green embroidered lehenga with a sheer dupatta and a silver potli bag beside a man in a yellow kurta with cream trousers; a woman in a dusty pink saree holding a small brass thali beside a man in a pink sherwani with cream trousers.' },
    { id:'sangeet', tab:'Sangeet', h:'The Velvet Soir\u00e9e', sub:'An Indo-Western Soir\u00e9e', long:true,
      lines:['A little sparkle, a little rhythm \u2014','dress to dance the night away.'],
      pal:['plum','purple','lilac','dusty pink','charcoal'],   /* data-todo sangeet-palette: blueprint says "pink, red"; the art shows these five */
      alt:'Sangeet outfits, two couples on the beach: a man in a black tuxedo with a bow tie beside a woman in a bronze sequinned saree gown; a woman in a red sequinned gown holding a cocktail beside a man in a navy embroidered sherwani.' },
    { id:'haldi', tab:'Haldi', h:'Sun-Kissed in Amalfi', sub:'A Sun-Kissed Beach Celebration', xlong:true,
      lines:['Keep it light, breezy & carefree. Think sunny','yellows, soft blues and easy morning pastels.'],
      pal:['yellow','cream','pale blue','mint','ivory'],
      alt:'Haldi outfits, two couples on the beach: a woman in a sage green embroidered sheer kurta set with sunglasses and a cream handbag beside a man in a light blue kurta with cream trousers holding a brass bowl of haldi; a woman in a yellow embroidered sharara with a dupatta and a gold potli beside a man in an orange kurta with cream trousers sprinkling pink rose petals from a brass bowl.' },
    { id:'wedding', tab:'Wedding', h:'Amrit Milan', sub:'A Timeless Tradition', tight:true,
      lines:['Celebrate in timeless elegance.','Think ivory, soft pastels and traditional finery.'],
      pal:['ivory','gold','blush','sage','powder blue'],
      alt:'Wedding outfits, two couples on the beach: a woman in a gold sequinned saree beside a man in a pale mint embroidered jacket with white trousers; a woman in an ivory beaded gown with an emerald necklace beside a man in a cream embroidered bandhgala.' }
  ]);

  function words(s){ return String(s).split(' ').map(function(w){ return '<wd-w>' + esc(w) + '</wd-w>'; }).join(' '); }
  function esc(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'); }

  function mount(el){
    el.classList.add('wd-sec');
    var many = EVENTS.length > 4;
    var tabs = EVENTS.map(function(e, i){
      var lab = String(e.tab).split('\n');     /* a two-line tab name is written with a newline */
      return '<button type="button" role="tab" class="wd-tab' + (lab.length > 1 ? ' wd-two' : '') + '" id="wd-tab-' + e.id + '" aria-controls="wd-panel-' + e.id + '"' +
        ' aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '" data-i="' + i + '">' +
        '<span class="wd-shell"><span class="wd-on"></span>' +
        '<img class="wd-ic" src="' + BASE + 'ic_' + e.id + '.webp" alt="" width="60" height="56" decoding="async" loading="lazy" draggable="false">' +
        '<span class="wd-lab">' + lab.map(esc).join('<br>') + '</span></span><span class="wd-arc" aria-hidden="true"></span></button>';
    }).join('');
    var panels = EVENTS.map(function(e, i){
      var on = i === 0;
      var txt = e.lines.map(function(l){ return e.lines.length > 1 ? '<span>' + words(l) + '</span>' : words(l); }).join('');
      var sw = e.pal.map(function(){ return '<b></b>'; }).join('');
      return '<div class="wd-panel' + (on ? ' is-on' : '') + '" role="tabpanel" id="wd-panel-' + e.id + '" aria-labelledby="wd-tab-' + e.id + '" data-i="' + i + '"' + (on ? '' : ' inert') + '>' +
        '<div class="wd-copy"><h3 class="wd-h' + (e.tight ? ' tight' : '') + (e.long ? ' long' : '') + (e.xlong ? ' xlong' : '') + '"><i aria-hidden="true"></i><span>' + words(e.h) + '</span><i aria-hidden="true"></i></h3>' +
        '<p class="wd-kick">' + words(e.sub) + '</p>' +
        '<p class="wd-txt"' + (e.todo ? ' data-todo="' + e.todo + '"' : '') + '>' + txt + '</p>' +
        '<div class="wd-sw" role="img" aria-label="Colour palette: ' + esc(e.pal.join(', ')) + '" style="--sw:url(' + BASE + 'sw_' + e.id + '.webp)">' + sw + '</div></div>' +
        '<div class="wd-art"><div class="wd-clip"><img class="wd-layer" data-p="' + e.id + '" data-src="' + BASE + 'ward_' + e.id + '.webp" alt="' + esc(e.alt) + '" width="1080" height="1322" decoding="async" draggable="false"></div></div>' +
      '</div>';
    }).join('');
    el.innerHTML =
      '<div class="wd-in">' +
        '<header class="wd-head">' +
          '<h2 class="wd-title" data-sfx="slide-r">' + words('Wardrobe Planner') + '</h2>' +
          '<div class="wd-rule" aria-hidden="true" data-sfx="grow" data-reveal style="--rd:.5s"><i></i><img src="' + BASE + 'shell_s.webp" alt="" width="126" height="135" loading="lazy"><i></i></div>' +
          '<p class="wd-lead" data-sfx="slide-l">' + words('Dress the Part, Celebrate in Style') + '</p>' +
        '</header>' +
        '<div class="wd-tabs' + (many ? ' wd-many' : '') + '" role="tablist" aria-label="Choose an event" data-reveal style="--rd:.9s">' + tabs + '</div>' +
        '<div class="wd-body"><p class="wd-hint" id="wd-hint">Tap a celebration to see its dress code</p><div class="wd-panels">' + panels + '</div></div>' +
      '</div>';
  }

  function onOpen(el){
    var rm = VWS.reducedMotion();
    if (rm) el.classList.add('wd-rm');
    var tabs = [].slice.call(el.querySelectorAll('.wd-tab'));
    var panels = [].slice.call(el.querySelectorAll('.wd-panel'));
    var layers = panels.map(function(p){ return p.querySelector('.wd-layer'); });
    var panelsBox = el.querySelector('.wd-panels');
    /* Picture transition: 'sweep' (600 ms feathered, transform-only) or 'fade' (450 ms opacity of the new scene over the opaque old one).
       FX_DEFAULT is the owner's switch. Override per visit with ?wfx=fade or ?wfx=sweep (to compare on a real iPhone). */
    var FX_DEFAULT = 'sweep', FADE = 450;
    var fxq = /[?&]wfx=(fade|sweep)(?:&|#|$)/.exec(location.search), FX = fxq ? fxq[1] : FX_DEFAULT;
    el.setAttribute('data-wfx', FX);
    var cur = 0, zTop = 1, loaded = false, SWEEP = 600, TDUR = 550, TSHIFT = 3, FEATHER = .3, SAMPLES = 40, EASE = 'cubic-bezier(.22,.61,.36,1)';
    var hint = el.querySelector('.wd-hint');
    var ready = layers.map(function(){ return false; });

    /* ---------- preload (nothing before vws:open + near) ---------- */
    function loadLayer(i){
      var img = layers[i];
      if (!img.getAttribute('src')) img.src = img.dataset.src;
      if (ready[i]) return Promise.resolve();
      var p = (img.decode ? img.decode() : Promise.resolve()).catch(function(){}).then(function(){ ready[i] = true; });
      return p;
    }
    function guard(p, ms){ return Promise.race([p, new Promise(function(r){ setTimeout(r, ms); })]); }
    function preload(){
      if (loaded) return; loaded = true;
      el.classList.add('wd-ready');
      loadLayer(0).then(function(){
        var idle = window.requestIdleCallback || function(f){ return setTimeout(f, 250); };
        idle(function(){ for (var k = 1; k < layers.length; k++) loadLayer(k); });
      });
    }

    /* ---------- animation helpers ---------- */
    var active = [];                    /* animations of the exchange that is running (so a fast tap can speed them up) */
    function cancelAnims(node){
      if (node._anims) node._anims.forEach(function(a){ try{ a.cancel(); }catch(e){} });
      node._anims = [];
    }
    function run(node, kf, opts, done, track){
      var a = node.animate(kf, opts);
      (node._anims = node._anims || []).push(a);
      if (track !== false) active.push(a);
      if (node._twin){                  /* fx/wardfx draws the scene on a canvas beside the img: it gets the identical animation */
        var b = node._twin.animate(kf, opts); node._anims.push(b);
        if (track !== false) active.push(b);
      }
      a.finished.then(function(){ if (done) done(); }, function(){});
      return a;
    }
    function snapshot(node){
      var cs = getComputedStyle(node);
      return { o: cs.opacity, t: cs.transform === 'none' ? 'translate3d(0,0,0)' : cs.transform };
    }
    /* Copy. Flash-free by construction: every piece of incoming text gets its start state (inline opacity 0) BEFORE its panel becomes visible,
       and the Web Animations then run with fill:'both'. The outgoing text keeps its end state (opacity 0) until the very task in which its
       panel is hidden, so neither the new words nor the old ones can show at full opacity between steps. */
    function wordsOf(node){ return [].slice.call(node.querySelectorAll('wd-w, .wd-h i')); }
    var PIECES = '.wd-h, .wd-kick, .wd-txt, .wd-sw';
    function resetCopy(panel){
      var c = panel.querySelector('.wd-copy');
      [c].concat([].slice.call(c.querySelectorAll('*'))).forEach(function(n){ cancelAnims(n); n.style.opacity = ''; n.style.transform = ''; });
    }
    function hold(n, tf){ n.style.opacity = '0'; if (tf) n.style.transform = tf; }
    function release(n){ cancelAnims(n); n.style.opacity = ''; n.style.transform = ''; }
    function wr(node, dir, ws, start, step, dur, dx, dy, sc){
      ws.forEach(function(w, i){
        var isRule = w.tagName === 'I', from = isRule ? 'translate3d(0,0,0)' : 'translate3d(' + (dir * dx) + 'px,' + dy + 'px,0)' + (sc ? ' scale(' + sc + ')' : '');
        hold(w, from);
        run(w, [{ opacity: 0, transform: from }, { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }],
          { duration: dur, delay: start + (isRule ? 0 : i * step), easing: EASE, fill: 'both' }, function(){ release(w); });
      });
    }
    /* incoming (call BEFORE the panel is made visible): heading writes on, then the sub-line, then the description */
    function copyIn(panel, dir){
      resetCopy(panel);
      var c = panel.querySelector('.wd-copy');
      wr(c, dir, [].slice.call(c.querySelectorAll('.wd-h wd-w, .wd-h i')), 120, 70, 600, 30, 16, .94);
      wr(c, dir, [].slice.call(c.querySelectorAll('.wd-kick wd-w')), 300, 45, 420, 26, 10);
      wr(c, dir, [].slice.call(c.querySelectorAll('.wd-txt wd-w')), 360, 16, 400, 22, 10);
    }
    /* outgoing: heading, sub-line, lines and swatches slide 40px against the travel and fade, 250 ms, lightly staggered */
    function copyOut(panel, dir){
      var c = panel.querySelector('.wd-copy'), els = [].slice.call(c.querySelectorAll(PIECES));
      els.forEach(function(n, i){
        var from = snapshot(n), to = 'translate3d(' + (-dir * 40) + 'px,0,0)';
        cancelAnims(n); n.style.opacity = from.o; n.style.transform = from.t;
        run(n, [{ opacity: from.o, transform: from.t }, { opacity: 0, transform: to }],
          { duration: 250, delay: i * 30, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'both' });
      });
    }
    /* The picture: the new scene is revealed over the still-opaque old one behind a feathered edge (30% of the width) that travels
       right to left going forward and left to right going back. A clipping wrapper with a STATIC mask gradient moves by +v px while the
       picture inside moves by exactly -v px (same duration, same linear keyframes sampled from the ease), so the beach never moves. */
    function ease(t){ return t * t * (3 - 2 * t); }
    function sweepArt(pIn, dir){
      var art = pIn.querySelector('.wd-art'), clip = art.querySelector('.wd-clip'), img = clip.querySelector('.wd-layer');
      var DPR = window.devicePixelRatio || 1, W = Math.round(art.getBoundingClientRect().width * DPR) / DPR, F = Math.round(FEATHER * W * DPR) / DPR, a0, a1;
      clip.classList.remove('sw-f', 'sw-b'); cancelAnims(clip); cancelAnims(img);
      if (dir > 0){ clip.classList.add('sw-f'); a0 = W; a1 = -F; }            /* wrapper [tx, tx+1.3W]: fade on its left edge */
      else { clip.classList.add('sw-b'); a0 = -Math.round((1 + FEATHER) * W * DPR) / DPR; a1 = 0; }     /* fade on its right edge */
      var kc = [], ki = [];
      for (var k = 0; k <= SAMPLES; k++){
        var t = k / SAMPLES, v = Math.round((a0 + (a1 - a0) * ease(t)) * DPR) / DPR;     /* whole device pixels: the picture is never resampled, so it cannot shimmer */
        kc.push({ transform: 'translate3d(' + v + 'px,0,0)', offset: t });
        ki.push({ transform: 'translate3d(' + (-v) + 'px,0,0)', offset: t });
      }
      var o = { duration: SWEEP, easing: 'linear', fill: 'both' };
      run(clip, kc, o); run(img, ki, o);
      return function(){ cancelAnims(clip); cancelAnims(img); clip.classList.remove('sw-f', 'sw-b'); };
    }
    /* Fade: the new scene's opacity 0 -> 1 over the old one, which stays opaque and still underneath until the end. */
    function fadeArt(pIn){
      var clip = pIn.querySelector('.wd-art .wd-clip');
      cancelAnims(clip);
      run(clip, [{ opacity: 0 }, { opacity: 1 }], { duration: FADE, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
      return function(){ cancelAnims(clip); };
    }
    function pop(panel, delay, dir, track){
      var items = [].slice.call(panel.querySelectorAll('.wd-sw b')), dx = (dir || 0) * 55;
      items.forEach(function(b, i){
        cancelAnims(b); b.style.opacity = '0';
        run(b, [{ opacity: 0, transform: 'translate3d(' + dx + '%,' + (dir ? 0 : 35) + '%,0) scale(.55)' }, { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }],
          { duration: 380, delay: (delay || 0) + i * 45, easing: 'cubic-bezier(.34,1.7,.64,1)', fill: 'both' },
          function(){ cancelAnims(b); b.style.opacity = ''; b.style.transform = ''; }, track);
      });
    }
    /* belt and braces for iOS Safari: whatever the entrance left behind, the shells are plain opaque layers again after every tap */
    function keepShells(){
      [0, 60, 700].forEach(function(ms){ setTimeout(function(){
        if (el.classList.contains('pre-entA')) return;
        tabs.forEach(function(t){ var sh = t.querySelector('.wd-shell'); if (sh._anims && sh._anims.length && ms) return; if (!ms) cancelAnims(sh); sh.style.opacity = ''; sh.style.visibility = ''; });
      }, ms); });
    }

    /* ---------- select ---------- */
    var shown = 0, busy = false;       /* shown: the scene on screen (or arriving); cur: the tab last chosen */
    function mark(i){
      cur = i;
      tabs.forEach(function(t, k){
        var on = k === i;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
      });
    }
    function speedUp(){ active.forEach(function(a){ try{ a.updatePlaybackRate(Math.max(a.playbackRate, 6)); }catch(e){} }); }
    function doSweep(to){
      var from = shown;
      if (to === from){ busy = false; return; }
      var dir = to > from ? 1 : -1, pOut = panels[from], pIn = panels[to];
      panels.forEach(function(p, k){ if (k !== to && k !== from){ p.classList.remove('is-on', 'is-leaving'); p.setAttribute('inert', ''); } });
      var pre = !rm;
      if (pre){ active = []; copyIn(pIn, dir); pop(pIn, 460, dir, true); }   /* start states are set before the panel becomes visible */
      pOut.classList.remove('is-on'); pOut.setAttribute('inert', '');
      pIn.classList.add('is-on'); pIn.classList.remove('is-leaving'); pIn.removeAttribute('inert');
      el.classList.remove('pre-pop', 'pre-entH', 'pre-entA', 'pre-entB');
      layers.forEach(function(l){ cancelAnims(l); });                 /* an entrance still running: settle it first */
      shown = to;
      if (window.WardFx) window.WardFx.sync();                        /* the incoming canvas is drawn at the shared clock before it shows */
      if (rm){ pOut.classList.remove('is-leaving'); busy = false; return; }
      pOut.classList.add('is-leaving');
      pIn.style.zIndex = ++zTop; pOut.style.zIndex = zTop - 1;
      copyOut(pOut, dir);
      var undo = FX === 'fade' ? fadeArt(pIn) : sweepArt(pIn, dir);
      Promise.all(active.map(function(a){ return a.finished.catch(function(){}); })).then(function(){
        undo(); pOut.classList.remove('is-leaving'); resetCopy(pOut); active = []; busy = false;
        if (cur !== shown) go();                     /* at most one follow-up: straight to the latest tab */
      });
    }
    /* a tap during the entrance ends it at once (everything settles in place) and the queued entrance steps are skipped */
    var skipEnt = false;
    function settleEntrance(){
      if (skipEnt) return; skipEnt = true;
      el.querySelectorAll('wd-w, .wd-h i, .wd-shell, .wd-layer').forEach(function(n){ cancelAnims(n); });
      el.classList.remove('pre-entH', 'pre-entA', 'pre-entB');
      if (hint) hint.classList.add('wd-show');
      entDone = true;
    }
    function hideHint(){ if (!rm && hint) hint.classList.add('wd-gone'); }
    function go(){
      if (busy){ speedUp(); return; }
      if (cur === shown) return;
      busy = true;
      var to = cur;
      if (ready[to] || rm) doSweep(to);
      else guard(loadLayer(to), 350).then(function(){ doSweep(cur); });
    }
    function select(i, opts){
      opts = opts || {};
      if (i === cur || i < 0 || i >= panels.length){ if (opts.focus && tabs[i]) tabs[i].focus(); return; }
      mark(i);
      if (opts.focus) tabs[i].focus();
      var tab = tabs[i];
      if (!rm) settleEntrance();
      hideHint();
      keepShells();
      go();
    }

    /* Whole-pixel art: the flowing text above leaves the picture at a fractional position (e.g. top 594.48 px), and a composited layer
       there is resampled half a pixel off, which draws faint soft lines round the figures. Nudge each picture DOWN (never up, so no gap at
       the bottom edge) to the next whole device pixel, on both axes. It uses top/left, not a transform, so layout and animations are untouched. */
    var arts = [].slice.call(el.querySelectorAll('.wd-art'));
    function snapArt(){
      var dpr = window.devicePixelRatio || 1, sx = window.scrollX || 0, sy = window.scrollY || 0;
      arts.forEach(function(a){
        var cx = parseFloat(a._sx || 0), cy = parseFloat(a._sy || 0), r = a.getBoundingClientRect();
        var x = r.left + sx - cx, y = r.top + sy - cy;                 /* natural (unshifted) document position */
        var nx = Math.ceil(x * dpr - 1e-3) / dpr - x, ny = Math.ceil(y * dpr - 1e-3) / dpr - y;
        nx = Math.max(0, Math.round(nx * 1e4) / 1e4); ny = Math.max(0, Math.round(ny * 1e4) / 1e4);
        if (nx !== cx || ny !== cy){ a._sx = nx; a._sy = ny; a.style.setProperty('--wd-sx', nx + 'px'); a.style.setProperty('--wd-sy', ny + 'px'); }
      });
    }
    window.__wdSnap = snapArt;
    snapArt();
    if (window.ResizeObserver) new ResizeObserver(snapArt).observe(el);
    window.addEventListener('resize', snapArt);
    window.addEventListener('orientationchange', snapArt);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(snapArt);
    window.addEventListener('load', snapArt);
    var snapT = 0; window.addEventListener('scroll', function(){ clearTimeout(snapT); snapT = setTimeout(snapArt, 180); }, { passive: true });   /* content above may have changed height */

    /* side rules that shrink to stubs (very large text) are hidden */
    var heads = [].slice.call(el.querySelectorAll('.wd-h'));
    function fitRules(){
      heads.forEach(function(h){
        if (!h.offsetParent && !h.closest('.is-leaving')) return;
        h.classList.remove('wd-norule');
        var i = h.querySelector('i');
        if (i && i.getBoundingClientRect().width < 28) h.classList.add('wd-norule');
      });
    }
    fitRules();
    if (window.ResizeObserver) new ResizeObserver(fitRules).observe(panelsBox);
    window.addEventListener('resize', fitRules);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitRules);

    /* ---------- events ---------- */
    tabs.forEach(function(t){
      t.addEventListener('click', function(){ select(+t.dataset.i); });
    });
    el.querySelector('.wd-tabs').addEventListener('keydown', function(ev){
      var k = ev.key, n = tabs.length, i = cur, to = -1;
      var f = tabs.indexOf(document.activeElement); if (f >= 0) i = f;
      if (k === 'ArrowRight' || k === 'ArrowDown') to = (i + 1) % n;
      else if (k === 'ArrowLeft' || k === 'ArrowUp') to = (i - 1 + n) % n;
      else if (k === 'Home') to = 0;
      else if (k === 'End') to = n - 1;
      if (to < 0) return;
      ev.preventDefault();
      if (to === cur) { tabs[to].focus(); return; }
      select(to, { focus: true });
    });

    /* horizontal swipe on the picture (touch-action: pan-y keeps vertical scrolling native) */
    var sx = 0, sy = 0, sid = null, horiz = false;
    panelsBox.addEventListener('pointerdown', function(e){
      if (e.pointerType === 'mouse') return;
      sid = e.pointerId; sx = e.clientX; sy = e.clientY; horiz = false;
    });
    panelsBox.addEventListener('pointermove', function(e){
      if (e.pointerId !== sid) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) horiz = true;
    });
    function end(e){
      if (e.pointerId !== sid) return; sid = null;
      var dx = e.clientX - sx;
      if (horiz && Math.abs(dx) > 48){ var to = cur + (dx < 0 ? 1 : -1); if (to >= 0 && to < panels.length) select(to); }
    }
    panelsBox.addEventListener('pointerup', end);
    panelsBox.addEventListener('pointercancel', function(){ sid = null; });

    /* ---------- entrance (after the opening; nothing runs under reduced motion) ---------- */
    var inView = false, entDone = false, tabsRow = el.querySelector('.wd-tabs'), idleT = 0, tH = 0;
    function eachShell(fn){ tabs.forEach(function(t, i){ fn(t.querySelector('.wd-shell'), i, t); }); }
    function gate(ms, fn){ setTimeout(fn, tH ? Math.max(0, tH + ms - Date.now()) : 0); }
    function write(nodes, step, start, dy){      /* words write on one by one: fade + rise */
      nodes.forEach(function(w, i){
        cancelAnims(w);
        run(w, [{ opacity: 0, transform: 'translate3d(0,' + dy + 'px,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
          { duration: 620, delay: start + i * step, easing: EASE, fill: 'both' }, function(){ cancelAnims(w); }, false);
      });
    }
    function entranceH(){        /* heading and sub-line write on, word by word */
      tH = Date.now(); if (skipEnt) return;
      write([].slice.call(el.querySelectorAll('.wd-title wd-w')), 170, 0, 18);
      write([].slice.call(el.querySelectorAll('.wd-lead wd-w')), 130, 500, 14);
      el.classList.remove('pre-entH');
    }
    function entranceA(){        /* shells pop in one by one, then the hint, then a single gentle wave */
      if (skipEnt) return;
      eachShell(function(sh, i){
        cancelAnims(sh);
        run(sh, [{ opacity: 0, transform: 'scale(.85)' }, { opacity: 1, transform: 'scale(1.05)', offset: .6 }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 560, delay: i * 130, easing: 'cubic-bezier(.3,.9,.4,1)', fill: 'both' }, function(){ cancelAnims(sh); }, false);
      });
      el.classList.remove('pre-entA');
      setTimeout(function(){ if (hint) hint.classList.add('wd-show'); }, 700);
      setTimeout(function(){
        eachShell(function(sh, i){
          setTimeout(function(){
            if (skipEnt || (sh._anims && sh._anims.length)) return;
            run(sh, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-8px,0)', offset: .4 }, { transform: 'translate3d(0,0,0)' }],
              { duration: 560, easing: 'cubic-bezier(.4,0,.3,1)' }, function(){ cancelAnims(sh); }, false);
          }, i * 120);
        });
      }, 1500);
    }
    function entranceB(){        /* copy writes on word by word, the picture rises and zooms in, swatches pop last */
      if (skipEnt) return;
      var p = panels[cur], lay = layers[cur], ws = wordsOf(p.querySelector('.wd-copy'));
      write(ws, Math.min(70, 700 / Math.max(1, ws.length)), 0, 14);
      cancelAnims(lay);
      run(lay, [{ opacity: 0, transform: 'translate3d(0,28px,0) scale(1.08)' }, { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }],
        { duration: 1100, delay: 200, easing: EASE, fill: 'both' }, function(){ cancelAnims(lay); }, false);
      pop(p, 1200);
      el.classList.remove('pre-entB', 'pre-pop');
      setTimeout(function(){ entDone = true; }, 3200);
    }
    /* idle life: every ~7 s, only while the section is on screen and the page is visible and nothing else is moving,
       the swatches lift one after another (ends at zero; the shell glint is left to taps only) */
    function idle(){
      if (!inView || document.hidden || busy || !entDone) return;
      [].slice.call(panels[cur].querySelectorAll('.wd-sw b')).forEach(function(b, i){
        cancelAnims(b);
        run(b, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-3px,0)', offset: .45 }, { transform: 'translate3d(0,0,0)' }],
          { duration: 900, delay: 350 + i * 110, easing: 'ease-in-out' }, function(){ cancelAnims(b); }, false);
      });
    }

    var popped = false, enteredA = false;
    if (rm){ preloadSoon(); }
    else {
      el.classList.add('wd-anim', 'pre-entH', 'pre-entA', 'pre-entB', 'pre-pop');
      if (!('IntersectionObserver' in window)){ preload(); el.classList.remove('pre-entH', 'pre-entA', 'pre-entB', 'pre-pop'); }
      else {
        new IntersectionObserver(function(es, ob){
          if (es.some(function(x){ return x.isIntersecting; })){ preload(); ob.disconnect(); }
        }, { rootMargin: '150% 0px 150% 0px' }).observe(el);
        new IntersectionObserver(function(es){ inView = es.some(function(x){ return x.isIntersecting; }); }, { threshold: 0 }).observe(el);
        new IntersectionObserver(function(es, ob){
          if (enteredA || !es.some(function(x){ return x.isIntersecting; })) return;
          enteredA = true; ob.disconnect(); gate(1100, entranceA);
        }, { threshold: .6 }).observe(tabsRow);
        new IntersectionObserver(function(es, ob){
          if (popped || !es.some(function(x){ return x.isIntersecting; })) return;
          popped = true; ob.disconnect(); preload();
          guard(loadLayer(0), 700).then(function(){ gate(1800, entranceB); });
        }, { threshold: .2 }).observe(el.querySelector('.wd-panels'));
        new IntersectionObserver(function(es, ob){
          if (!es.some(function(x){ return x.isIntersecting; })) return;
          ob.disconnect(); entranceH();
        }, { threshold: .3 }).observe(el.querySelector('.wd-head'));
        idleT = setInterval(idle, 7000);
      }
    }
    function preloadSoon(){
      if ('IntersectionObserver' in window)
        new IntersectionObserver(function(es, ob){ if (es.some(function(x){ return x.isIntersecting; })){ preload(); ob.disconnect(); } }, { rootMargin: '150% 0px 150% 0px' }).observe(el);
      else preload();
    }
  }

  VWS.register('wardrobe', { mount: mount, onOpen: onOpen });
})();

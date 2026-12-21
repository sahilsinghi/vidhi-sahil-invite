/* scrollfx: scroll-linked horizontal motion for [data-sfx] elements (see scrollfx.css and docs/progress/scrollfx.md).
   - Starts only after the invitation is opened (VWS.onOpen). Off under reduced motion (media query, html.rm, ?rm=1): elements sit in their final state.
   - Path A (Chrome, Firefox, ...): CSS animation-timeline: view(); this file only validates targets and flips html.sfx-css.
   - Path B (iOS Safari): one passive scroll listener + one rAF loop; only elements an IntersectionObserver reports as near the viewport are processed;
     geometry is read for all of them first, then the --sfx-p variables are written (no layout thrash). ?sfx=js forces path B, ?sfx=off disables.
   Only translate / scale / clip-path are animated, never transform. */
(function(){
  'use strict';
  var html = document.documentElement, q = location.search;
  var info = window.__sfxInfo = { mode: 'idle', count: 0, skipped: [] };
  if (/[?&]sfx=off/.test(q)) { info.mode = 'off'; return; }

  // Elements that live in generated markup we may not edit (Celebrations is owned elsewhere): tag them here.
  var AUTO = [['#celebrations .cel-head', 'slide-l']];
  // property each effect animates (to detect conflicts) and its progress range [start, end]
  var PROP = { 'slide-l': 'translate', 'slide-r': 'translate', 'drift': 'translate', 'drift-r': 'translate', 'grow': 'scale', 'wipe': 'clip-path', 'wipe-r': 'clip-path' };
  var RANGE = { 'slide-l': ['c', 0, .35], 'slide-r': ['c', 0, .35], 'drift': ['c', 0, 1], 'drift-r': ['c', 0, 1], 'grow': ['c', 0, .35], 'wipe': ['e', 0, .85], 'wipe-r': ['e', 0, .85] };

  var items = [], near = [], pending = [], io = null, dirty = false, queued = false, vh = innerHeight, started = false;

  function rm(){ return window.VWS ? VWS.reducedMotion() : /[?&]rm=/.test(q); }

  function collect(){
    AUTO.forEach(function(a){ var e = document.querySelector(a[0]); if (e && !e.hasAttribute('data-sfx')) e.setAttribute('data-sfx', a[1]); });
    items = []; info.skipped = [];
    [].slice.call(document.querySelectorAll('[data-sfx]')).forEach(function(el){
      var kind = (el.getAttribute('data-sfx') || '').trim(), why = '';
      if (!RANGE[kind]) why = 'unknown effect';
      else if (el.closest('[data-parallax],#countdown,.cel-car')) why = 'inside parallax / countdown / celebrations cards';
      else {
        var cs = getComputedStyle(el), prop = PROP[kind];
        if (cs.animationName && cs.animationName !== 'none') why = 'has its own animation';
        else if (prop === 'translate' && cs.translate !== 'none' && cs.translate !== '0px') why = 'already uses translate';
        else if (prop === 'scale' && cs.scale !== 'none') why = 'already uses scale';
        else if (prop === 'clip-path' && cs.clipPath !== 'none') why = 'already uses clip-path';
      }
      if (why) { el.setAttribute('data-sfx-skip', why); info.skipped.push((el.className || el.tagName) + ': ' + why); }
      else { el.removeAttribute('data-sfx-skip'); items.push({ el: el, kind: kind, r: RANGE[kind], p: -1, near: false }); }
    });
    info.count = items.length;
  }

  /* ---- path B ---- */
  function progress(it, top, h){
    var r = it.r, raw = r[0] === 'c' ? (vh - top) / (vh + h) : (vh - top) / (h || 1);
    var p = (raw - r[1]) / (r[2] - r[1]);
    return p < 0 ? 0 : p > 1 ? 1 : p;
  }
  function frame(){
    queued = false;
    if (!dirty) return; dirty = false;
    var work = near.concat(pending); pending = [];
    var rects = work.map(function(it){ return it.el.getBoundingClientRect(); });   // batch read
    for (var i = 0; i < work.length; i++){                                          // batch write
      var it = work[i], p = Math.round(progress(it, rects[i].top, rects[i].height) * 1000) / 1000;
      if (p !== it.p){ it.p = p; it.el.style.setProperty('--sfx-p', p); }
    }
  }
  function kick(){ dirty = true; if (!queued){ queued = true; requestAnimationFrame(frame); } }
  function onIO(es){
    es.forEach(function(e){
      var it = e.target.__sfx; if (!it) return;
      it.near = e.isIntersecting;
      if (it.near){ if (near.indexOf(it) < 0) near.push(it); }
      else { var k = near.indexOf(it); if (k >= 0) near.splice(k, 1); pending.push(it); }  // one last write so it rests at 0 or 1
    });
    kick();
  }
  function startJs(){
    info.mode = 'js'; html.classList.add('sfx-js');
    vh = innerHeight;
    io = new IntersectionObserver(onIO, { rootMargin: '25% 0px 25% 0px' });
    items.forEach(function(it){ it.el.__sfx = it; io.observe(it.el); });
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', onResize);
    addEventListener('orientationchange', onResize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(kick);
    addEventListener('load', kick);
    kick();
  }
  function onResize(){ vh = innerHeight; kick(); }

  function stop(){
    if (!started) return; started = false;
    html.classList.remove('sfx-css', 'sfx-js');
    if (io) { io.disconnect(); io = null; }
    removeEventListener('scroll', kick); removeEventListener('resize', onResize); removeEventListener('orientationchange', onResize);
    items.forEach(function(it){ it.el.style.removeProperty('--sfx-p'); it.el.__sfx = null; });
    near = []; pending = []; info.mode = 'off-rm';
  }

  function start(){
    if (started || rm()) { if (rm()) info.mode = 'rm'; return; }
    collect();
    started = true;
    var native = window.CSS && CSS.supports && CSS.supports('animation-timeline: view()') && !/[?&]sfx=js/.test(q);
    if (native) { info.mode = 'css'; html.classList.add('sfx-css'); }
    else if ('IntersectionObserver' in window) startJs();
    else { started = false; info.mode = 'unsupported'; }
    if (window.matchMedia) {
      var mq = matchMedia('(prefers-reduced-motion: reduce)');
      var h = function(e){ if (e.matches) stop(); };
      if (mq.addEventListener) mq.addEventListener('change', h); else if (mq.addListener) mq.addListener(h);
    }
  }

  function go(){ if (window.VWS) VWS.onOpen(start); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

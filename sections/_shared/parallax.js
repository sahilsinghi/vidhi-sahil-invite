/* Very subtle scroll parallax for decorative watercolour art only.
   Usage: <div data-parallax="0.08"> (factor ~0.04-0.12). translateY = (elementCentre - viewportCentre) * factor, clamped to +-24px.
   Put it on a WRAPPER of the art, never on text, the pin, the resort picture or anything tappable, and never on an element that
   already owns a transform animation. transform only; one rAF per frame, driven by a passive scroll flag; offsets measured once
   (and again on resize / load / fonts / body resize); only on-screen elements are processed; off under reduced motion. */
(function(){
  var MAX = 24, items = [], lastSig = '', dirty = false, ticking = false, vh = innerHeight, io = null, ro = null, mt = 0;
  function rm(){ return /[?&]rm=/.test(location.search) || document.documentElement.classList.contains('rm') || (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); }
  // An item = one or more elements that move as one rigid piece (same data-parallax-group share the first member's centre and factor,
  // so art that continues across a section join never tears).
  function clear(){ items.forEach(function(it){ it.ty = 0; it.els.forEach(function(e){ e.style.transform = ''; }); }); }
  function measure(){
    vh = innerHeight;
    if (rm()){ clear(); return; }
    var sy = window.pageYOffset || 0;
    items.forEach(function(it){
      var r = it.els[0].getBoundingClientRect();
      it.cy = r.top + sy + r.height / 2 - it.ty;     // untransformed page centre
    });
    dirty = true; kick();
  }
  function collect(){
    var list = [].slice.call(document.querySelectorAll('[data-parallax]'));
    var sig = list.length + ':' + list.map(function(e){ return e.__pxs ? 1 : 0; }).join('');
    if (sig === lastSig && list.every(function(e){ return e.__px; })) return;
    lastSig = sig;
    items.forEach(function(it){ it.els.forEach(function(e){ io.unobserve(e); e.__px = null; e.__pxv = false; e.style.transform = ''; }); });
    items = []; var groups = {};
    list.forEach(function(e){
      var g = e.getAttribute('data-parallax-group'), it = g && groups[g];
      if (!it){ it = { els: [], f: parseFloat(e.getAttribute('data-parallax')) || 0.06, cy: 0, ty: 0, n: 0 }; items.push(it); if (g) groups[g] = it; }
      it.els.push(e); e.__px = it; e.__pxs = 1; io.observe(e);
    });
  }
  function frame(){
    ticking = false;
    if (!dirty) return;
    dirty = false;
    if (rm()) { clear(); return; }
    var mid = (window.pageYOffset || 0) + vh / 2;     // scrollY read once per frame
    items.forEach(function(it){
      if (!it.n) return;                               // not on screen: skip
      var ty = (it.cy - mid) * it.f;
      ty = ty > MAX ? MAX : ty < -MAX ? -MAX : Math.round(ty * 10) / 10;
      if (ty !== it.ty){ it.ty = ty; var t = 'translate3d(0,' + ty + 'px,0)'; for (var i = 0; i < it.els.length; i++) it.els[i].style.transform = t; }
    });
  }
  function kick(){ if (!ticking){ ticking = true; requestAnimationFrame(frame); } }
  function onScroll(){ dirty = true; kick(); }
  function refresh(){ collect(); measure(); }
  function init(){
    if (!('IntersectionObserver' in window)) return;
    io = new IntersectionObserver(function(es){
      es.forEach(function(e){ var it = e.target.__px; if (!it) return; var was = !!e.target.__pxv; e.target.__pxv = e.isIntersecting; if (e.isIntersecting !== was) it.n += e.isIntersecting ? 1 : -1; });
      dirty = true; kick();
    }, { rootMargin: '120px 0px' });
    refresh();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', refresh);
    addEventListener('load', refresh);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    if (window.ResizeObserver) { ro = new ResizeObserver(function(){ clearTimeout(mt); mt = setTimeout(refresh, 60); }); ro.observe(document.body); }
    document.addEventListener('vws:section', function(){ setTimeout(refresh, 50); });
    setTimeout(refresh, 1500); setTimeout(refresh, 4000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

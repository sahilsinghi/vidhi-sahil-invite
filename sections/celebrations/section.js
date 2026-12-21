/* The Celebrations: heading block + swipe carousel of four event cards.
   Registers with VWS (sections/_shared/shared.js). All text is real HTML.
   Native scroll-snap does the swiping; JS only syncs dots, arrows, ARIA, lazy loading and a gentle parallax. */
(function () {
  'use strict';

  var BASE = (function () {
    // art lives next to this script: sections/celebrations/assets/
    var s = document.currentScript;
    if (s && s.src) return s.src.replace(/section\.js(\?.*)?$/, '');
    return 'sections/celebrations/';
  })();

  // Words come from docs/build-plan.md section 1.1 and the section 8 decisions.
  // `todo` keys mark anything the client has not confirmed.
  // venueHidden: true = the venue is not confirmed yet; the line stays in the markup (with its data-todo) but is hidden. Delete the flag to show it.
  var EVENTS = [
    { id: 'bhaat', mon: 'JAN', day: '27', dow: 'WED', title: 'Bhaat',
      tag: 'The promise made with a full heart.',
      time: 'Bhaat followed by Mehendi 11:00 am onwards',
      venue: 'Venue', venueTodo: 'venue-bhaat', venueHidden: true,
      meal: 'Followed by dinner', mealTodo: 'bhaat-meal' },
    { id: 'sangeet', mon: 'JAN', day: '27', dow: 'WED', title: 'Sangeet',
      tag: 'The promise made with a full heart.',
      time: '7:00 pm onwards',
      venue: 'Venue', venueTodo: 'venue-sangeet', venueHidden: true,
      meal: 'Followed by dinner' },
    { id: 'haldi', mon: 'JAN', day: '28', dow: 'THUR', title: 'Haldi',
      tag: 'The promise made with a full heart.',
      time: '10:00 am onwards',
      venue: 'Venue', venueTodo: 'venue-haldi', venueHidden: true,
      meal: 'Followed by lunch' },
    { id: 'wedding', mon: 'JAN', day: '28', dow: 'THUR', title: 'Amrit Milan',
      tag: 'Two souls unite in a sacred promise of everlasting love.',
      time: '5:00 pm onwards',
      venue: 'Beach Lawn', venueTodo: 'venue-wedding-confirm',
      meal: 'Followed by dinner' }
  ];
  var N = EVENTS.length;

  var CHEV_L = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M15 4.5 7.5 12l7.5 7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CHEV_R = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="m9 4.5 7.5 7.5L9 19.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function todo(key, html) { return key ? '<span data-todo="' + key + '">' + html + '</span>' : html; }

  // write-on: each word is its own span (real text stays in the DOM); --s is its step in the card's sequence
  function words(txt, c) {
    return esc(txt).split(' ').map(function (w) { return '<span class="cel-rise cel-w" style="--s:' + (c.n++) + '">' + w + '</span>'; }).join(' ');
  }
  function glintsHTML(id) {
    var h = '';
    if (id === 'haldi' || id === 'wedding') return h; // star glints only on Bhaat and Sangeet
    for (var g = 0; g < 16; g++) {
      var sz = 10 + Math.random() * 12;
      h += '<i class="cel-glint' + (g % 3 ? ' g' : '') + '" style="left:' + (3 + Math.random() * 92).toFixed(1) + '%;top:' + (2 + Math.random() * 58).toFixed(1) + '%;width:' + sz.toFixed(1) + 'px;height:' + sz.toFixed(1) + 'px"></i>';
    }
    return h;
  }
  function cardHTML(e, i) {
    var c = { n: 0 };
    var sDate = c.n++;
    var tTitle = words(e.title, c), tTag = words(e.tag, c);
    var sOrn = c.n++;
    var tTime = words(e.time, c), sVenue = c.n++, tMeal = words(e.meal, c);
    return '' +
      '<article class="cel-card" data-ev="' + e.id + '" data-charm="' + e.id + '" role="group" aria-roledescription="slide" aria-label="' + (i + 1) + ' of ' + N + ': ' + esc(e.title) + '">' +
        '<div class="cel-slide"><div class="cel-inner">' +
        '<div class="cel-art"><div class="cel-pan"><div class="cel-kb"><img class="cel-img" alt="" width="1080" height="1280" decoding="async" data-src="' + BASE + 'assets/ev_' + e.id + '.webp"></div></div><div class="cel-fx" aria-hidden="true">' + glintsHTML(e.id) + '<i class="cel-sweep"></i></div></div>' +
        '<div class="cel-body">' +
          '<p class="cel-date cel-rise" style="--s:' + sDate + '"><span class="cel-mon">' + e.mon + '</span><span class="cel-bar" aria-hidden="true"></span><span class="cel-day">' + e.day + '</span><span class="cel-bar" aria-hidden="true"></span><span class="cel-dow">' + e.dow + '</span></p>' +
          '<h3 class="cel-title" data-todo="event-title-font">' + tTitle + '</h3>' +
          '<p class="cel-tag">' + tTag + '</p>' +
          '<img class="cel-orn cel-rise" style="--s:' + sOrn + '" src="' + BASE + 'assets/orn_floral.webp" alt="" width="97" height="47" decoding="async">' +
          '<p class="cel-time">' + todo(e.timeTodo, tTime) + '</p>' +
          '<p class="cel-venue cel-rise" style="--s:' + sVenue + '"' + (e.venueHidden ? ' hidden' : '') + '>' + todo(e.venueTodo, esc(e.venue)) + '</p>' +
          '<p class="cel-meal"><em>' + todo(e.mealTodo, tMeal) + '</em></p>' +
        '</div>' +
      '</div></div></article>';
  }

  function mount(el) {
    var dots = '';
    EVENTS.forEach(function (e, i) {
      dots += '<button type="button" class="cel-dot" aria-label="' + esc(e.title) + ', ' + (i + 1) + ' of ' + N + '"><span></span></button>';
    });
    el.innerHTML =
      '<div class="cel" data-ev="bhaat">' +
        '<div class="cel-seam" aria-hidden="true"></div>' +
        '<header class="cel-head" data-reveal>' +
          '<h2 class="cel-h">The Celebrations</h2>' +
          '<p class="cel-sub">Four gatherings by the sea,<br> to celebrate love, family and forever.</p>' +
        '</header>' +
        '<div class="cel-car" role="region" aria-roledescription="carousel" aria-label="The Celebrations" data-reveal>' +
          '<div class="cel-track" tabindex="0">' + EVENTS.map(cardHTML).join('') + '</div>' +
          '<button type="button" class="cel-arrow cel-prev" aria-label="Previous celebration">' + CHEV_L + '</button>' +
          '<button type="button" class="cel-arrow cel-next" aria-label="Next celebration">' + CHEV_R + '</button>' +
          '<div class="cel-ctl">' +
            '<div class="cel-dots">' + dots + '</div>' +
            '<p class="cel-count" aria-hidden="true"><span class="cel-n">1</span> / ' + N + '</p>' +
          '</div>' +
          '<div class="cel-hint">' +
            '<span class="cel-hint-row" aria-hidden="true">' +
              '<svg class="cel-hand" viewBox="0 0 32 32" width="30" height="30" focusable="false"><path d="M12 15.5V7.2a1.7 1.7 0 0 1 3.4 0v6.3m0-1.2a1.7 1.7 0 0 1 3.4 0v1.4m0-.7a1.7 1.7 0 0 1 3.3 0v1.4m0-.5a1.6 1.6 0 0 1 3.2.3v6.3c0 4-2.6 7-6.6 7h-1.7c-2.4 0-3.9-.9-5.2-2.7l-4.2-5.7a1.7 1.7 0 0 1 2.6-2.2l2.4 2.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
              '<span class="cel-hint-trail"><i></i><i></i><i></i></span>' +
            '</span>' +
            '<span class="cel-hint-txt"><span class="cel-t-touch">Swipe to see all four celebrations</span><span class="cel-t-mouse">Swipe or use the arrows to see all four celebrations</span></span>' +
          '</div>' +
          '<p class="cel-live sr-only" aria-live="polite" aria-atomic="true"></p>' +
        '</div>' +
      '</div>';
    el.__cel = wire(el);
  }

  function wire(root) {
    var car = root.querySelector('.cel-car');
    var track = root.querySelector('.cel-track');
    var cards = [].slice.call(root.querySelectorAll('.cel-card'));
    var imgs = cards.map(function (c) { return c.querySelector('.cel-img'); });
    var dots = [].slice.call(root.querySelectorAll('.cel-dot'));
    var prev = root.querySelector('.cel-prev');
    var next = root.querySelector('.cel-next');
    var num = root.querySelector('.cel-n');
    var live = root.querySelector('.cel-live');
    var cel = root.querySelector('.cel');
    var hint = root.querySelector('.cel-hint');
    var slides = [].slice.call(root.querySelectorAll('.cel-slide'));
    var idx = 0, lock = null, lockT = 0, raf = 0, ready = false, started = false;
    var touched = false, peeked = false, animOn = false, inView = false, introDone0 = false;
    var life = [], outA = [];
    var canAnim = !!(document.documentElement.animate);
    function q(k, s) { return cards[k].querySelector(s); }

    // always-on life for the active card only: Ken Burns, twinkling glints, a light sweep. Created once per card, paused when idle.
    function buildLife(k) {
      var L = [];
      L.push(q(k, '.cel-kb').animate([
        { transform: 'scale(1) translate3d(0,0,0)' },
        { transform: 'scale(1.10) translate3d(-3%,-2%,0)' }
      ], { duration: 10000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
      [].slice.call(cards[k].querySelectorAll('.cel-glint')).forEach(function (g) {
        var d = 1500 + Math.random() * 1800;
        L.push(g.animate([
          { opacity: 0, transform: 'scale(.2) rotate(0deg)' },
          { opacity: 1, transform: 'scale(1.15) rotate(45deg)', offset: .5 },
          { opacity: 0, transform: 'scale(.2) rotate(90deg)' }
        ], { duration: d, delay: Math.random() * 2500, endDelay: Math.random() * 1500, iterations: Infinity, easing: 'ease-in-out' }));
      });
      L.push(q(k, '.cel-sweep').animate([
        { transform: 'translate3d(-390%,0,0) skewX(-18deg)', opacity: 0 },
        { transform: 'translate3d(-180%,0,0) skewX(-18deg)', opacity: 1, offset: .04 },
        { transform: 'translate3d(780%,0,0) skewX(-18deg)', opacity: 1, offset: .26 },
        { transform: 'translate3d(840%,0,0) skewX(-18deg)', opacity: 0, offset: .28 },
        { transform: 'translate3d(840%,0,0) skewX(-18deg)', opacity: 0 }
      ], { duration: 6000, delay: 1200, iterations: Infinity, easing: 'linear' }));
      return L;
    }
    function syncLife() {
      var on = animOn && inView && canAnim && !isRM();
      for (var k = 0; k < N; k++) {
        var want = on && k === idx;
        if (want && !life[k]) life[k] = buildLife(k);
        if (life[k]) life[k].forEach(function (a) { if (want) { if (a.playState !== 'running') a.play(); } else if (a.playState === 'running') a.pause(); });
      }
      // WebGL life inside the picture (fx/celfx/celfx.js): only the active, on-screen card; plain <img> if anything fails
      var F = window.CelFx;
      if (F) {
        var id = EVENTS[idx].id;
        if (on && F.has(id)) F.show(id, q(idx, '.cel-kb')); else if (on) F.hide(); else F.pause();
      }
    }
    // the card-change entrance: picture zooms 1.18 -> 1 with a parallax slide, lines rise in a stagger, the old picture sinks back
    function enter(k, dir, from) {
      if (!animOn || !canAnim || isRM()) return;
      if (outA[k]) { outA[k].forEach(function (a) { a.cancel(); }); outA[k] = null; }
      var ez = 'cubic-bezier(.2,.7,.2,1)';
      q(k, '.cel-img').animate([{ scale: 1.18 }, { scale: 1 }], { duration: 1300, easing: 'cubic-bezier(.16,.8,.3,1)', fill: 'backwards' });
      q(k, '.cel-pan').animate([{ transform: 'translate3d(' + (dir * 40) + 'px,0,0)' }, { transform: 'translate3d(0,0,0)' }], { duration: 1300, easing: ez, fill: 'backwards' });
      var rise = [].slice.call(cards[k].querySelectorAll('.cel-rise'));
      rise.forEach(function (el) {
        var s = +el.style.getPropertyValue('--s') || 0;
        el.animate([{ opacity: 0, transform: 'translate3d(0,36px,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
          { duration: 650, delay: 120 + Math.min(s * 90, 1500), easing: ez, fill: 'backwards' });
      });
      // the plain-text lines (tagline, time, meal) are wrapped in <p>/<em>: their words rise via .cel-w; the paragraph itself stays put
      if (from != null && from !== k && cards[from]) {
        outA[from] = [
          q(from, '.cel-pan').animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.9)', opacity: .45 }], { duration: 700, easing: 'ease-out', fill: 'forwards' })
        ];
      }
    }

    // first real interaction (swipe, arrow, dot, key): the hint and the breathing arrows go away for good
    function interacted() {
      if (touched) return;
      touched = true;
      cel.classList.add('cel-touched');
      cel.classList.remove('cel-hinting');
      if (hint) hint.classList.add('is-gone');
    }

    function isRM() {
      var V = window.VWS || {};
      var v = V.reducedMotion != null ? V.reducedMotion : V.rm;
      if (typeof v === 'function') v = v.call(V);
      return !!v || document.documentElement.classList.contains('rm') ||
        (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function loadCard(i) {
      var im = imgs[i];
      if (!im || !im.dataset.src) return;
      im.src = im.dataset.src; im.removeAttribute('data-src');
      // decode off-screen first, so the fade-in (and the swipe that follows) never waits on a decode
      im.addEventListener('load', function () { var show = function () { im.classList.add('is-in'); }; if (im.decode) im.decode().then(show, show); else show(); }, { once: true });
      im.addEventListener('error', function () { im.classList.add('is-in'); }, { once: true });
    }
    function loadAround(i) { [i, i + 1, i - 1, i + 2].forEach(function (k) { if (k >= 0 && k < N) loadCard(k); }); }

    function setState(i, announce) {
      if (i === idx && ready) return;
      var was = idx, wasReady = ready;
      idx = i; ready = true;
      cards.forEach(function (c, k) {
        c.classList.toggle('is-active', k === i);
        if (k === i) { c.removeAttribute('inert'); c.removeAttribute('aria-hidden'); }
        else { c.setAttribute('inert', ''); c.setAttribute('aria-hidden', 'true'); }
      });
      dots.forEach(function (d, k) {
        if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current');
      });
      var ae = document.activeElement;
      prev.setAttribute('aria-disabled', i === 0 ? 'true' : 'false'); prev.tabIndex = i === 0 ? -1 : 0;
      next.setAttribute('aria-disabled', i === N - 1 ? 'true' : 'false'); next.tabIndex = i === N - 1 ? -1 : 0;
      // an arrow that fades out must not keep keyboard focus: hand it to the other arrow
      if (ae === prev && i === 0) next.focus({ preventScroll: true });
      else if (ae === next && i === N - 1) prev.focus({ preventScroll: true });
      num.textContent = i + 1;
      cel.setAttribute('data-ev', EVENTS[i].id);
      if (announce) live.textContent = EVENTS[i].title + ', ' + (i + 1) + ' of ' + N;
      if (started) loadAround(i);
      if (wasReady && started) { if (inView || !('IntersectionObserver' in window)) enter(i, i > was ? 1 : -1, was); }
      syncLife();
      root.dispatchEvent(new CustomEvent('vws:card', { bubbles: true, detail: { id: EVENTS[i].id, index: i } }));
    }

    function frame() {
      raf = 0;
      var w = track.clientWidth || 1, sl = track.scrollLeft;
      var i = Math.max(0, Math.min(N - 1, Math.round(sl / w)));
      if (sl > 2 && !touched && started) interacted();
      if (lock !== null) { if (i === lock) { lock = null; } else { i = idx; } }
      if (i !== idx) setState(i, started);
      if (!isRM()) {
        for (var k = 0; k < N; k++) {
          var p = k - sl / w;                       // -1..1 while a card is on screen
          if (p > -1.05 && p < 1.05) imgs[k].style.transform = 'translate3d(' + (-p * 8).toFixed(2) + '%,0,0)';
        }
      }
    }
    function onScroll() { if (!raf) raf = requestAnimationFrame(frame); }

    function goTo(i, announceAlways) {
      i = Math.max(0, Math.min(N - 1, i));
      if (i === idx && Math.abs(track.scrollLeft - i * track.clientWidth) < 2) return;
      started = true; loadAround(i); interacted();
      lock = i; clearTimeout(lockT); lockT = setTimeout(function () { lock = null; onScroll(); }, 900);
      setState(i, true);
      track.scrollTo({ left: i * track.clientWidth, behavior: isRM() ? 'auto' : 'smooth' });
    }

    track.addEventListener('scroll', onScroll, { passive: true });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { goTo(k); }); });
    prev.addEventListener('click', function () { if (prev.getAttribute('aria-disabled') !== 'true') goTo(idx - 1); });
    next.addEventListener('click', function () { if (next.getAttribute('aria-disabled') !== 'true') goTo(idx + 1); });
    car.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var t = null;
      if (e.key === 'ArrowLeft') t = idx - 1;
      else if (e.key === 'ArrowRight') t = idx + 1;
      else if (e.key === 'Home') t = 0;
      else if (e.key === 'End') t = N - 1;
      if (t === null) return;
      e.preventDefault(); goTo(t);
    });
    if (window.ResizeObserver) {
      var lastW = 0;
      new ResizeObserver(function () {
        var w = track.clientWidth;
        if (w && w !== lastW) { lastW = w; track.scrollLeft = idx * w; onScroll(); }
      }).observe(track);
    }

    setState(0, false);
    cards.forEach(function (c, k) { if (k) { c.setAttribute('inert', ''); c.setAttribute('aria-hidden', 'true'); } });

    return {
      open: function () {
        // called once the opening has finished: start loading, then (once) hint at swiping
        started = true; loadAround(idx); onScroll();
        var rm = isRM();
        if (!rm) { animOn = true; cel.classList.add('cel-anim'); }
        if (!('IntersectionObserver' in window)) { cel.classList.add('in-view'); inView = true; enter(idx, 1, null); syncLife(); return; }
        // one observer: loops run only while the carousel is on screen; the peek fires once at ~half visible
        var io = new IntersectionObserver(function (en) {
          var e = en[en.length - 1], r = e.intersectionRatio;
          cel.classList.toggle('in-view', r >= 0.12);
          inView = r >= 0.12;
          if (inView && !introDone0) { introDone0 = true; enter(idx, 1, null); }
          syncLife();
          if (!rm && !touched) cel.classList.toggle('cel-hinting', r >= 0.12);
          if (!peeked && r >= 0.5 && !rm && !touched) { peeked = true; setTimeout(peek, 900); }
        }, { threshold: [0, 0.12, 0.5] });
        io.observe(car);
      }
    };

    // a one-time peek: the slides drift ~22% toward card 2 and ease back. Transform on an inner wrapper only,
    // so scroll-snap and scrollLeft are never touched.
    function peek() {
      if (touched || isRM() || idx !== 0 || !slides[0].animate) return;
      var d = -Math.round(track.clientWidth * 0.25);
      var anims = slides.map(function (el) {
        return el.animate([
          { transform: 'translate3d(0,0,0)' },
          { transform: 'translate3d(' + d + 'px,0,0)', offset: 0.36, easing: 'cubic-bezier(.4,0,.2,1)' },
          { transform: 'translate3d(' + d + 'px,0,0)', offset: 0.56 },
          { transform: 'translate3d(0,0,0)' }
        ], { duration: 2400, easing: 'cubic-bezier(.45,0,.2,1)' });
      });
      var cancel = function () { anims.forEach(function (a) { a.cancel(); }); };
      track.addEventListener('touchstart', cancel, { once: true, passive: true });
      track.addEventListener('pointerdown', cancel, { once: true, passive: true });
    }
  }

  function register() {
    window.VWS.register('celebrations', {
      mount: mount,
      onOpen: function () {
        var el = document.getElementById('celebrations');
        if (el && el.__cel) el.__cel.open();
      }
    });
  }
  if (window.VWS && window.VWS.register) register();
  else document.addEventListener('DOMContentLoaded', register);
})();

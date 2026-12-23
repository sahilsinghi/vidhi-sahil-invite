/* Sign-off and Kindly RSVP contact block (client's full-page design). Mounts into <section id="rsvp">.
   Real HTML text only, every line centred. */
(function(){
  // data-todo: confirm RSVP contact. The name and number live ONLY here, in one place.
  var CONTACT = {
    name: 'Jaipurya Events',
    phone: '9500944073',            // as shown
    tel: '+919500944073'            // dialled (assumes India +91; confirm)
  };

  // letters become inline spans so they can rise in turn; the text itself is unchanged (spaces stay real spaces)
  function letters(t){
    return t.split('').map(function (c) { return c === ' ' ? ' ' : '<span>' + c + '</span>'; }).join('');
  }

  function mount(el){
    el.classList.add('rsvp-sec');
    el.innerHTML =
      '<div class="rsvp-art" aria-hidden="true" data-reveal="fade" style="--rt:1.6s"></div>' +
      '<div class="rsvp-in">' +
        '<p class="rsvp-line" data-reveal="words" style="--rd:.1s">We can\'t wait to celebrate by the sea!</p>' +
        '<p class="rsvp-love" data-reveal style="--rd:.5s">With love,</p>' +
        '<p class="rsvp-fam" data-reveal="words" style="--rd:.7s">Agarwal &amp; Sawlani Families</p>' +
        '<div class="rsvp-wavew" aria-hidden="true" data-parallax="0.02" data-sfx="grow"><div class="rsvp-wave" data-reveal="fade" style="--rd:1.1s;--rt:1.8s"><canvas class="rsvp-breeze"></canvas></div></div>' +
        '<h2 class="rsvp-h" data-reveal="stagger" style="--rd:1.2s">' + letters('Kindly RSVP') + '</h2>' +
        '<div class="rsvp-contact" data-todo="confirm RSVP contact" data-reveal style="--rd:1.6s">' +
          '<p class="rsvp-name">' + CONTACT.name + '</p>' +
          '<p class="rsvp-num"><a href="tel:' + CONTACT.tel + '" aria-label="Call ' + CONTACT.name + ' on ' + CONTACT.phone + '">' + '<span class="rsvp-ph">' + CONTACT.phone + '</span></a></p>' +
        '</div>' +
      '</div>';
    breeze(el.querySelector('.rsvp-wave'));
  }

  /* Breeze: a soft resting wave (the design's stroke) with thin blue gust lines that swoosh over it (draw on from the head, then the tail retracts).
     Under reduced motion only the resting wave is painted. One small 2D canvas, drawn only while on screen and the tab is visible; no libraries. */
  function breeze(box) {
    var cv = box && box.querySelector('canvas');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = 1;
    var rm = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
             /[?&]rm\b/.test(location.search) || document.documentElement.classList.contains('rm');
    var streaks = [], clock = 0, nextGust = 0.12, last = 0, raf = 0, onScreen = false;
    var R = Math.random;
    function rr(a, b) { return a + (b - a) * R(); }

    function size() {
      var r = cv.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // a streak is a quadratic curve a->c->b; [t0,t1] of it is visible
    function make(cx, cy, len, ang, bow, delay, d1, d2) {
      var dx = Math.cos(ang), dy = Math.sin(ang);
      return { ax: cx - dx * len / 2, ay: cy - dy * len / 2, bx: cx + dx * len / 2, by: cy + dy * len / 2,
               qx: cx - dy * bow * len, qy: cy + dx * bow * len, len: len, age: -delay, d1: d1, d2: d2, hold: rr(.02, .1) };
    }
    function gust() {
      var n = R() < .4 ? 1 : (R() < .6 ? 2 : 3), room = 3 - streaks.length;
      if (room < n) n = room;
      if (n < 1) return false;
      var len = rr(.55, .8) * W, cx = rr(.47, .53) * W, cy = rr(.42, .58) * H,
          ang = rr(-.07, .01), bow = rr(.04, .09) * (R() < .8 ? 1 : -1),
          d1 = rr(.35, .6), d2 = rr(.3, .5);
      for (var i = 0; i < n; i++) {
        var off = (i - (n - 1) / 2) * rr(.1, .15) * H * 1.3;
        streaks.push(make(cx + rr(-.05, .05) * W + i * rr(.02, .05) * W, cy + off, len * rr(.7, 1.1), ang + rr(-.04, .04), bow * rr(.8, 1.2), i * rr(.05, .12), d1, d2));
      }
      return true;
    }
    function pt(s, k) {
      var u = 1 - k;
      if (s.c) return [0, 1].map(function (j) { return u * u * u * s.c[0][j] + 3 * u * u * k * s.c[1][j] + 3 * u * k * k * s.c[2][j] + k * k * k * s.c[3][j]; });
      return [u * u * s.ax + 2 * u * k * s.qx + k * k * s.bx, u * u * s.ay + 2 * u * k * s.qy + k * k * s.by];
    }
    // the resting wave: two tapered S-curves in canvas fractions [width px, alpha, four Bezier points]
    var WAVE = [[3.6, 1,  [.08, .68], [.36, .10], [.58, .84], [.90, .52]],
                [2.0, .6, [.14, .66], [.40, .40], [.66, .92], [.94, .50]]];
    function rest(alpha) {
      WAVE.forEach(function (v) {
        ctx.globalAlpha = alpha * v[1];
        paint({ c: v.slice(2).map(function (p) { return [p[0] * W, p[1] * H]; }), w: v[0] * W / 180 }, 0, 1);
      });
      ctx.globalAlpha = 1;
    }

    function paint(s, t0, t1) {
      if (t1 - t0 < .02) return;
      var N = 22, L = [], Rr = [], i, k, p, p2, nx, ny, d, w, mw = s.w || Math.max(2.4, Math.min(4.6, s.len * .032)) * (t1 - t0 > .5 ? 1 : .85);
      for (i = 0; i <= N; i++) {
        k = t0 + (t1 - t0) * i / N; p = pt(s, k); p2 = pt(s, Math.min(1, k + .01)); var p0 = pt(s, Math.max(0, k - .01));
        nx = -(p2[1] - p0[1]); ny = p2[0] - p0[0]; d = Math.sqrt(nx * nx + ny * ny) || 1; nx /= d; ny /= d;
        w = mw * Math.pow(Math.sin(Math.PI * i / N), .85) / 2;
        L.push([p[0] + nx * w, p[1] + ny * w]); Rr.push([p[0] - nx * w, p[1] - ny * w]);
      }
      ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
      for (i = 1; i <= N; i++) ctx.lineTo(L[i][0], L[i][1]);
      for (i = N; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(91,151,194,.9)'; ctx.fill();
      ctx.lineWidth = .7; ctx.strokeStyle = 'rgba(178,214,236,.85)'; ctx.stroke();
    }
    function ease(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return 1 - Math.pow(1 - x, 3); }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      rest(.55);
      streaks.forEach(function (s) {
        if (s.age < 0) return;
        var head = ease(s.age / s.d1), ts = s.age - s.d1 * .7 - s.hold, tail = ts > 0 ? Math.pow(Math.min(1, ts / s.d2), 1.6) : 0;
        paint(s, tail, head);
      });
    }
    function frame(now) {
      raf = 0;
      if (!onScreen || document.hidden) return;
      var dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
      if (!document.documentElement.classList.contains('paused')) {
        clock += dt;
        streaks.forEach(function (s) { s.age += dt; });
        streaks = streaks.filter(function (s) { return s.age < s.d1 * .7 + s.hold + s.d2 + .02; });
        if (clock >= nextGust && gust()) nextGust = clock + rr(.8, 1.8);
        else if (clock >= nextGust) nextGust = clock + .15;
      }
      draw();
      raf = requestAnimationFrame(frame);
    }
    function go() { if (!raf && onScreen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function still() {   // reduced motion: the resting wave alone
      size();
      ctx.clearRect(0, 0, W, H);
      rest(.9);
    }

    if (rm) { still(); if (window.ResizeObserver) new ResizeObserver(still).observe(cv); return; }
    size(); draw();
    if (window.ResizeObserver) new ResizeObserver(function () { size(); draw(); }).observe(cv);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { onScreen = en[en.length - 1].isIntersecting; if (onScreen) { if (!streaks.length && nextGust > clock + .25) nextGust = clock + .12; go(); } }).observe(box);
    } else { onScreen = true; go(); }
    document.addEventListener('visibilitychange', go);
    window.__rsvpBreeze = { streaks: function () { return streaks.length; } };
  }

  VWS.register('rsvp', { mount: mount });
})();

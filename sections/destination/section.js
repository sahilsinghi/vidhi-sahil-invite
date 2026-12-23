/* The Destination (+ closing artwork + footer credit). Mounts into <section id="destination">.
   Motion starts only in onOpen, only while on screen; pauses off screen and when the tab is hidden.
   The map-pin medallion box has id="dest-pin" (static box; only its inner picture floats): the charm thread mounts there later. */
(function(){
  var BASE = (function(){ var s = document.currentScript; return (s && s.src) ? s.src.replace(/section\.js(\?.*)?$/, '') : 'sections/destination/'; })();
  var MAPS = 'https://www.google.com/maps/dir/?api=1&amp;destination=InterContinental+Chennai+Mahabalipuram+Resort';
  // Dotted route: 106 dots at equal arc-length spacing along the curve traced over the designer's route
  // (tools/sections/destination/trace_route.py). Plate coordinates; the route SVG viewBox is "0 632 1080 410".
  var DOTS = [51.3, 1016.4, 63.1, 1007.8, 75.2, 999.8, 87.9, 992.5, 101.0, 986.1, 114.4, 980.8, 128.4, 976.5, 142.6, 973.8, 157.0, 972.8, 171.6, 973.6, 185.9, 976.0, 199.9, 979.6, 213.9, 984.0, 227.4, 988.9, 241.1, 994.2, 254.7, 999.3, 268.4, 1004.3, 282.2, 1008.8, 296.1, 1012.7, 310.4, 1015.9, 324.6, 1018.2, 339.1, 1019.4, 353.7, 1019.2, 368.1, 1017.8, 382.3, 1015.0, 396.5, 1011.4, 410.2, 1007.2, 424.1, 1002.7, 438.0, 998.4, 452.5, 996.7, 466.7, 999.6, 479.6, 1006.2, 492.1, 1013.7, 505.0, 1020.1, 518.5, 1025.6, 532.2, 1030.0, 546.3, 1033.3, 560.7, 1035.6, 575.2, 1036.9, 589.9, 1037.1, 604.4, 1036.3, 618.9, 1034.6, 633.1, 1032.0, 647.1, 1028.5, 661.0, 1024.0, 674.5, 1018.9, 687.8, 1012.8, 700.7, 1005.9, 712.9, 998.4, 724.9, 990.0, 736.2, 981.1, 747.1, 971.4, 757.4, 961.2, 767.2, 950.4, 776.3, 939.0, 784.9, 927.2, 792.6, 915.1, 799.9, 902.5, 806.8, 889.6, 813.2, 876.7, 819.5, 863.5, 825.6, 850.2, 831.8, 837.2, 838.1, 824.0, 844.3, 810.9, 849.2, 797.3, 852.6, 783.1, 854.3, 768.7, 854.4, 754.1, 853.4, 739.6, 850.9, 725.5, 846.0, 711.7, 837.7, 699.8, 826.2, 691.1, 812.7, 685.6, 798.4, 682.9, 783.9, 683.0, 769.8, 685.5, 756.4, 691.0, 745.0, 699.9, 738.1, 712.5, 737.2, 727.1, 741.5, 740.8, 749.9, 752.7, 761.6, 761.1, 775.0, 766.4, 789.3, 768.8, 804.0, 768.2, 817.9, 764.6, 831.5, 759.5, 845.0, 753.9, 858.4, 748.1, 871.5, 742.0, 884.5, 735.6, 897.5, 728.9, 910.3, 722.2, 922.9, 715.2, 935.7, 708.1, 948.4, 700.9, 960.9, 693.7, 973.6, 686.4, 986.1, 679.2, 998.9, 672.0, 1011.5, 665.0, 1024.3, 658.0, 1037.0, 651.3];
  var RINGS = [[41.4, 1024.4], [1048.1, 645.8]];
  var VB_Y = 632;
  // painting life (percent of the 1080 x 961 picture): twinkles strictly inside pool water / sea; warm glow on the lanterns
  var SPARKS = [[330,812],[410,835],[470,805],[530,840],[600,815],[660,845],[720,820],[790,832],[835,820],[930,660],[1000,672],[860,668]];
  var LAMPS = [[314,742,76],[364,738,76],[205,845,104],[246,862,104]];

  function dotsSvg(){
    var c = '';
    for (var i = 0; i < DOTS.length; i += 2) c += '<circle class="dst-dot" cx="' + DOTS[i] + '" cy="' + DOTS[i + 1] + '" r="3.3"/>';
    return '<svg class="dst-route-svg" viewBox="0 ' + VB_Y + ' 1080 410" focusable="false" aria-hidden="true">' +
      '<g class="dst-rings" fill="none" stroke="#d2b263" stroke-width="2.8">' +
        '<circle class="dst-ring dst-ring-a" cx="' + RINGS[0][0] + '" cy="' + RINGS[0][1] + '" r="9.5"/>' +
        '<circle class="dst-ring dst-ring-b" cx="' + RINGS[1][0] + '" cy="' + RINGS[1][1] + '" r="9.5"/>' +
      '</g><g class="dst-dots" fill="#d6b86c">' + c + '</g></svg>';
  }
  function lightHtml(){   // inner box in design units (1080 x 410), scaled by --k; children are moved with transforms only
    return '<div class="dst-lightbox" aria-hidden="true">' +
      '<i class="dst-bloom bs" style="left:' + RINGS[0][0] + 'px;top:' + (RINGS[0][1] - VB_Y) + 'px"></i>' +
      '<i class="dst-bloom be" style="left:' + RINGS[1][0] + 'px;top:' + (RINGS[1][1] - VB_Y) + 'px"></i>' +
      '<i class="dst-lt l3"></i><i class="dst-lt l2"></i><i class="dst-lt l1"></i><i class="dst-lt l0"></i></div>';
  }
  function fxHtml(){
    var h = '';
    SPARKS.forEach(function(p, i){
      h += '<i class="dst-spk" style="left:' + (p[0] / 10.8).toFixed(2) + '%;top:' + (p[1] / 9.61).toFixed(2) + '%;--d:' + ((i * 0.83) % 3.7).toFixed(2) + 's;--t:' + (2.8 + (i * 0.37) % 1.8).toFixed(2) + 's"></i>';
    });
    LAMPS.forEach(function(p, i){
      h += '<i class="dst-lamp" style="left:' + (p[0] / 10.8).toFixed(2) + '%;top:' + (p[1] / 9.61).toFixed(2) + '%;width:' + (p[2] / 10.8).toFixed(2) + '%;--d:' + (i * 1.1).toFixed(1) + 's"></i>';
    });
    return h;
  }

  function mount(el){
    el.classList.add('dst-sec');
    el.innerHTML =
      '<div class="dst-in">' +
        '<h2 class="dst-h" data-sfx="slide-r" data-reveal="words"><span class="dst-t">The Destination</span></h2>' +
        '<img class="dst-rule" data-sfx="grow" data-reveal="draw" style="--rd:.3s;--rt:1.4s" src="' + BASE + 'assets/rule.webp" alt="" width="485" height="60" decoding="async">' +
        '<div class="dst-pinzone" data-reveal style="--rd:.15s">' +
          '<div class="dst-pin" id="dest-pin">' +
            '<span class="dst-glow" aria-hidden="true"></span>' +
            '<span class="dst-ground" aria-hidden="true"><i class="dst-shadow"></i><i class="dst-rip r1"></i><i class="dst-rip r2"></i></span>' +
            '<img class="dst-pin-img" data-src="' + BASE + 'assets/pin.webp" alt="" width="300" height="410" decoding="async">' +
          '</div>' +
        '</div>' +
        '<div class="dst-block">' +
          '<div class="dst-route" data-sfx="drift" aria-hidden="true">' + dotsSvg() + lightHtml() + '</div>' +
          '<p class="dst-name" data-reveal="words" style="--rd:.1s"><span>InterContinental Chennai</span> <span>Mahabalipuram Resort</span></p>' +
          '<p class="dst-addr" data-sfx="slide-l" data-reveal style="--rd:.2s">East Coast Road, Mahabalipuram</p>' +
        '</div>' +
        '<div class="dst-info" data-reveal="stagger" style="--rd:.1s"><div class="dst-btnw"><a class="dst-btn" href="' + MAPS + '" target="_blank" rel="noopener">' +
          '<span class="dst-btn-t">Open Location</span><span class="dst-arrow" aria-hidden="true">\u2192</span>' +
          '<span class="sr-only"> (opens Google Maps in a new tab)</span></a></div>' +
        '<span class="dst-hair" aria-hidden="true"></span>' +
        '<p class="dst-help">Tap to get directions on Google Maps</p></div>' +
        '<div class="dst-resort" data-sfx="wipe" data-reveal="zoom" style="--rt:1.6s" aria-hidden="true"><img data-src="' + BASE + 'assets/dest_resort.webp" alt="" width="1080" height="961" decoding="async">' +
          '<div class="dst-fx">' + fxHtml() + '</div></div>' +
      '</div>' +
      '<footer class="dst-foot"><p data-reveal="words" style="--rd:.15s">Designed by <a href="https://www.instagram.com/pixelsbyprachi/" target="_blank" rel="noopener">Pixels By Prachi</a></p></footer>';
  }

  function onOpen(el){
    var rm = VWS.reducedMotion();
    var $ = function(s){ return el.querySelector(s); };
    var pin = $('.dst-pin'), routeBox = $('.dst-route'), btn = $('.dst-btn'), resort = $('.dst-resort');
    var ringA = $('.dst-ring-a'), ringB = $('.dst-ring-b');
    var dots = [].slice.call(el.querySelectorAll('.dst-dot'));
    var onScreen = { sec: false, res: false };
    var anims = [], started = false;

    // ---- lazy pictures: load when near, reserved aspect ratios so nothing jumps ----
    var lazy = [].slice.call(el.querySelectorAll('img[data-src]'));
    function loadImg(im){
      if (!im.dataset.src) return;
      im.addEventListener('load', function(){ im.classList.add('is-in'); }, { once: true });
      im.addEventListener('error', function(){ im.classList.add('is-in'); }, { once: true });
      im.src = im.dataset.src; im.removeAttribute('data-src');
    }
    if ('IntersectionObserver' in window) {
      var lio = new IntersectionObserver(function(es){
        es.forEach(function(e){ if (e.isIntersecting) { lio.unobserve(e.target); loadImg(e.target); } });
      }, { rootMargin: '900px 0px' });
      lazy.forEach(function(im){ lio.observe(im); });
    } else lazy.forEach(loadImg);

    // ---- reduced motion: everything drawn, static, visible; no light, no twinkles ----
    if (rm) { el.classList.add('dst-static'); return; }

    // inner light box follows the route's width (design units -> px)
    function fit(){ routeBox.style.setProperty('--k', (routeBox.clientWidth / 1080).toFixed(5)); }
    fit();
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(routeBox); else window.addEventListener('resize', fit);

    function pt(s){                              // s in [0,1] along the dots, linear between neighbours
      var n = DOTS.length / 2 - 1, f = Math.min(Math.max(s, 0), 1) * n, i = Math.min(Math.floor(f), n - 1), t = f - i;
      return [DOTS[2 * i] + (DOTS[2 * i + 2] - DOTS[2 * i]) * t, DOTS[2 * i + 1] + (DOTS[2 * i + 3] - DOTS[2 * i + 1]) * t - VB_Y];
    }
    var ease = function(t){ return 0.5 - 0.5 * Math.cos(Math.PI * t); };

    // ---- the light: a soft glow + 3 trailing sparks, one pass of ~6.5 s then ~2 s rest, forward only ----
    var CYCLE = 8500, TRAVEL = 6500;
    function lightKeyframes(lag, peak){
      var a = lag, b = lag + TRAVEL / CYCLE, kf = [], N = 44, i;
      var p0 = pt(0), pe = pt(1);
      kf.push({ offset: 0, opacity: 0, transform: 'translate3d(' + p0[0] + 'px,' + p0[1] + 'px,0)' });
      for (i = 0; i <= N; i++) {
        var t = i / N, p = pt(ease(t));
        var op = t < .07 ? t / .07 : (t > .9 ? (1 - t) / .1 : 1);
        kf.push({ offset: a + (b - a) * t, opacity: +(peak * (op * op * (3 - 2 * op))).toFixed(3), transform: 'translate3d(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px,0)' });
      }
      kf.push({ offset: 1, opacity: 0, transform: 'translate3d(' + pe[0] + 'px,' + pe[1] + 'px,0)' });
      return kf;
    }
    function bloomKeyframes(atEnd){
      var t0 = atEnd ? (TRAVEL / CYCLE) - 0.03 : 0;
      var t1 = atEnd ? (TRAVEL / CYCLE) + 0.02 : 0.06;
      var t2 = atEnd ? (TRAVEL / CYCLE) + 0.16 : 0.2;
      var o = atEnd ? .9 : .5;
      var kf = [{ offset: 0, opacity: 0, transform: 'scale(.4)' }];
      if (t0 > 0) kf.push({ offset: t0, opacity: 0, transform: 'scale(.5)' });
      kf.push({ offset: t1, opacity: o, transform: 'scale(1)' }, { offset: t2, opacity: 0, transform: 'scale(1.5)' }, { offset: 1, opacity: 0, transform: 'scale(1.5)' });
      return kf;
    }
    function startLight(){
      var peaks = [[0, 1], [.021, .7], [.042, .5], [.063, .34]];
      [].slice.call(el.querySelectorAll('.dst-lt')).reverse().forEach(function(n, i){
        var a = n.animate(lightKeyframes(peaks[i][0], peaks[i][1]), { duration: CYCLE, iterations: Infinity, delay: 700, easing: 'linear', fill: 'backwards' });
        anims.push(a);
      });
      anims.push($('.dst-bloom.be').animate(bloomKeyframes(true), { duration: CYCLE, iterations: Infinity, delay: 700, easing: 'ease-out', fill: 'backwards' }));
      anims.push($('.dst-bloom.bs').animate(bloomKeyframes(false), { duration: CYCLE, iterations: Infinity, delay: 700, easing: 'ease-out', fill: 'backwards' }));
      sync();
    }

    // ---- route: the dots appear one after another, left ring to right ring (~2.8 s); then the light loop ----
    function startRoute(){
      if (started) return; started = true;
      var STEP = 2600 / dots.length, last = null;
      anims.push(ringA.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'both' }));
      dots.forEach(function(c, i){
        var a = c.animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1)' }],
          { duration: 320, delay: 150 + i * STEP, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'both' });
        anims.push(a); last = a;
      });
      anims.push(ringB.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 2500, fill: 'both' }));
      last.finished.then(function(){
        // nothing is left running on the dots: cancel, let the plain CSS state (visible) take over
        el.classList.add('dst-drawn');
        anims = anims.filter(function(a){ if (a === last || dots.some(function(c){ return a.effect && a.effect.target === c; }) || (a.effect && (a.effect.target === ringA || a.effect.target === ringB))) { try { a.cancel(); } catch (e) {} return false; } return true; });
        startLight();
      }).catch(function(){});
      sync();
    }
    function sync(){
      var play = onScreen.sec && !document.hidden;
      el.classList.toggle('paused', !play);
      resort.classList.toggle('res-off', !(onScreen.res && play));
      anims.forEach(function(a){
        try { if (play && a.playState === 'paused') a.play(); else if (!play && a.playState === 'running') a.pause(); } catch (e) {}
      });
    }

    // ---- medallion: soft drop with a ripple on the ground, then float + breathing shadow (CSS) ----
    function startPin(){ el.classList.add('pin-go'); }

    // ---- observers ----
    el.classList.add('dst-armed', 'dst-live');
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function(es){ onScreen.sec = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0 }).observe(el);
      new IntersectionObserver(function(es){ onScreen.res = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0 }).observe(resort);
      var pio = new IntersectionObserver(function(es){
        es.forEach(function(e){ if (e.isIntersecting) { startPin(); pio.disconnect(); } });
      }, { threshold: 0.35 });
      pio.observe(pin);
      var rio = new IntersectionObserver(function(es){
        es.forEach(function(e){ if (e.isIntersecting) { startRoute(); rio.disconnect(); } });
      }, { threshold: 0.3 });
      rio.observe(routeBox);
      var bio = new IntersectionObserver(function(es){
        es.forEach(function(e){ if (e.isIntersecting) { el.classList.add('go'); bio.disconnect(); } });
      }, { threshold: 0.6 });
      bio.observe(btn);
    } else { onScreen.sec = onScreen.res = true; startPin(); startRoute(); el.classList.add('go'); }
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
  }

  VWS.register('destination', { mount: mount, onOpen: onOpen });
})();

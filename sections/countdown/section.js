/* Counting down to forever: live countdown. Mounts into <section id="countdown">.
   Time is computed from Date.now() against a FIXED UTC instant, so the visitor's timezone never matters. */
(function(){
  // data-todo: confirm countdown time. 2027-01-28 17:00 Asia/Kolkata (+05:30) == 2027-01-28T11:30:00Z
  var TARGET = Date.UTC(2027, 0, 28, 11, 30, 0);
  var DAY = 864e5, HOUR = 36e5, MIN = 6e4;

  // Review helper: ?cdnow=2027-01-28T11:29:50Z pretends "now" is that instant (the clock still runs).
  var skew = 0;
  try {
    var qn = new URLSearchParams(location.search).get('cdnow');
    if (qn) { var t = Date.parse(qn); if (!isNaN(t)) skew = t - Date.now(); }
  } catch (e) {}
  function now(){ return Date.now() + skew; }

  var UNITS = [['days', 'Days'], ['hours', 'Hours'], ['minutes', 'Minutes'], ['seconds', 'Seconds']];
  function pad(n){ return n < 10 ? '0' + n : String(n); }
  function plural(n, w){ return n + ' ' + w + (n === 1 ? '' : 's'); }

  function parts(ms){
    return { days: Math.floor(ms / DAY), hours: Math.floor(ms % DAY / HOUR),
             minutes: Math.floor(ms % HOUR / MIN), seconds: Math.floor(ms % MIN / 1000) };
  }
  function sentence(p){
    var out = [];
    if (p.days) out.push(plural(p.days, 'day'));
    if (p.days || p.hours) out.push(plural(p.hours, 'hour'));
    out.push(plural(p.minutes, 'minute'));
    return out.join(', ') + ' until the wedding.';
  }

  function mount(el){
    el.classList.add('cd-sec');
    var tiles = UNITS.map(function(u, i){
      return '<div class="cd-tile t' + (i + 1) + '" data-unit="' + u[0] + '" data-reveal style="--rd:' + (0.1 + i * 0.09).toFixed(2) + 's;--i:' + i + '">' +
        '<span class="cd-bob" data-loop><span class="cd-sheen"><i></i></span>' +
        '<span class="cd-txt"><span class="cd-num">00</span><span class="cd-lab">' + u[1] + '</span></span></span></div>';
    }).join('');
    el.innerHTML =
      '<div class="cd-in" data-todo="confirm countdown time">' +
        '<h2 class="cd-h" data-reveal><span class="cd-rule" aria-hidden="true"></span>' +
          '<span class="cd-title">Counting down to forever</span><span class="cd-rule" aria-hidden="true"></span></h2>' +
        '<div class="cd-tiles" aria-hidden="true">' + tiles + '</div>' +
        '<p class="cd-done" hidden data-todo="started-copy" data-reveal>' +
          '<span class="cd-done-shell" aria-hidden="true"></span>The celebrations have begun</p>' +
        '<p class="sr-only cd-sr" role="status" aria-live="off"></p>' +
        '<div class="cd-beach" aria-hidden="true" data-reveal="zoom" style="--rt:1.8s"></div>' +
      '</div>';
  }

  function onOpen(el){
    var rm = VWS.reducedMotion();
    var tilesEl = el.querySelector('.cd-tiles'), doneEl = el.querySelector('.cd-done'), sr = el.querySelector('.cd-sr');
    var nums = {}, last = {}, lastSr = '', started = false, timer = 0, inView = false, counting = false;
    UNITS.forEach(function(u){ nums[u[0]] = el.querySelector('[data-unit="' + u[0] + '"] .cd-num'); });

    function setNum(k, v, animate){
      var s = pad(v);
      if (counting) return;
      if (last[k] === s) return;
      last[k] = s; nums[k].textContent = s;
      if (animate && !rm) {                       // 150 ms tick, restart cleanly
        nums[k].classList.remove('tick'); void nums[k].offsetWidth; nums[k].classList.add('tick');
      }
    }
    function render(animate){
      var left = TARGET - now();
      if (left <= 0) {
        if (!started) {
          started = true; tilesEl.hidden = true; doneEl.hidden = false; el.classList.add('cd-started');
          var h = el.querySelector('.cd-done'); h.classList.add('in');
          setSr('The celebrations have begun.');
        }
        return false;
      }
      var p = parts(left);
      UNITS.forEach(function(u){ setNum(u[0], p[u[0]], animate); });
      setSr(sentence(p));
      return true;
    }
    // Screen reader sentence: text changes only when the minute changes; announced (polite) only while the
    // section is on screen, so it speaks at most once a minute and never while the user is elsewhere.
    function setSr(txt){
      if (txt === lastSr) return;
      lastSr = txt; sr.textContent = txt;
    }
    function schedule(){
      clearTimeout(timer);
      if (document.hidden || started) return;
      var ms = 1000 - (now() % 1000) + 5;         // wake just after the next whole second
      timer = setTimeout(tick, ms);
    }
    function tick(){ if (render(true)) schedule(); }

    // hide the two hairlines if a big text size makes the heading wrap
    var hd = el.querySelector('.cd-h'), ttl = el.querySelector('.cd-title');
    var fitW = -1;                                  // heading wrap depends on the width only
    function fitRules(){
      fitW = window.innerWidth;
      hd.classList.remove('wrapped');
      var lh = parseFloat(getComputedStyle(ttl).lineHeight) || 20;
      if (ttl.getBoundingClientRect().height > lh * 1.6) hd.classList.add('wrapped');
    }
    fitRules(); window.addEventListener('resize', function(){ if (window.innerWidth !== fitW) fitRules(); });   // phones fire resize while scrolling (address bar): no forced layout then
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitRules);

    render(false);                                 // correct on first paint, no animation
    sr.setAttribute('aria-live', 'off');
    schedule();
    document.addEventListener('visibilitychange', function(){
      if (document.hidden) clearTimeout(timer);
      else { render(false); schedule(); }          // re-sync from the real clock
    });
    window.addEventListener('pageshow', function(){ render(false); schedule(); });

    // count up 0 -> value once, when the tiles come into view (about 1.2 s, ease-out), then tick as normal
    function countUp(){
      var left = TARGET - now();
      if (left <= 0 || rm) return;
      var from = performance.now() + 250, dur = 1200;
      counting = true;
      UNITS.forEach(function(u){ nums[u[0]].textContent = '00'; });
      (function frame(t){
        var p = Math.min(1, Math.max(0, (t - from) / dur)), e = 1 - Math.pow(1 - p, 3);
        var cur = parts(Math.max(0, TARGET - now()));
        UNITS.forEach(function(u){ nums[u[0]].textContent = pad(Math.round(cur[u[0]] * e)); });
        if (p < 1) requestAnimationFrame(frame);
        else { counting = false; last = {}; render(false); }
      })(performance.now());
    }
    if (!rm && 'IntersectionObserver' in window) {
      var cio = new IntersectionObserver(function(es){
        if (es[es.length - 1].isIntersecting) { cio.disconnect(); countUp(); }
      }, { threshold: 0.5 });
      cio.observe(tilesEl);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function(es){
        inView = es[es.length - 1].isIntersecting;
        sr.setAttribute('aria-live', inView ? 'polite' : 'off');
        el.classList.toggle('paused', !inView);
      }, { threshold: 0.05 }).observe(el);
    } else { sr.setAttribute('aria-live', 'polite'); }
  }

  VWS.register('countdown', { mount: mount, onOpen: onOpen });
})();

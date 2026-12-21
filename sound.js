/*
 * sound.js - Vidhi weds Sahil
 * Sound effects: original, synthesised (Web Audio API). Music: the client's supplied MP3.
 *
 *   window.Sound = { init, startMusic, stopMusic, setMuted, isMuted, play }
 *   play(name): seal | paper | pearls | bloom | shimmer | whoosh | tap | page
 *
 * Music: the client's own track (assets/audio/music.mp3), played through a media element ->
 * Web Audio gain -> destination, so level, fades and mute also work on iOS Safari (which ignores
 * audio.volume). There is NO synthesised music and no synthesised ocean/waves: only the short
 * sound effects below are generated. The file is not requested until the guest's first tap.
 *
 * Testing: Sound._render(spec, seconds) -> Promise<{sampleRate, channels:[L,R]}>  (effects only)
 *   spec: effect name | [['bloom',10], ...]
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var KEY = 'vws_muted';
  var MUSIC_SRC = 'assets/audio/music.mp3';
  var MUSIC_FADE = 3;              // s, gentle fade-in when the song starts

  // ---------------------------------------------------------------- constants
  var SA = 293.66;                 // D4: reference tonic for the effects
  var MUSIC_LEVEL = 0.61;          // 0.3 * 10^((-8.5 - -14.6)/20): old track was -8.5 LUFS, the clean new master is -14.6 LUFS
  var CEIL = 0.72;                 // soft ceiling (about -2.9 dBFS)
  var KNEE = 0.55;                 // linear below this (about -5.2 dBFS)

  // ---------------------------------------------------------------- state
  var E = null;                    // live engine
  var muted = false;
  var wantMusic = false;
  var music = null;                // { a: <audio>, fade: Gain, mute: Gain }
  var hiddenPaused = false;
  var lastPlay = {};
  var handlersInstalled = false;

  try { muted = root.localStorage && root.localStorage.getItem(KEY) === '1'; } catch (e) { muted = false; }

  // ---------------------------------------------------------------- caches
  var NOISE = null, CURVE = null, IRS = {};

  function makeNoise(c) {
    if (NOISE) return NOISE;
    var n = Math.floor(c.sampleRate * 2), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    NOISE = b; return b;
  }
  function makeCurve() {
    if (CURVE) return CURVE;
    var n = 4096, a = new Float32Array(n), K = KNEE, W = CEIL - K;
    for (var i = 0; i < n; i++) {
      var x = i * 2 / (n - 1) - 1, ax = Math.abs(x), y;
      y = ax <= K ? ax : K + W * Math.tanh((ax - K) / W);
      a[i] = x < 0 ? -y : y;
    }
    CURVE = a; return a;
  }
  function makeIR(c) {
    var sr = c.sampleRate;
    if (IRS[sr]) return IRS[sr];
    var secs = 2.2, n = Math.floor(sr * secs), b = c.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), lp = 0, pre = Math.floor(sr * (0.012 + ch * 0.004));
      for (var i = pre; i < n; i++) {
        var t = (i - pre) / (n - pre);
        var r = Math.random() * 2 - 1;
        var coef = 0.75 - 0.6 * t;                            // darker as it decays
        lp += (r - lp) * coef;
        var fadeIn = Math.min(1, (i - pre) / (sr * 0.02));
        d[i] = lp * Math.exp(-6.2 * t) * fadeIn;
      }
    }
    IRS[sr] = b; return b;
  }

  // ---------------------------------------------------------------- small helpers
  function R(a, b) { return a + Math.random() * (b - a); }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function mk(c, type, freq) { var o = c.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
  function gain(c, v) { var g = c.createGain(); g.gain.value = v; return g; }
  function filt(c, type, f, q) {
    var b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b;
  }
  function panner(c, v) {
    if (!c.createStereoPanner) return null;
    var p = c.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p;
  }
  // peak envelope: quick linear attack, exponential decay to silence
  function env(p, t, a, pk, d) {
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(pk, t + a);
    p.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function noiseSrc(E, t, dur) {
    var s = E.c.createBufferSource();
    s.buffer = E.noise; s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return s;
  }
  // connect chain a->b->c ..., returns last
  function chain() {
    for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]);
    return arguments[arguments.length - 1];
  }
  // route a node to the effects bus through an optional panner
  function toFx(E, node, pan, t0, t1) {
    var p = panner(E.c, pan || 0);
    if (p) {
      if (t1 != null) { p.pan.setValueAtTime(pan, t0); p.pan.linearRampToValueAtTime(arguments[5], t1); }
      node.connect(p); p.connect(E.fx);
    } else node.connect(E.fx);
  }
  function ramp(c, p, v, dur) {
    try {
      var t = c.currentTime;
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.linearRampToValueAtTime(v, t + dur);
    } catch (e) { try { p.value = v; } catch (e2) { } }
  }
  function duck(E, t) {
    var g = E.duck.gain;
    try {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.4, t + 0.1);
      g.setValueAtTime(0.4, t + 1.3);
      g.linearRampToValueAtTime(1, t + 2.2);
    } catch (e) { }
  }

  // ---------------------------------------------------------------- shared voices
  // Santoor-like struck string: pair of slightly detuned triangles + bright partial.
  function santoor(E, dest, t, f, vel, decay, pan) {
    var c = E.c;
    var g = c.createGain();
    var lp = filt(c, 'lowpass', Math.min(9000, f * 9), 0.5);
    lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(900, f * 2.2), t + decay * 0.6);
    var o1 = mk(c, 'triangle', f), o2 = mk(c, 'triangle', f * 1.0032), o3 = mk(c, 'sine', f * 2.005);
    var g3 = gain(c, 0.34);
    o1.connect(g); o2.connect(g); o3.connect(g3); g3.connect(g);
    g.connect(lp);
    var last = lp, p = panner(c, pan || 0);
    if (p) { lp.connect(p); last = p; }
    last.connect(dest);
    env(g.gain, t, 0.004, vel, decay);
    var end = t + decay + 0.1;
    o1.start(t); o2.start(t); o3.start(t);
    o1.stop(end); o2.stop(end); o3.stop(end);
    o1.onended = function () { try { last.disconnect(); } catch (e) { } };
  }

  // Soft glassy bell.
  function bell(E, dest, t, f, vel, decay) {
    var c = E.c;
    var g = c.createGain(), o1 = mk(c, 'sine', f), o2 = mk(c, 'sine', f * 2.76), g2 = gain(c, 0.25);
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(dest);
    env(g.gain, t, 0.005, vel, decay);
    o1.start(t); o2.start(t); o1.stop(t + decay + 0.1); o2.stop(t + decay + 0.1);
  }

  // ---------------------------------------------------------------- effects
  var FX = {
    // soft thumb press, then a crisp small wax crack (~0.5 s)
    seal: function (E, t) {
      var c = E.c;
      // thumb press: soft low thump + muffled pressure
      var o = mk(c, 'sine', 120), g = c.createGain();
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.16);
      env(g.gain, t, 0.03, 0.34, 0.16);
      o.connect(g); toFx(E, g, 0);
      o.start(t); o.stop(t + 0.3);
      var n = noiseSrc(E, t, 0.25), lp = filt(c, 'lowpass', 500, 0.5), gn = c.createGain();
      env(gn.gain, t, 0.05, 0.16, 0.16);
      chain(n, lp, gn); toFx(E, gn, 0);
      // wax crack: two tiny bright bursts and a little tick
      var tc = t + 0.14;
      var cr = [[3600, 1.0, 0.012, 0.0], [5600, 0.7, 0.008, 0.028]];
      for (var i = 0; i < cr.length; i++) {
        var ns = noiseSrc(E, tc + cr[i][3], 0.05), bp = filt(c, 'bandpass', cr[i][0] * R(0.95, 1.05), 2.2), gc = c.createGain();
        env(gc.gain, tc + cr[i][3], 0.001, 0.42 * cr[i][1], cr[i][2]);
        chain(ns, bp, gc); toFx(E, gc, i ? 0.12 : -0.08);
      }
      var tk = mk(c, 'triangle', 2100), gt = c.createGain();
      tk.frequency.setValueAtTime(2100, tc);
      tk.frequency.exponentialRampToValueAtTime(900, tc + 0.05);
      env(gt.gain, tc, 0.001, 0.16, 0.06);
      chain(tk, gt); toFx(E, gt, 0);
      tk.start(tc); tk.stop(tc + 0.12);
      // soft settle
      var ns2 = noiseSrc(E, tc + 0.07, 0.2), bp2 = filt(c, 'bandpass', 1400, 1), g2 = c.createGain();
      env(g2.gain, tc + 0.07, 0.01, 0.07, 0.14);
      chain(ns2, bp2, g2); toFx(E, g2, 0);
    },

    // thick envelope flap lifting, then a letter sliding out (~1 s)
    paper: function (E, t) {
      var c = E.c, d = 1.1;
      // lift: low flap thump + broad swish
      var nl = noiseSrc(E, t, 0.2), lp = filt(c, 'lowpass', 420, 0.6), gl = c.createGain();
      env(gl.gain, t, 0.025, 0.4, 0.12);
      chain(nl, lp, gl); toFx(E, gl, -0.1);
      var ns = noiseSrc(E, t, 0.72), bp = filt(c, 'bandpass', 900, 0.9), g1 = c.createGain();
      bp.frequency.setValueAtTime(800, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.6);
      g1.gain.setValueAtTime(0.0001, t);
      g1.gain.linearRampToValueAtTime(0.5, t + 0.22);
      g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      chain(ns, bp, g1); toFx(E, g1, -0.15, t, t + 0.7, 0.15);
      // slide: fine rustly paper, amplitude rippled
      var ts = t + 0.55, nd = 0.62;
      var n2 = noiseSrc(E, ts, nd), hp = filt(c, 'highpass', 1100, 0.7), bp2 = filt(c, 'bandpass', 2600, 0.8), g2 = c.createGain();
      bp2.frequency.setValueAtTime(2800, ts);
      bp2.frequency.exponentialRampToValueAtTime(1500, ts + nd);
      g2.gain.setValueAtTime(0.0001, ts);
      var x = 0;
      while (x < nd - 0.1) {
        var w = R(0.02, 0.05), env0 = Math.sin(Math.PI * Math.min(1, (x + 0.05) / nd));
        g2.gain.linearRampToValueAtTime(Math.max(0.03, 0.34 * env0 * R(0.5, 1)), ts + x + w * 0.5);
        x += w;
      }
      g2.gain.linearRampToValueAtTime(0.0001, ts + nd);
      chain(n2, hp, bp2, g2); toFx(E, g2, 0.1, ts, ts + nd, 0.25);
    },

    // small handful of beads scattering and bouncing (~1.5 s)
    pearls: function (E, t) {
      var c = E.c, n = 9;
      for (var b = 0; b < n; b++) {
        var f0 = R(2200, 4800), pan = R(-0.7, 0.7), p = panner(c, pan);
        var out = c.createGain(); out.gain.value = 1;
        if (p) { out.connect(p); p.connect(E.fx); } else out.connect(E.fx);
        var tt = t + R(0, 0.14), gap = R(0.14, 0.26), vel = R(0.09, 0.155);
        var f = f0, bounces = 0;
        while (gap > 0.022 && bounces < 9) {
          var o = mk(c, 'sine', f * R(0.98, 1.02)), o2 = mk(c, 'sine', f * 2.7), g = c.createGain(), g2 = gain(c, 0.2);
          env(g.gain, tt, 0.001, vel, 0.05 + gap * 0.25);
          o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
          o.start(tt); o2.start(tt);
          o.stop(tt + 0.2); o2.stop(tt + 0.2);
          tt += gap; gap *= 0.72; vel *= 0.74; bounces++;
        }
      }
    },

    // warm rising santoor-like arpeggio with a soft bell
    bloom: function (E, t) {
      var c = E.c;
      duck(E, t);
      var sem = [0, 4, 7, 11, 14, 16, 18, 19], i;
      for (i = 0; i < sem.length; i++) {
        var f = SA * 2 * Math.pow(2, sem[i] / 12);
        var pan = Math.sin(i * 1.3) * 0.35;
        santoor(E, E.fx, t + i * 0.055, f, 0.027 + 0.0068 * i, 1.8, pan);
      }
      bell(E, E.fx, t + 0.3, SA * 4, 0.032, 2.6);
      // warm swell
      var g = c.createGain(), a = mk(c, 'sine', SA), b = mk(c, 'sine', SA * 1.4983);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.016, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      a.connect(g); b.connect(g); g.connect(E.fx);
      a.start(t); b.start(t); a.stop(t + 2.5); b.stop(t + 2.5);
    },

    // delicate gold-dust sparkle
    shimmer: function (E, t) {
      var c = E.c, scale = [0, 2, 4, 7, 9, 12, 14, 16];
      for (var i = 0; i < 16; i++) {
        var tt = t + Math.pow(Math.random(), 1.3) * 0.9;
        var f = SA * 4 * Math.pow(2, scale[(Math.random() * scale.length) | 0] / 12);
        var o = mk(c, 'sine', f), g = c.createGain();
        env(g.gain, tt, 0.003, R(0.06, 0.14), R(0.12, 0.35));
        o.connect(g); toFx(E, g, R(-0.8, 0.8));
        o.start(tt); o.stop(tt + 0.5);
      }
    },

    // gentle air movement
    whoosh: function (E, t) {
      var c = E.c, d = 1.0, n = noiseSrc(E, t, d);
      var bp = filt(c, 'bandpass', 350, 0.8), lp = filt(c, 'lowpass', 3000, 0.5), g = c.createGain();
      bp.frequency.setValueAtTime(350, t);
      bp.frequency.exponentialRampToValueAtTime(1500, t + 0.9);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.6, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      chain(n, bp, lp, g); toFx(E, g, -0.4, t, t + 0.95, 0.4);
    },

    // soft wooden / shell tick
    tap: function (E, t) {
      var c = E.c, f = R(1500, 1750);
      var o = mk(c, 'triangle', f), g = c.createGain();
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(700, t + 0.035);
      env(g.gain, t, 0.002, 0.3, 0.06);
      o.connect(g); toFx(E, g, R(-0.1, 0.1));
      o.start(t); o.stop(t + 0.15);
      var ob = mk(c, 'sine', 330), gb = c.createGain();
      env(gb.gain, t, 0.003, 0.14, 0.09);
      ob.connect(gb); gb.connect(E.fx);
      ob.start(t); ob.stop(t + 0.2);
      var n = noiseSrc(E, t, 0.03), bp = filt(c, 'bandpass', 2800, 1.2), gn = c.createGain();
      env(gn.gain, t, 0.001, 0.15, 0.02);
      chain(n, bp, gn); gn.connect(E.fx);
    },

    // soft paper slide
    page: function (E, t) {
      var c = E.c, d = 0.5, n = noiseSrc(E, t, d);
      var hp = filt(c, 'highpass', 900, 0.7), bp = filt(c, 'bandpass', 3000, 0.8), g = c.createGain();
      bp.frequency.setValueAtTime(3000, t);
      bp.frequency.exponentialRampToValueAtTime(1500, t + 0.4);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.05);
      g.gain.setTargetAtTime(0.0001, t + 0.12, 0.09);
      chain(n, hp, bp, g); toFx(E, g, R(-0.2, 0.2));
    }
  };


  // ---------------------------------------------------------------- graph
  function build(c, offline) {
    var E = { c: c, offline: offline, M: null };
    var master = gain(c, (!offline && muted) ? 0 : 1);
    var comp = c.createDynamicsCompressor();
    try {
      comp.threshold.value = -18; comp.knee.value = 14; comp.ratio.value = 5;
      comp.attack.value = 0.004; comp.release.value = 0.22;
    } catch (e) { }
    var shaper = c.createWaveShaper(); shaper.curve = makeCurve();
    master.connect(comp); comp.connect(shaper); shaper.connect(c.destination);
    var rv = c.createConvolver(); rv.buffer = makeIR(c);
    var rvRet = gain(c, 1); rv.connect(rvRet); rvRet.connect(master);
    var fx = gain(c, 1.25), fxS = gain(c, 0.28);
    fx.connect(master); fx.connect(fxS); fxS.connect(rv);
    var dk = gain(c, 1), mS = gain(c, 0.35);
    dk.connect(master); dk.connect(mS); mS.connect(rv);
    E.master = master; E.fx = fx; E.duck = dk; E.rv = rv;
    E.noise = makeNoise(c);
    return E;
  }

  // ---------------------------------------------------------------- music (client's MP3)
  // Everything here runs synchronously inside the guest's tap (init is called from the tap
  // handler), so iOS Safari treats audio.play() as user-initiated. Nothing is created earlier.
  function primeMusic() {
    if (music || !E || E.offline) return;
    var a = new Audio();
    a.preload = 'auto'; a.loop = true; a.src = MUSIC_SRC;
    try { a.setAttribute('playsinline', ''); } catch (e) { }
    var c = E.c, src = c.createMediaElementSource(a);
    var fade = gain(c, 0), mute = gain(c, muted ? 0 : 1);
    src.connect(fade); fade.connect(mute); mute.connect(c.destination);   // iOS ignores audio.volume: level lives here
    music = { a: a, fade: fade, mute: mute };
  }
  function resumeMusicEl() {
    if (!music || document.hidden) return;
    try { var p = music.a.play(); if (p && p.catch) p.catch(function () { }); } catch (e) { }   // rejected: the next tap retries
  }
  function pauseMusicEl() {
    try { if (music) music.a.pause(); } catch (e) { }
  }
  function rampMusic(v, dur) {
    if (music && E) ramp(E.c, music.fade.gain, v, dur);
  }

  // ---------------------------------------------------------------- public API
  function resumeCtx() {
    try {
      if (E && E.c.state !== 'running' && E.c.resume) {
        var p = E.c.resume(); if (p && p.catch) p.catch(function () { });
      }
    } catch (e) { }
  }
  function installHandlers() {
    if (handlersInstalled || typeof document === 'undefined') return;
    handlersInstalled = true;
    try {
      document.addEventListener('visibilitychange', function () {
        if (!E) return;
        if (document.hidden) {
          hiddenPaused = E.c.state === 'running';
          pauseMusicEl();
          if (hiddenPaused) { try { var p = E.c.suspend(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
        } else {
          if (hiddenPaused) { hiddenPaused = false; resumeCtx(); }
          resumeMusicEl();
        }
      });
      var again = function () { if (E && !hiddenPaused && !document.hidden) { resumeCtx(); resumeMusicEl(); } };
      ['touchend', 'pointerdown', 'click', 'keydown'].forEach(function (n) {
        document.addEventListener(n, again, { passive: true });
      });
    } catch (e) { }
  }

  function init() {
    try {
      if (!E) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        var c;
        try { c = new AC({ latencyHint: 'interactive' }); } catch (e) { c = new AC(); }
        E = build(c, false);
        try {                                           // iOS unlock: play one silent sample
          var b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
          s.buffer = b; s.connect(c.destination); s.start(0);
        } catch (e) { }
        installHandlers();
        try { c.onstatechange = function () { }; } catch (e) { }
      }
      resumeCtx();
      primeMusic();
      resumeMusicEl();
    } catch (e) { }
  }

  function startMusic() {
    try {
      wantMusic = true;
      if (!E) return;
      resumeCtx();
      primeMusic();
      resumeMusicEl();
      if (music && !music.started) { music.started = true; rampMusic(MUSIC_LEVEL, MUSIC_FADE); }
    } catch (e) { }
  }
  function stopMusic() {
    try {
      wantMusic = false;
      if (!music) return;
      music.started = false;
      rampMusic(0, 0.6);
      var m = music;
      setTimeout(function () { if (!wantMusic) { try { m.a.pause(); } catch (e) { } } }, 700);
    } catch (e) { }
  }
  function setMuted(m) {
    try {
      muted = !!m;
      try { root.localStorage && root.localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { }
      if (E) ramp(E.c, E.master.gain, muted ? 0 : 1, 0.2);
      if (music && E) ramp(E.c, music.mute.gain, muted ? 0 : 1, 0.2);
    } catch (e) { }
  }
  function isMuted() { return !!muted; }

  var GAP = { tap: 0.03, page: 0.1 };
  function play(name) {
    try {
      if (!E || muted || hiddenPaused || typeof name !== 'string') return;
      if (!Object.prototype.hasOwnProperty.call(FX, name)) return;
      var c = E.c;
      resumeCtx();
      var gap = GAP[name] != null ? GAP[name] : 0.06;
      if (lastPlay[name] != null && c.currentTime - lastPlay[name] < gap && c.currentTime >= lastPlay[name]) return;
      lastPlay[name] = c.currentTime;
      FX[name](E, c.currentTime + 0.01);
    } catch (e) { }
  }

  // Offline rendering for tests.
  function render(spec, seconds) {
    try {
      var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext, sr = 44100;
      var c = new OAC(2, Math.ceil(sr * seconds), sr);
      var O = build(c, true);
      var items = typeof spec === 'string' ? [[spec, 0.05]] : spec;
      for (var i = 0; i < items.length; i++) {
        var nm = items[i][0], at = items[i][1]; if (at == null) at = 0.05;
        if (FX[nm]) FX[nm](O, at);
      }
      return c.startRendering().then(function (buf) {
        return { sampleRate: buf.sampleRate, length: buf.length, channels: [buf.getChannelData(0), buf.getChannelData(1)] };
      });
    } catch (e) { return Promise.reject(e); }
  }

  var Sound = {
    init: init, startMusic: startMusic, stopMusic: stopMusic,
    setMuted: setMuted, isMuted: isMuted, play: play,
    names: Object.keys(FX),
    _render: render,
    _debug: function () {
      return { state: E ? E.c.state : 'none', muted: muted, music: music ? { paused: music.a.paused, t: music.a.currentTime, fade: music.fade.gain.value, mute: music.mute.gain.value } : null, t: E ? E.c.currentTime : 0 };
    }
  };
  root.Sound = Sound;
  if (typeof module !== 'undefined' && module.exports) module.exports = Sound;
})();

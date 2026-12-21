/*
 * sound.js - Vidhi weds Sahil
 * Original, fully synthesised audio (Web Audio API). No samples, no files.
 *
 *   window.Sound = { init, startMusic, stopMusic, setMuted, isMuted, play }
 *   play(name): seal | paper | pearls | bloom | shimmer | whoosh | tap | page
 *
 * MUSIC IS CURRENTLY OFF (MUSIC_ENABLED = false below): only the effects play.
 * Music: a calm generative bed in a Raga Yaman flavour (~70 bpm): tanpura drone,
 * santoor phrases (original 16-beat phrases, slowly varied), an occasional
 * bansuri-like lead, a light tabla pulse after ~20 s, and quiet ocean waves.
 *
 * Testing: Sound._render(spec, seconds) -> Promise<{sampleRate, channels:[L,R]}>
 *   spec: 'music' | effect name | [['music',0],['bloom',10], ...]
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this);
  var KEY = 'vws_muted';
  var MUSIC_ENABLED = false;       // owner: no synthesised music (bed + ocean waves); re-enable only for the licensed track. Sound effects and mute are unaffected.

  // ---------------------------------------------------------------- constants
  var BPM = 70;
  var SA = 293.66;                 // D4: reference tonic for santoor / flute / tabla
  var LOOK = 0.6;                  // scheduler look-ahead (s)
  var TICK_MS = 80;                // scheduler interval
  var MUSIC_LEVEL = 0.34;
  var WAVE_LEVEL = 0.03;
  var CEIL = 0.72;                 // soft ceiling (about -2.9 dBFS)
  var KNEE = 0.55;                 // linear below this (about -5.2 dBFS)

  // ---------------------------------------------------------------- state
  var E = null;                    // live engine
  var muted = false;
  var wantMusic = false;
  var hiddenPaused = false;
  var lastPlay = {};
  var handlersInstalled = false;
  var warned = false;

  try { muted = root.localStorage && root.localStorage.getItem(KEY) === '1'; } catch (e) { muted = false; }

  // ---------------------------------------------------------------- caches
  var NOISE = null, WAVEBUF = null, CURVE = null, IRS = {};

  function makeNoise(c) {
    if (NOISE) return NOISE;
    var n = Math.floor(c.sampleRate * 2), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    NOISE = b; return b;
  }
  // Looping ocean noise. The buffer is built from n samples and shortened to m = n - xf; the
  // first xf samples are an equal-power blend of the head with the samples that would have
  // followed the end (raw[m..n)), so raw[m-1] -> out[0] = raw[m] are true neighbours: no seam.
  function genWave(c) {
    var sr = c.sampleRate, xf = Math.floor(sr * 0.25), n = Math.floor(sr * 6), m = n - xf, W = 4000;
    var b = c.createBuffer(2, m, sr);
    for (var ch = 0; ch < 2; ch++) {
      var raw = new Float32Array(n + W), y = 0, y2 = 0, i;
      for (i = 0; i < n + W; i++) {
        y = y * 0.985 + (Math.random() * 2 - 1) * 0.15;       // brownish
        y2 += (y - y2) * 0.2;
        raw[i] = y2;
      }
      raw = raw.subarray(W);                                   // drop filter warm-up
      var d = b.getChannelData(ch), peak = 0.0001;
      for (i = 0; i < m; i++) {
        if (i < xf) { var a = i / xf * Math.PI / 2; d[i] = raw[i] * Math.sin(a) + raw[m + i] * Math.cos(a); }
        else d[i] = raw[i];
        if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
      }
      for (i = 0; i < m; i++) d[i] /= peak;
    }
    return b;
  }
  function makeWaveBuf(c) {
    if (!WAVEBUF) WAVEBUF = genWave(c);
    return WAVEBUF;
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
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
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
  function later(fn) {
    var a = Array.prototype.slice.call(arguments, 1);
    return function (t) { fn.apply(null, a.slice(0, 2).concat([t], a.slice(2))); };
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

  // ---------------------------------------------------------------- music voices
  function tanpura(E, dest, t, f) {
    var c = E.c, g = c.createGain();
    var lp = filt(c, 'lowpass', f * 14, 2);
    lp.frequency.setValueAtTime(f * 14, t);
    lp.frequency.exponentialRampToValueAtTime(f * 3.5, t + 3);
    var o1 = mk(c, 'sawtooth', f), o2 = mk(c, 'sawtooth', f * 1.0017);
    o1.connect(g); o2.connect(g); g.connect(lp); lp.connect(dest);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
    o1.start(t); o2.start(t); o1.stop(t + 4.3); o2.stop(t + 4.3);
    o1.onended = function () { try { lp.disconnect(); } catch (e) { } };
  }

  function click(E, dest, t, vel, freq) {
    var c = E.c, n = noiseSrc(E, t, 0.02), bp = filt(c, 'bandpass', freq, 1.5), g = c.createGain();
    env(g.gain, t, 0.001, vel, 0.012);
    chain(n, bp, g); g.connect(dest);
  }
  function bayan(E, dest, t, vel) {
    var c = E.c, o = mk(c, 'sine', 160), g = c.createGain();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(78, t + 0.1);
    env(g.gain, t, 0.004, vel * 0.55, 0.28);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.4);
  }
  function dayan(E, dest, t, vel, f, d) {
    var c = E.c, o = mk(c, 'sine', f * 1.05), o2 = mk(c, 'sine', f * 2.4), g = c.createGain(), g2 = gain(c, 0.25);
    o.frequency.setValueAtTime(f * 1.05, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
    env(g.gain, t, 0.002, vel, d);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(dest);
    o.start(t); o2.start(t); o.stop(t + d + 0.1); o2.stop(t + d + 0.1);
    click(E, dest, t, vel * 0.5, 3500);
  }
  function tabla(E, dest, t, stroke, vel) {
    switch (stroke) {
      case 'dha': bayan(E, dest, t, vel); dayan(E, dest, t, vel * 0.8, 440, 0.12); break;
      case 'ge': bayan(E, dest, t, vel * 0.8); break;
      case 'na': dayan(E, dest, t, vel, 587, 0.09); break;
      case 'ti': dayan(E, dest, t, vel * 0.6, 740, 0.06); break;
      case 'ka': bayan(E, dest, t, vel * 0.35); break;
      case 'dhi': dayan(E, dest, t, vel * 0.8, SA, 0.3); bayan(E, dest, t, vel * 0.5); break;
    }
  }

  // Bansuri-like lead: one legato voice per phrase, slides, vibrato and breath.
  function flute(E, M, t, notes, spb) {
    var c = E.c, dest = M.fade;
    var last = notes[notes.length - 1], end = t + (last[0] + last[2]) * spb + 0.4;
    var o = c.createOscillator(); o.setPeriodicWave(E.fluteWave);
    var lfo = mk(c, 'sine', 5.1), lfoG = gain(c, 0);
    lfo.connect(lfoG); lfoG.connect(o.frequency);
    var amp = c.createGain(); amp.gain.setValueAtTime(0.0001, t);
    var lp = filt(c, 'lowpass', 2400, 0.5);
    var pan = panner(c, 0.15);
    o.connect(amp); amp.connect(lp);
    var outN = pan || dest; if (pan) pan.connect(dest);
    lp.connect(outN);
    var ns = noiseSrc(E, t, end - t + 0.1), bp = filt(c, 'bandpass', 1900, 0.8), bg = c.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    chain(ns, bp, bg); bg.connect(outN);
    var PK = 0.14;
    o.frequency.setValueAtTime(SA * Math.pow(2, notes[0][1] / 12), t);
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i], f = SA * Math.pow(2, n[1] / 12), tOn = t + n[0] * spb, tOff = tOn + n[2] * spb - 0.05;
      var prev = i > 0 ? notes[i - 1] : null;
      var legato = prev && (n[0] - (prev[0] + prev[2])) < 0.1;
      if (i > 0) {
        if (legato) o.frequency.setTargetAtTime(f, tOn - 0.03, 0.045);
        else o.frequency.setValueAtTime(f, tOn - 0.03);
      }
      var pk = PK * (n[2] >= 2 ? 1 : 0.85);
      amp.gain.setTargetAtTime(pk, tOn, 0.07);
      bg.gain.setValueAtTime(pk * 0.35, tOn);
      bg.gain.setTargetAtTime(pk * 0.1, tOn + 0.01, 0.08);
      if (n[2] >= 1.5) {
        lfoG.gain.setTargetAtTime(0, tOn - 0.01, 0.03);
        lfoG.gain.setTargetAtTime(f * 0.004, tOn + 0.4, 0.25);
      }
      var next = notes[i + 1];
      var gapB = next ? next[0] - (n[0] + n[2]) : 1;
      if (!next || gapB >= 0.1) {
        amp.gain.setTargetAtTime(0.0001, tOff, 0.09);
        bg.gain.setTargetAtTime(0.0001, tOff, 0.09);
      } else {
        amp.gain.setTargetAtTime(pk * 0.55, tOff, 0.05);
      }
    }
    o.start(t); lfo.start(t);
    o.stop(end); lfo.stop(end);
    M.stoppers.push(o, lfo, ns);
    o.onended = function () {
      try { outN.disconnect(); } catch (e) { }
      var L = M.stoppers;
      for (var q = 0; q < 3; q++) { var ix = L.indexOf([o, lfo, ns][q]); if (ix >= 0) L.splice(ix, 1); }
    };
  }

  // ---------------------------------------------------------------- phrases
  // [beat, semitones above Sa, duration (beats), velocity]; Raga Yaman: 0 2 4 6 7 9 11
  var PH = {
    I: [[0, 0, 4, 0.7], [4, 7, 3, 0.55], [7, 4, 1, 0.5], [8, 6, 2, 0.55], [10, 7, 2, 0.5], [12, 0, 4, 0.6]],
    A: [[0, 7, 1.5, 0.8], [1.5, 4, 0.5, 0.6], [2, 6, 1, 0.7], [3, 7, 1, 0.7],
        [4, 9, 1.5, 0.8], [5.5, 7, 0.5, 0.6], [6, 6, 1, 0.6], [7, 4, 1, 0.7],
        [8, 2, 1, 0.7], [9, 4, 1, 0.7], [10, 6, 1, 0.6], [11, 4, 1, 0.7],
        [12, 2, 1, 0.6], [13, -1, 1, 0.6], [14, 0, 2, 0.8]],
    B: [[0, 4, 1, 0.7], [1, 7, 1, 0.7], [2, 11, 1.5, 0.8], [3.5, 9, 0.5, 0.6], [4, 7, 1, 0.7], [5, 6, 1, 0.65], [6, 4, 2, 0.75],
        [8, 7, 1, 0.7], [9, 11, 1, 0.75], [10, 14, 1.5, 0.85], [11.5, 12, 0.5, 0.6], [12, 11, 1, 0.7], [13, 9, 1, 0.65], [14, 7, 2, 0.8]],
    C: [[0, 14, 1.5, 0.8], [1.5, 12, 0.5, 0.6], [2, 11, 1, 0.7], [3, 9, 1, 0.7], [4, 7, 1.5, 0.75], [5.5, 6, 0.5, 0.6], [6, 4, 1, 0.65], [7, 2, 1, 0.65],
        [8, 4, 1, 0.65], [9, 6, 1, 0.65], [10, 7, 2, 0.75], [12, 4, 1, 0.65], [13, 2, 1, 0.6], [14, 0, 2, 0.8]],
    D: [[0, 0, 2, 0.7], [2, 2, 1, 0.6], [3, 4, 1, 0.65], [4, 7, 3, 0.75], [7, 6, 1, 0.55], [8, 4, 2, 0.65],
        [10, 2, 1, 0.55], [11, 4, 1, 0.6], [12, 2, 1.5, 0.6], [13.5, 0, 0.5, 0.5], [14, -1, 1, 0.55], [15, 0, 1, 0.65]]
  };
  var FL = {
    F1: [[0, 7, 3], [3, 9, 1], [4, 11, 3], [7, 9, 1], [8, 7, 2], [10, 6, 1], [11, 4, 1], [12, 2, 1], [13, 0, 3]],
    F2: [[0, 12, 2], [2, 11, 1], [3, 9, 1], [4, 7, 3], [7, 9, 1], [8, 11, 2], [10, 9, 1], [11, 7, 1], [12, 4, 2], [14, 0, 2]]
  };
  var FORM = ['A', 'A', 'B', 'A', 'C', 'D', 'B', 'C'];
  var FLUTE_AT = { 2: 'F1', 5: 'F2', 6: 'F1' };
  var FLUTE_AT_P1 = { 2: 'F1', 5: 'F2', 6: 'F1', 7: 'F2', 1: 'F1' };
  var TAN = [-5, 0, 0, -12];                 // Pa, Sa, Sa, Sa(low) of the tanpura cycle
  var TABLA = ['dha', 'ge', 'na', 'ti', 'na', 'ka', 'dhi', 'na'];

  function push(M, t, fn) { M.q.push({ t: t, f: fn }); }

  function genSection(E, M, k) {
    var spb = M.spb, b0 = k * 16, r = M.rnd;
    var name = k === 0 ? 'I' : FORM[(k - 1) % 8];
    var idx = (k - 1) % 8, pass = k === 0 ? 0 : Math.floor((k - 1) / 8), v = Math.min(pass, 3);
    function T(b) { return M.t0 + (b0 + b) * spb; }
    function hum() { return (r() - 0.5) * 0.012; }
    var start = M.q.length, i, n, b;

    // tanpura, one string per beat
    for (b = 0; b < 16; b++) {
      push(M, T(b), later(tanpura, E, M.fade, SA / 2 * Math.pow(2, TAN[b % 4] / 12) * (b % 4 === 3 ? 1 : 1)));
    }
    // flute
    var fm = k > 0 ? (pass >= 1 ? FLUTE_AT_P1 : FLUTE_AT)[idx] : null;
    if (fm) {
      (function (notes) { push(M, T(0) - 0.05, function (t) { flute(E, M, t, notes, spb); }); })(FL[fm]);
    }
    // santoor
    var notes = PH[name];
    for (i = 0; i < notes.length; i++) {
      n = notes[i];
      if (fm && i % 2 === 1 && n[2] < 1.5) continue;           // thin out under the flute
      var sem = n[1];
      if (v >= 2 && name === 'B' && sem >= 7 && i % 4 === 0) sem += 12;
      var vel = n[3] * (0.26 + 0.015 * v) * (0.88 + 0.24 * r());
      var f = SA * Math.pow(2, sem / 12);
      var dec = clamp(n[2] * spb * 1.8, 0.9, 3.4);
      var pan = ((((sem % 12) + 12) % 12) / 12 - 0.5) * 0.5;
      var tt = T(n[0]) + hum();
      push(M, tt, later(santoor, E, M.fade, f, vel, dec, pan));
      if (v >= 1 && n[2] >= 1.5 && r() < 0.7) {                // grace note
        push(M, tt - 0.1, later(santoor, E, M.fade, SA * Math.pow(2, (sem - 2) / 12), vel * 0.45, 0.8, pan));
      }
      if (v >= 2 && n[2] >= 2) {                                // tremolo repeat
        push(M, tt + n[2] * spb * 0.5, later(santoor, E, M.fade, f, vel * 0.5, 1.4, pan));
      }
      if (v >= 1 && i === notes.length - 1) {                   // soft octave at the cadence
        push(M, tt + 0.02, later(santoor, E, M.fade, f * 2, vel * 0.35, 2.6, -pan));
      }
    }
    // tabla: light pulse after ~20 s, easing in over 10 s
    if (k > 0) {
      for (var j = 0; j < 32; j++) {
        var beat = j * 0.5, sec = (b0 + beat) * spb;
        if (sec < 20) continue;
        if (idx % 4 === 3 && (j % 8 === 1 || j % 8 === 3 || j % 8 === 5)) continue;
        var rp = clamp((sec - 20) / 10, 0, 1);
        var sv = TABLA[j % 8], vv = 0.13 * rp * (j % 8 === 0 ? 1 : 0.7) * (0.9 + 0.2 * r());
        push(M, T(beat) + hum(), later(tabla, E, M.fade, sv, vv));
      }
    }
    var part = M.q.splice(start);
    part.sort(function (a, b2) { return a.t - b2.t; });
    for (i = 0; i < part.length; i++) M.q.push(part[i]);
  }

  function startWaves(E, M, t) {
    var c = E.c, fadeW = M.waveFade;
    function layer(offset, lfoHz, ph, hp, level) {
      var s = c.createBufferSource(); s.buffer = E.waveBuf; s.loop = true;
      var f = filt(c, 'lowpass', 600, 0.3), g = gain(c, 0.5);
      var lfo = mk(c, 'sine', lfoHz), lg = gain(c, 0.38), lf = gain(c, 380);
      lfo.connect(lg); lg.connect(g.gain); lfo.connect(lf); lf.connect(f.frequency);
      var out = c.createGain(); out.gain.value = level;
      s.connect(f);
      var last = f;
      if (hp) { var h = filt(c, 'highpass', hp, 0.5); f.connect(h); last = h; }
      last.connect(g); g.connect(out); out.connect(fadeW);
      s.start(t, offset); lfo.start(t);
      M.stoppers.push(s, lfo);
    }
    layer(0.7, 0.11, 0, 0, 1);
    layer(3.1, 0.073, 0, 1500, 0.45);
  }

  // ---------------------------------------------------------------- music control
  function beginMusic(E, offline, seconds) {
    if (!MUSIC_ENABLED && !offline) return;           // live music off; offline test renders still work
    var c = E.c, t0 = offline ? 0.05 : c.currentTime + 0.2;
    var M = { t0: t0, spb: 60 / BPM, k: 0, q: [], qi: 0, rnd: mulberry32(20261220), stoppers: [], timer: null };
    M.fade = c.createGain(); M.fade.gain.value = 0;
    M.waveFade = c.createGain(); M.waveFade.gain.value = 0;
    M.fade.connect(E.duck); M.waveFade.connect(E.master);
    var now = offline ? 0 : c.currentTime;
    M.fade.gain.setValueAtTime(0, now);
    M.fade.gain.linearRampToValueAtTime(MUSIC_LEVEL, t0 + 3);
    M.waveFade.gain.setValueAtTime(0, now);
    M.waveFade.gain.linearRampToValueAtTime(WAVE_LEVEL, t0 + 3);
    // continuous soft drone bed
    var d1 = mk(c, 'sine', SA / 2), d2 = mk(c, 'sine', SA / 4 * 1.4983), dg = gain(c, 0.012);
    d1.connect(dg); d2.connect(dg); dg.connect(M.fade);
    d1.start(t0); d2.start(t0);
    M.stoppers.push(d1, d2);
    startWaves(E, M, t0);
    E.M = M;
    if (offline) { pump(E, seconds); }
    else { pump(E, c.currentTime + LOOK); startTimer(E); }
  }
  function pump(E, horizon) {
    var M = E.M; if (!M) return;
    while (M.t0 + M.k * 16 * M.spb <= horizon) { genSection(E, M, M.k); M.k++; }
    var q = M.q, floor = E.c.currentTime + 0.005;
    while (M.qi < q.length && q[M.qi].t <= horizon) {
      var e = q[M.qi++];
      if (muted && !E.offline) continue;                       // no new notes while muted
      try { e.f(Math.max(e.t, floor)); } catch (err) {
        if (!warned) { warned = true; if (root.console && console.warn) console.warn('sound.js: voice error', err); }
      }
    }
    if (M.qi > 64) { q.splice(0, M.qi); M.qi = 0; }
  }
  function startTimer(E) {
    var M = E.M; if (!M || M.timer) return;
    M.timer = setInterval(function () {
      if (!E.M || E.offline) return;
      pump(E, E.c.currentTime + LOOK);
    }, TICK_MS);
  }
  function endMusic(E) {
    var M = E.M; if (!M) return;
    E.M = null;
    if (M.timer) { clearInterval(M.timer); M.timer = null; }
    ramp(E.c, M.fade.gain, 0, 0.6);
    ramp(E.c, M.waveFade.gain, 0, 0.6);
    M.cleanTimer = setTimeout(function () {
      M.cleanTimer = null;
      for (var i = 0; i < M.stoppers.length; i++) { try { M.stoppers[i].stop(); } catch (e) { } }
      M.stoppers = [];
      try { M.fade.disconnect(); M.waveFade.disconnect(); } catch (e) { }
      M.q = [];
    }, 900);
  }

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
    E.noise = makeNoise(c); E.waveBuf = makeWaveBuf(c);
    var re = new Float32Array([0, 0, 0, 0, 0, 0]), im = new Float32Array([0, 1, 0.35, 0.12, 0.05, 0.02]);
    try { E.fluteWave = c.createPeriodicWave(re, im); } catch (e) { E.fluteWave = null; }
    return E;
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
          if (E.M && E.M.timer) { clearInterval(E.M.timer); E.M.timer = null; }
          if (hiddenPaused) { try { var p = E.c.suspend(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
        } else {
          if (hiddenPaused) { hiddenPaused = false; resumeCtx(); }
          if (E.M) startTimer(E);
        }
      });
      var again = function () { if (E && !hiddenPaused && !document.hidden) resumeCtx(); };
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
      if (wantMusic && !E.M) beginMusic(E, false);
    } catch (e) { }
  }

  function startMusic() {
    try {
      if (!MUSIC_ENABLED) return;                       // no-op while the synthesised music is off
      wantMusic = true;
      if (!E) return;
      resumeCtx();
      if (!E.M) beginMusic(E, false);
    } catch (e) { }
  }
  function stopMusic() {
    try { wantMusic = false; if (E) endMusic(E); } catch (e) { }
  }
  function setMuted(m) {
    try {
      muted = !!m;
      try { root.localStorage && root.localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { }
      if (E) ramp(E.c, E.master.gain, muted ? 0 : 1, 0.2);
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
        if (nm === 'music') beginMusic(O, true, seconds);
        else if (FX[nm]) FX[nm](O, at);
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
    _render: render, _genWave: genWave,
    _debug: function () {
      return { state: E ? E.c.state : 'none', muted: muted, music: !!(E && E.M), queued: E && E.M ? E.M.q.length - E.M.qi : 0, t: E ? E.c.currentTime : 0 };
    }
  };
  root.Sound = Sound;
  if (typeof module !== 'undefined' && module.exports) module.exports = Sound;
})();

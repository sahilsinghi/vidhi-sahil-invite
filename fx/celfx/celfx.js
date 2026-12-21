/* celfx.js - the Celebrations card pictures come alive: hanging things swing from their tops, flowers sway,
 * candle flames flicker, balls swing on their strings, the sea ripples.
 * One WebGL canvas, moved into the ACTIVE card's `.cel-kb` (so Ken Burns, the entrance zoom and the swipe keep working).
 * The painted <img> stays as the fallback and is hidden (class `gl` on the .cel-kb) only after the canvas has drawn.
 * Masks (made by tools/celfx/mkmask.py): sections/celebrations/assets/ev_<id>_mask.png
 *   R = sway weight (0 fixed anchor .. 1 free tip), G = per-object phase, B = flame weight (or sea weight on a sea card).
 * Add a card later: drop ev_<id>_mask.png next to the art and add an entry to CARDS below.
 * No WebGL, any error, reduced motion: nothing happens, the plain picture stays. Same technique as fx/beach/beach.js.
 * API (called by sections/celebrations/section.js): CelFx.has(id), CelFx.show(id, kbEl), CelFx.hide(). */
(function () {
  'use strict';
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var BASE = SRC ? new URL('../../sections/celebrations/assets/', SRC).href : 'sections/celebrations/assets/';
  var W0 = 1080, H0 = 1280, DPR_CAP = 2, MAX_W = 1300, DELAY = 1400;
  // amp: peak sway in 1080-wide picture px. flame / ball / sea switch the extra effects on for that card.
  var CARDS = {
    wedding: { amp: 12, plate: 1 },
    sangeet: { amp: 10, plate: 1, flame: 1, ball: 1 },
    haldi:   { amp: 9, plate: 1, sea: 1 }
  };
  var q = new URLSearchParams(location.search);

  var VS = 'attribute vec2 aP;varying vec2 vUv;void main(){vUv=aP*0.5+0.5;vUv.y=1.0-vUv.y;gl_Position=vec4(aP,0.0,1.0);}';
  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'varying vec2 vUv;uniform sampler2D uImg,uMask,uPlate,uCov;uniform float uT,uAmp,uRamp,uFlame,uBall,uSea,uHasPlate;',
    'const vec2 D=vec2(1080.0,1280.0);const float TAU=6.2831853;',
    'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}',
    'void main(){',
    '  vec2 uv=vUv;vec2 p=uv*D;float t=uT;',
    '  vec3 m=texture2D(uMask,uv).rgb;float w=m.r,ph=m.g*TAU;',
    '  vec2 d=vec2(0.0);float lum=1.0;vec3 tint=vec3(1.0);',
    // ---- pendulum / plant sway: displacement grows with the weight (distance from the fixed anchor)
    '  if(w>0.004){',
    '    float gust=0.8+0.35*sin(t*TAU/9.0+ph*0.7)+0.2*sin(t*TAU/5.3+1.3);',
    '    float o=0.62*sin(t*TAU/3.9+ph)+0.38*sin(t*TAU/2.3+ph*1.9+1.1);',
    '    float fl=sin(t*TAU/1.3+ph*3.0+p.x*0.05)*0.18;',          // light flutter on the tips
    '    d.x=uAmp*w*(o*gust+fl*w);',
    '    d.y=uAmp*w*0.16*(0.5-0.5*cos(2.0*(t*TAU/3.9+ph)))*gust;',
    '    if(uBall>0.5){lum+=0.07*sin(t*TAU/3.1+ph*2.0)*step(0.5,w);}',   // glow of the balls breathes
    '  }',
    // ---- candle flames: small UV jitter + brightness and warmth pulse, own phase per flame
    '  if(uFlame>0.5&&m.b>0.01){',
    '    float f=m.b,k=ph*7.0;',
    '    float n1=sin(t*17.0+k*5.0)+0.6*sin(t*29.0+k*9.0)+0.4*sin(t*7.3+k*3.0);',
    '    float n2=sin(t*13.0+k*8.0)+0.5*sin(t*23.0+k*4.0);',
    '    d+=f*uRamp*vec2(0.55*n1,0.35*n2);',
    '    float pulse=0.5*sin(t*11.0+k*6.0)+0.3*sin(t*19.0+k*2.0)+0.2*sin(t*3.7+k*5.0);',
    '    lum+=f*uRamp*0.13*pulse;tint=vec3(1.0+0.05*pulse*f,1.0,1.0-0.07*pulse*f);',
    '  }',
    // ---- sea: ripples travelling toward the shore (the viewer), calm at the horizon
    '  if(uSea>0.5&&m.b>0.01){',
    '    float dy=max(p.y-758.0,0.0);float qq=log(1.0+dy/22.0)*9.0;float a=m.b*(0.25+0.75*ss(0.0,90.0,dy));',
    '    float r1=sin(qq-t*0.9+1.2*sin(p.x*0.013+t*0.2));float r2=sin(qq*1.8-t*1.3+p.x*0.009+1.7);',
    '    d.x+=a*uRamp*4.5*(0.6*r1+0.4*r2);d.y+=a*uRamp*2.4*sin(qq*1.3-t*0.8+p.x*0.006);',
    '    lum+=a*uRamp*0.05*r1;',
    '  }',
    '  vec2 uo=uv-d/D;vec4 c=texture2D(uImg,uo);',
    // moving objects are cut out with their coverage map and laid over a clean plate (the picture with them painted out)
    '  if(uHasPlate>0.5){c=mix(texture2D(uPlate,uv),c,texture2D(uCov,uo).r);}',
    '  gl_FragColor=vec4(c.rgb*tint*lum,c.a);',
    '}'
  ].join('\n');

  function reduced() {
    var V = window.VWS || {};
    var v = V.reducedMotion != null ? V.reducedMotion : V.rm; if (typeof v === 'function') v = v.call(V);
    return !!v || q.get('rm') === '1' || document.documentElement.classList.contains('rm') ||
      (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  var cv = null, gl = null, prog = null, U = {}, isGL2 = false, dead = false, lost = false;
  var cards = {};                 // id -> {img, mask, tex:{img,mask}, ready, loading}
  var pend = null, cur = null, host = null, cw = 0, ch = 0, raf = 0, last = 0, T = 0, timer = 0, drawn = false, t0 = 0, ro = null, token = 0;

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function setup() {
    if (gl || dead) return !!gl;
    cv = document.createElement('canvas'); cv.className = 'cel-gl'; cv.setAttribute('aria-hidden', 'true');
    try {
      var o = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
      gl = cv.getContext('webgl', o) || cv.getContext('experimental-webgl', o);   // WebGL1 only: same code on iOS
    } catch (e) {}
    if (!gl) { dead = true; return false; }
    try { build(); } catch (e) { console.warn('celfx', e); dead = true; gl = null; return false; }
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; stopLoop(); unhide(); });
    cv.addEventListener('webglcontextrestored', function () {
      try { lost = false; Object.keys(cards).forEach(function (k) { cards[k].tex = null; }); build(); if (cur) start(cur, host); } catch (er) { fail(); }
    });
    return true;
  }
  function build() {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, 'aP'); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    ['uImg', 'uMask', 'uPlate', 'uCov', 'uHasPlate', 'uT', 'uAmp', 'uRamp', 'uFlame', 'uBall', 'uSea'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uMask, 1); gl.uniform1i(U.uPlate, 2); gl.uniform1i(U.uCov, 3);
  }
  function fail() {
    dead = true; stopLoop(); unhide();
    if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
  }
  function unhide() { if (host) host.classList.remove('gl'); drawn = false; }

  function tex(unit, src, premul, w, h) {
    var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul ? 1 : 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);   // NPOT in WebGL1: no mipmaps, so the picture is pre-scaled to canvas size
    return t;
  }
  // pictures are drawn into a 2D canvas at exactly the WebGL canvas size first (smooth downscale, no aliasing)
  function scaled(im) {
    var s = document.createElement('canvas'); s.width = cw; s.height = ch;
    var x = s.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(im, 0, 0, cw, ch); return s;
  }
  function uploadImg(c) {
    c.tex = c.tex || {};
    if (c.tex.img) gl.deleteTexture(c.tex.img);
    c.tex.img = tex(0, scaled(c.img), true);
    if (c.tex.plate) gl.deleteTexture(c.tex.plate);
    if (c.plate) c.tex.plate = tex(2, scaled(c.plate), true);
    c.tex.w = cw;
  }
  function uploadMask(c) { c.tex = c.tex || {}; c.tex.mask = tex(1, c.mask, false); if (c.cov) c.tex.cov = tex(3, c.cov, false); }

  function load(id, cb) {
    var c = cards[id] || (cards[id] = { loading: false });
    if (c.ready) return cb(c);
    if (c.loading) { c.cbs.push(cb); return; }
    c.loading = true; c.cbs = [cb]; var n = 0, need = CARDS[id].plate ? 4 : 2;
    function one(k, url) {
      var im = new Image(); im.decoding = 'async';
      im.onload = function () { c[k] = im; if (++n === need) { c.ready = true; c.cbs.forEach(function (f) { f(c); }); c.cbs = []; } };
      im.onerror = function () { c.loading = false; c.bad = true; c.cbs = []; };
      im.src = url;
    }
    one('img', BASE + 'ev_' + id + '.webp'); one('mask', BASE + 'ev_' + id + '_mask.png');
    if (CARDS[id].plate) { one('plate', BASE + 'ev_' + id + '_plate.webp'); one('cov', BASE + 'ev_' + id + '_cov.png'); }
  }

  function size() {
    if (!host) return false;
    var w = host.clientWidth || host.getBoundingClientRect().width || 390;
    var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP) * 1.06;   // Ken Burns zooms up to 1.10
    var pw = Math.max(2, Math.min(MAX_W, Math.round(w * dpr))), ph = Math.round(pw * H0 / W0);
    if (pw === cw && ph === ch) return false;
    cw = pw; ch = ph; cv.width = cw; cv.height = ch;
    return true;
  }
  function draw() {
    var c = cards[cur]; if (!c || !c.tex || lost) return;
    var P = CARDS[cur];
    gl.viewport(0, 0, cw, ch);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.tex.img);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.tex.mask);
    if (P.plate) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, c.tex.plate); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, c.tex.cov); }
    gl.uniform1f(U.uHasPlate, P.plate ? 1 : 0);
    var ramp = Math.max(0, Math.min(1, (T - t0) / 1.6)); ramp = ramp * ramp * (3 - 2 * ramp);
    gl.uniform1f(U.uT, T); gl.uniform1f(U.uRamp, ramp); gl.uniform1f(U.uAmp, P.amp * ramp);
    gl.uniform1f(U.uFlame, P.flame ? 1 : 0); gl.uniform1f(U.uBall, P.ball ? 1 : 0); gl.uniform1f(U.uSea, P.sea ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!drawn) { drawn = true; host.classList.add('gl'); }
  }
  function loop(ts) {
    raf = 0; if (document.hidden || lost || !cur) return;
    if (last) T = (T + Math.min(0.1, (ts - last) / 1000)) % 3600; last = ts;
    draw(); raf = requestAnimationFrame(loop);
  }
  function go() { if (!raf && cur && !document.hidden && !lost) { last = 0; raf = requestAnimationFrame(loop); } }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  function start(id, kb) {
    var tk = token;
    load(id, function (c) {
      if (tk !== token || dead) return;
      try {
        host = kb; if (cv.parentNode !== kb) kb.appendChild(cv);
        size();
        if (!c.tex || !c.tex.img || c.tex.w !== cw) uploadImg(c);
        if (!c.tex.mask) uploadMask(c);
        cur = id; t0 = T; drawn = false; draw(); go();
        if (!ro && 'ResizeObserver' in window) {
          ro = new ResizeObserver(function () { if (host && gl && !lost && size()) { var c2 = cards[cur]; if (c2) { uploadImg(c2); draw(); } } });
        }
        if (ro) { ro.disconnect(); ro.observe(kb); }
      } catch (er) { console.warn('celfx', er); fail(); }
    });
  }

  window.CelFx = {
    has: function (id) { return !dead && !!CARDS[id] && !reduced(); },
    show: function (id, kb) {
      if (dead || !CARDS[id] || !kb || reduced()) return;
      if (cur === id && host === kb && cv && cv.parentNode === kb) { go(); return; }
      if (pend && pend.id === id && pend.kb === kb) { return; }
      this.hide();
      if (!setup()) return;
      var tk = token; pend = { id: id, kb: kb };
      timer = setTimeout(function () { timer = 0; if (tk === token) start(id, kb); }, DELAY);
    },
    hide: function () {
      token++; if (timer) clearTimeout(timer); timer = 0; pend = null;
      stopLoop(); unhide();
      if (ro) ro.disconnect();
      if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
      cur = null; host = null;
    },
    pause: function () { stopLoop(); },
    resume: function () { go(); },
    setTime: function (t) { T = t; if (cur) draw(); },    // review helper
    canvas: function () { return cv; }
  };
  document.addEventListener('visibilitychange', function () { document.hidden ? stopLoop() : go(); });
  (window.FXDBG = window.FXDBG || {}).celfx = function () { return dead ? 'fallback (no WebGL or error)' : reduced() ? 'fallback (reduced motion)' : gl ? (cur ? 'running card ' + cur : 'idle') + ' | gl1 | ' + cw + 'x' + ch : 'not started (starts with the first Celebrations card)'; };   // ?fxdebug=1 badge (fx/wardfx)
})();

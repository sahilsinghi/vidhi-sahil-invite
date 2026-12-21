/* wind.js - painted flowers, leaves and palms sway in a sea breeze.
 * Vanilla WebGL, no libraries. See ../docs/progress/wind.md for the interface and wiring.
 * window.Wind = { init(opts)->boolean, resize(), frame(seconds), gust(strength, seconds), setActive(bool), destroy(), supported }
 * Deterministic: the picture depends only on the time passed to frame() and the gust() calls made so far.
 */
(function () {
  'use strict';
  var TAU = Math.PI * 2;

  var VS = 'attribute vec2 aP;uniform vec4 uBox;uniform vec3 uCv;varying vec2 vPos;' +
    'void main(){vPos=uBox.xy+aP*uBox.zw;vec2 c=vec2(vPos.x,vPos.y-uCv.z)/uCv.xy*2.0-1.0;gl_Position=vec4(c.x,-c.y,0.0,1.0);}';

  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'varying vec2 vPos;',
    'uniform sampler2D uImg;uniform sampler2D uMask;',
    'uniform vec4 uRect;',        // centre x, centre y, w, h of the picture in css px
    'uniform vec2 uRot;',         // cos, sin
    'uniform vec2 uView;',
    'uniform vec4 uPh;',          // slow sway phases (radians, wrapped on the cpu)
    'uniform vec4 uGp;',          // gust-field phases
    'uniform vec4 uFp;',          // flutter phases
    'uniform vec3 uEv0;uniform vec3 uEv1;uniform vec3 uEv2;uniform vec3 uEv3;uniform vec3 uEv4;', // gust events: age, duration, strength
    'uniform vec4 uA;',           // lean, swing, flutter amplitude (px at 390 wide), lag in radians
    'uniform vec4 uD;',           // x give, y give, vertical lift, kind (0 hang,1 palm,2 plate)
    'uniform float uAmp;uniform float uOp;',
    'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}',
    'float skew(float p){return sin(p+0.55*sin(p+0.6));}',
    // one gust: quick push, slow release, then a soft swing back and one smaller follow-through swing
    'float E(float a,float d){float f=a/d;if(f<0.0)return 0.0;',
    '  float push=ss(0.0,0.15,f)*exp(-max(f-0.15,0.0)*4.2);',
    '  float g=max(f-0.22,0.0);float ring=-0.5*sin(g*8.0)*exp(-g*1.5)*ss(0.0,0.12,g);',
    '  return push+ring;}',
    'void main(){',
    '  vec2 d0=vPos-uRect.xy;',
    '  vec2 loc=vec2(uRot.x*d0.x+uRot.y*d0.y,-uRot.y*d0.x+uRot.x*d0.y)+uRect.zw*0.5;',
    '  vec2 uv=loc/uRect.zw;',
    '  vec3 m=texture2D(uMask,uv).rgb;',
    '  float w=m.r;',
    '  if(uD.w>1.5&&w<0.02){gl_FragColor=vec4(0.0);return;}',
    '  float lag=m.g;',
    '  float xn=vPos.x/uView.x;',
    // slow gust field (modulates how lively the sway is); travels from the sea (right) towards the left
    '  float gf=0.55*sin(uGp.x+2.6*xn-0.9*lag)+0.30*sin(uGp.y+4.1*xn-1.3*lag+0.8)+0.15*sin(uGp.z+7.3*xn+0.4);',
    '  float G0=ss(0.25,0.95,clamp(0.5+0.62*gf,0.0,1.0));',
    '  float dl=(1.0-xn)*0.9+lag*0.6;',
    '  float Ge=uEv0.z*E(uEv0.x-dl,uEv0.y)+uEv1.z*E(uEv1.x-dl,uEv1.y)+uEv2.z*E(uEv2.x-dl,uEv2.y)+uEv3.z*E(uEv3.x-dl,uEv3.y)+uEv4.z*E(uEv4.x-dl,uEv4.y);',
    '  float act=G0*0.5+clamp(abs(Ge),0.0,1.3);',
    '  float pl=lag*uA.w;',
    '  float sp=vPos.x*0.008+vPos.y*0.011;',
    '  float s1=skew(uPh.x-pl+sp);',
    '  float s2=skew(uPh.y-pl*1.3+sp*1.7+1.3);',
    '  float s3=sin(uPh.z-pl*0.8+sp*2.0+0.7);',
    '  float osc=0.62*s1+0.38*s2;',
    '  float wl=pow(w,uD.w>1.5?1.0:1.5);',                       // bends from the stem: little near the base, most at the tip
    '  float lean=uA.x*Ge*wl;',
    '  float swing=uA.y*(0.75+0.4*act)*wl;',
    '  vec2 d;',
    '  d.x=-lean+uD.x*swing*osc;',
    '  d.y=uD.y*swing*(0.5*s3+0.5*osc)-uD.z*abs(lean);',
    '  float fa=uA.z*(0.2+0.8*clamp(act,0.0,1.2))*m.b*sqrt(w);',
    '  d.x+=fa*sin(uFp.x+vPos.x*0.16+vPos.y*0.09+uFp.w*lag);',
    '  d.y+=fa*0.8*sin(uFp.y+vPos.x*0.08-vPos.y*0.14);',
    // pictures that are cut by the screen edge: fade the part of the motion that would pull in empty pixels
    '  if(uD.w<1.5){d.x*=d.x>0.0?mix(0.15,1.0,ss(0.0,60.0,loc.x)):1.0;d.y*=d.y>0.0?mix(0.0,1.0,ss(0.0,36.0,loc.y)):1.0;}',
    '  d*=uAmp;',
    '  vec2 suv=uv-vec2(uRot.x*d.x+uRot.y*d.y,-uRot.y*d.x+uRot.x*d.y)/uRect.zw;',
    '  vec4 c=texture2D(uImg,suv);',
    '  float k=uOp;',
    '  if(uD.w>1.5)k*=ss(0.0,0.3,w);',
    '  gl_FragColor=c*k;',
    '}'
  ].join('\n');

  // per kind amplitudes (css px at 390 wide): lean, swing, flutter, lagRad / xGive, yGive, calmFloor, kind
  // Tune the whole thing with WIND_STRENGTH (1 = designed size, 0.5 = half the motion).
  // Per kind, css px at 390 px wide: A = [lean per unit gust, calm swing, flutter, lag radians], D = [x give, y give, lift, kind]
  var WIND_STRENGTH = 1;
  var AMBIENT_BREEZE = 0.55;  // passing breeze (every 5-8 s) as a share of a gust(1)
  var KINDS = {
    bou:   { A: [15, 4.3, 0.9, 2.2], D: [1.0, 0.30, 0.22, 0] },
    palm:  { A: [16.5, 5.4, 0.9, 1.8], D: [0.55, 1.0, 0.22, 1] },
    plate: { A: [12, 7.5, 0.7, 1.0], D: [1.0, 0.5, 0.0, 2] }
  };


  var S = {
    ok: false, supported: (function () {
      try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
    })(),
    layers: [], active: true, hero: null, heroVisible: true, io: null, ro: null, opts: null, t: 0, events: [],
    dpr: 1, rm: null, rmQ: null, destroyed: true, hold: false, noUpload: false, every: 1, n: 0,
    iw: 0, intro: null, ro2: null, ioL: null, onResize: null, onLoad: null, gen: 0
  };

  // Passing breezes: a deterministic schedule, one every 5 to 8 seconds, each a little different.
  var BR = { starts: [2.0], str: [] };
  function hash(k) { var x = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
  function breezes(t) {
    var out = [[0, 1, 0], [0, 1, 0]], k, n = 0, dur = 3.6;
    while (BR.starts[BR.starts.length - 1] <= t + 1) BR.starts.push(BR.starts[BR.starts.length - 1] + 5 + 3 * hash(BR.starts.length));
    for (k = BR.starts.length - 1; k >= 0 && n < 2; k--) {
      var age = t - BR.starts[k];
      if (age < 0) continue;
      if (age > dur * 2.5 + 2) break;
      out[n++] = [age, dur, AMBIENT_BREEZE * (0.8 + 0.4 * hash(k + 7.3))];
    }
    return out;
  }
  function phase(t, period, off) { return (((t / period) + off) % 1) * TAU; }

  function compile(gl, type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  }

  function loadMask(url, cb) {
    var im = new Image(); im.decoding = 'async';
    im.onload = function () { cb(im); }; im.onerror = function () { cb(null); };
    im.src = url;
  }

  // ---- layer = one canvas + one WebGL context + a few pictures
  function makeLayer(spec) {
    var L = { spec: spec, m: null, vis: true, cy0: 0, ch: 0, warmed: false, canvas: null, gl: null, prog: null, u: {}, items: [], drawn: false, dead: false, ready: false, w: 0, h: 0, webgl2: false };
    var cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:block';   // sizeLayer() may shrink it to the band that is ever painted
    if (spec.className) cv.className = spec.className;
    L.canvas = cv;
    spec.mount(cv);
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); L.dead = true; L.drawn = false; showOriginals(L); }, false);
    cv.addEventListener('webglcontextrestored', function () { try { setupGL(L); } catch (e) { fail(L, e); } }, false);
    setupGL(L);
    return L;
  }

  function setupGL(L) {
    var cv = L.canvas, gl = null, opt = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'default' };
    L.webgl2 = false;
    if (L.spec.mip) { gl = cv.getContext('webgl2', opt); L.webgl2 = !!gl; }
    if (!gl) gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
    if (!gl) throw new Error('no webgl');
    L.gl = gl;
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    L.prog = p; gl.useProgram(p);
    L.u = {};
    ['uBox', 'uView', 'uCv', 'uImg', 'uMask', 'uRect', 'uRot', 'uPh', 'uGp', 'uFp', 'uEv0', 'uEv1', 'uEv2', 'uEv3', 'uEv4', 'uA', 'uD', 'uAmp', 'uOp'].forEach(function (n) { L.u[n] = gl.getUniformLocation(p, n); });
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(L.u.uImg, 0); gl.uniform1i(L.u.uMask, 1);
    L.items.forEach(function (it) { it.tex = null; it.mtex = null; });
    L.dead = false; L.ready = false; L.drawn = false; L.warmed = false; L.w = 0; L.h = 0;
  }

  function uploadTex(L, unit, src, mip, premul) {
    var gl = L.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul ? 1 : 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip && L.webgl2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }

  function itemReady(it) { var i = it.img; return i && i.complete && i.naturalWidth > 0 && it.maskImg; }

  function showOriginals(L) { L.items.forEach(function (it) { if (it.hide && it.img) it.img.style.visibility = it.prevVis || ''; it.hidden = false; }); }
  function fail(L, e) { L.dead = true; showOriginals(L); if (L.canvas) L.canvas.style.display = 'none'; if (window.console && console.warn) console.warn('Wind:', e && e.message || e); }

  // The canvas only needs to cover the part of the host the pictures can ever paint (flora: the top corners, plate: the planted band),
  // so the browser presents and composites a fraction of the pixels. Rows are host css px; drawing is clamped to the same rows.
  function bandOf(L, h) {
    var y0 = h, y1 = 0;
    L.items.forEach(function (it) {
      var im = it.img, top, ih;
      if (it.kind === 'plate') { top = im.offsetTop; ih = im.offsetHeight; } else { var w = im.offsetParent; top = (w ? w.offsetTop : 0) + im.offsetTop; ih = im.offsetHeight; }
      if (!ih) { y0 = 0; y1 = h; return; }
      var a = top, b = top + ih;
      if (it.band) { a = top + it.band[0] * ih; b = top + it.band[1] * ih; }
      var pad = 36 * (L.w / 390) * WIND_STRENGTH + 4 + (it.kind === 'plate' ? 0 : .08 * ih) + 24;   // wind reach + the 4% breathing scale + parallax slack
      y0 = Math.min(y0, a - pad); y1 = Math.max(y1, b + pad);
    });
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(h, Math.ceil(y1));
    return y1 > y0 ? [y0, y1] : [0, h];
  }
  function sizeLayer(L) {
    var host = L.spec.host(), w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    var dpr = Math.min(S.opts.dprCap || 2, window.devicePixelRatio || 1);
    L.w = w; L.h = h;
    var bd = L.spec.crop === false ? [0, h] : bandOf(L, h);
    L.cy0 = bd[0]; L.ch = bd[1] - bd[0];
    var bw = Math.round(w * dpr), bh = Math.round(L.ch * dpr);
    if (L.canvas.width !== bw || L.canvas.height !== bh) { L.canvas.width = bw; L.canvas.height = bh; }
    L.canvas.style.top = L.cy0 + 'px'; L.canvas.style.height = L.ch + 'px';
    if (L.gl && !L.gl.isContextLost()) L.gl.viewport(0, 0, bw, bh);
  }

  // ---- per-layer geometry. liveGeom() is the original per-frame measurement (layout + computed style); measureLayer() runs it once and
  // keeps the result, and cachedGeoms() derives each frame's numbers from it plus the inline translation app.js writes for the parallax.
  // Stored per picture: centre relative to the canvas (or to relTo), un-rotated size, rotation, opacity, and the 2x2 matrix of all
  // ancestor transforms (so an inline translation of d css px moves the picture by A*d on screen).
  function liveGeom(L, it, cr, hostRect, g) {
    g = g || {};
    var r = it.img.getBoundingClientRect();
    var cs = getComputedStyle(it.img), op = parseFloat(cs.opacity); if (isNaN(op)) op = 1;
    var par = it.img.parentElement; if (par && par !== L.canvas.parentElement) { var po = parseFloat(getComputedStyle(par).opacity); if (!isNaN(po)) op *= po; }
    var th = 0, mt = cs.transform;
    if (mt && mt !== 'none' && mt.indexOf('matrix(') === 0) { var q = mt.slice(7, -1).split(','); th = Math.atan2(parseFloat(q[1]), parseFloat(q[0])); if (!isFinite(th)) th = 0; }
    var c = Math.cos(th), s = Math.sin(th), bw = r.width, bh = r.height, w0 = bw, h0 = bh;
    if (Math.abs(th) > 1e-4) { var ac = Math.abs(c), as = Math.abs(s), det = ac * ac - as * as; if (det > 0.01) { w0 = (bw * ac - bh * as) / det; h0 = (bh * ac - bw * as) / det; } }
    var cx = r.left + bw / 2 - cr.left, cy = r.top + bh / 2 - cr.top;
    if (L.spec.relTo) { cx = r.left + bw / 2 - hostRect.left; cy = r.top + bh / 2 - hostRect.top; }
    g.rl = r.left; g.rt = r.top; g.hw = bw / 2; g.hh = bh / 2; g.ox = L.spec.relTo ? hostRect.left : cr.left; g.oy = L.spec.relTo ? hostRect.top : cr.top;
    g.op = op; g.c = c; g.s = s; g.w0 = w0; g.h0 = h0; g.cx = cx; g.cy = cy; g.skip = op <= 0.001 || bw < 2; g.mt = mt;
    return g;
  }

  // the inline transform app.js writes on the pictures: translate3d(x,y,0) only. Anything else cannot be derived, so it is measured live.
  var NUM = '(-?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?)(?:px)?';
  var TRE = new RegExp('^translate(?:3d)?\\(\\s*' + NUM + '\\s*(?:,\\s*' + NUM + '\\s*)?(?:,\\s*' + NUM + '\\s*)?\\)$', 'i');
  function inlineShift(it) {
    var str = it.img.style.transform || '';
    if (str !== it.tStr) {
      it.tStr = str; it.tOk = true; it.tx = 0; it.ty = 0;
      if (str && str !== 'none') { var mm = TRE.exec(str); if (mm) { it.tx = parseFloat(mm[1]); it.ty = mm[2] == null ? 0 : parseFloat(mm[2]); } else it.tOk = false; }
    }
    return it.tOk;
  }
  function ancestorLinear(el) {
    var A = [1, 0, 0, 1];
    for (var p = el.parentElement; p; p = p.parentElement) {
      var t = getComputedStyle(p).transform;
      if (!t || t === 'none') continue;
      if (t.indexOf('matrix(') !== 0) return null;
      var q = t.slice(7, -1).split(',').map(parseFloat);
      A = [q[0] * A[0] + q[2] * A[1], q[1] * A[0] + q[3] * A[1], q[0] * A[2] + q[2] * A[3], q[1] * A[2] + q[3] * A[3]];
    }
    return A;
  }
  function measureLayer(L) {
    var cr = L.canvas.getBoundingClientRect(), hostRect = L.spec.relTo ? L.spec.relTo().getBoundingClientRect() : cr;
    var m = { live: false, items: [] }, i;
    for (i = 0; i < L.items.length; i++) {
      var it = L.items[i], g = liveGeom(L, it, cr, hostRect, null);
      g.A = ancestorLinear(it.img);
      var ok = inlineShift(it) && g.A;
      if (ok) {   // the computed transform must be exactly the inline translation, or the shortcut would drop a stylesheet transform
        var mt = g.mt, e = 0, f = 0;
        if (mt && mt !== 'none') { var mq = /^matrix\(1, 0, 0, 1, ([^,\s)]+), ([^,\s)]+)\)$/.exec(mt); if (mq) { e = parseFloat(mq[1]); f = parseFloat(mq[2]); } else ok = false; }
        if (ok && (Math.abs(e - it.tx) > 0.01 || Math.abs(f - it.ty) > 0.01)) ok = false;
      }
      if (!ok) { m.live = true; }
      g.ix = it.tx; g.iy = it.ty;
      m.items.push(g);
    }
    return m;
  }
  // this frame's numbers from the stored ones; null when an inline transform changed to something that is not a plain translation
  function cachedGeoms(m, L) {
    var i, g, it, dx, dy;
    for (i = 0; i < L.items.length; i++) if (!inlineShift(L.items[i])) return null;
    for (i = 0; i < L.items.length; i++) {
      it = L.items[i]; g = m.items[i];
      dx = it.tx - g.ix; dy = it.ty - g.iy;
      // the browser reports a rect's left/top as 32-bit floats: round the same way, so the numbers match a live measurement exactly
      g.cx = Math.fround(g.rl + g.A[0] * dx + g.A[2] * dy) + g.hw - g.ox; g.cy = Math.fround(g.rt + g.A[1] * dx + g.A[3] * dy) + g.hh - g.oy;
    }
    return m.items;
  }
  function invalidate() { S.layers.forEach(function (L) { L.m = null; }); }
  // the opening (WAAPI on the flowers' scale, the resort picture's fade and slide) is over once #intro is gone; before that every frame is measured live
  function isSettled() { return !S.intro || S.intro.classList.contains('gone'); }

  function drawLayer(L, t, ph) {
    if (L.dead || !L.gl || L.gl.isContextLost()) return;
    var gl = L.gl, it, i, ready = true;
    for (i = 0; i < L.items.length; i++) if (!itemReady(L.items[i])) ready = false;
    if (!ready) return;
    if (L.spec.holdable && S.hold && (L.warmed || S.noUpload)) return;   // art still invisible: nothing to paint, nothing to upload during the burst
    if (!L.w) sizeLayer(L);
    // a canvas scrolled out of the viewport (the hero scrolls away band by band) is not painted: its pixels are not on screen, and it
    // is painted again, with the right phase, on the first frame it comes back. L.vis comes from an IntersectionObserver (no layout read).
    if (L.warmed && !L.vis) return;
    // Once the opening is over nothing here moves except the two parallax translations app.js writes inline, so the layer's boxes are
    // measured once (measureLayer) and each frame only those inline translations are read: no layout or computed-style read.
    var m = null;
    if (isSettled()) { m = L.m || (L.m = measureLayer(L)); if (m.live) m = null; }
    for (i = 0; i < L.items.length; i++) {
      it = L.items[i];
      if (!it.tex) { it.tex = uploadTex(L, 0, it.img, L.spec.mip, true); it.mtex = uploadTex(L, 1, it.maskImg, false, false); }
    }
    var geo = m ? cachedGeoms(m, L) : null, cr, hostRect;
    if (!geo) { cr = L.canvas.getBoundingClientRect(); hostRect = L.spec.relTo ? L.spec.relTo().getBoundingClientRect() : cr; }
    var amp = L.w / 390 * WIND_STRENGTH;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(L.u.uView, L.w, L.h); gl.uniform3f(L.u.uCv, L.w, L.ch, L.cy0);
    gl.uniform4fv(L.u.uPh, ph.sway); gl.uniform4fv(L.u.uGp, ph.gust); gl.uniform4fv(L.u.uFp, ph.fl);
    gl.uniform3fv(L.u.uEv0, ph.ev[0]); gl.uniform3fv(L.u.uEv1, ph.ev[1]); gl.uniform3fv(L.u.uEv2, ph.ev[2]); gl.uniform3fv(L.u.uEv3, ph.ev[3]); gl.uniform3fv(L.u.uEv4, ph.ev[4]);
    gl.uniform1f(L.u.uAmp, amp);
    for (i = 0; i < L.items.length; i++) {
      it = L.items[i];
      var g = geo ? geo[i] : liveGeom(L, it, cr, hostRect, null);
      var op = g.op, c = g.c, s = g.s, w0 = g.w0, h0 = g.h0, cx = g.cx, cy = g.cy;
      if (g.skip) continue;
      var pad = 36 * amp + 4, hx = (Math.abs(c) * w0 + Math.abs(s) * h0) / 2 + pad, hy = (Math.abs(s) * w0 + Math.abs(c) * h0) / 2 + pad;
      var x0 = Math.max(0, cx - hx), y0 = Math.max(L.cy0, cy - hy), x1 = Math.min(L.w, cx + hx), y1 = Math.min(L.cy0 + L.ch, cy + hy);
      if (it.band) { y0 = Math.max(y0, cy - h0 / 2 + it.band[0] * h0); y1 = Math.min(y1, cy - h0 / 2 + it.band[1] * h0); }
      if (x1 <= x0 || y1 <= y0) continue;
      var K = KINDS[it.kind];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, it.tex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, it.mtex);
      gl.uniform4f(L.u.uBox, x0, y0, x1 - x0, y1 - y0);
      gl.uniform4f(L.u.uRect, cx, cy, w0, h0); gl.uniform2f(L.u.uRot, c, s);
      gl.uniform4f(L.u.uA, K.A[0], K.A[1], K.A[2], K.A[3]);
      gl.uniform4f(L.u.uD, K.D[0], K.D[1], K.D[2], K.D[3]);
      gl.uniform1f(L.u.uOp, Math.min(1, op));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      api.debug.draws++;
    }
    L.warmed = true;
    if (!L.drawn) {
      L.drawn = true;
      L.items.forEach(function (it) { if (it.hide && !it.hidden) { it.prevVis = it.img.style.visibility; it.img.style.visibility = 'hidden'; it.hidden = true; } });
    }
  }

  function visibleNow() { return !document.hidden && S.heroVisible; }

  var api = {
    supported: S.supported,
    debug: {
      draws: 0,
      // test helper: how far the cached numbers are from a fresh live measurement, per layer (null = layer measured live / not cached yet)
      check: function () {
        return S.layers.map(function (L) {
          var m = L.m; if (!m || m.live || !isSettled()) return null;
          var geo = cachedGeoms(m, L); if (!geo) return null;
          var cr = L.canvas.getBoundingClientRect(), hr = L.spec.relTo ? L.spec.relTo().getBoundingClientRect() : cr, d = 0;
          L.items.forEach(function (it, i) { var g = liveGeom(L, it, cr, hr, null), k = geo[i]; ['cx', 'cy', 'c', 's', 'w0', 'h0', 'op'].forEach(function (f) { d = Math.max(d, Math.abs(g[f] - k[f])); }); });
          return { maxAbsDiff: d };
        });
      }
    },

    init: function (opts) {
      opts = opts || {};
      if (!S.destroyed) api.destroy();
      if (!S.supported) return false;
      if (!opts.ignoreReducedMotion && ((window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]rm(=|&|$)/.test(location.search))) return false;   // ?rm=1 (the page's reduced-motion test switch) also turns the wind off
      var hero = opts.hero || document.getElementById('hero'), bou = opts.bou || document.getElementById('bou'),
        palm = opts.palm || document.getElementById('palm'), plate = opts.plate || document.getElementById('plate');
      if (!hero) return false;
      var base = opts.maskBase || 'assets/wind/';
      S.opts = opts; S.hero = hero; S.events = []; S.t = 0; S.destroyed = false; S.active = true; S.layers = [];
      try {
        var flora = (bou && bou.closest('#flora')) || document.getElementById('flora') || hero;
        var plateG = plate && (plate.closest('#plateG') || plate.parentElement);
        var floraItems = [];
        if (bou) floraItems.push({ img: bou, kind: 'bou', hide: true, url: base + 'bou_mask.png' });
        if (palm) floraItems.push({ img: palm, kind: 'palm', hide: true, url: base + 'palm_mask.png' });
        if (floraItems.length) {
          var LF = makeLayer({ mount: function (cv) { flora.appendChild(cv); }, host: function () { return hero; }, mip: true });
          LF.items = floraItems; S.layers.push(LF);
        }
        if (plate && plateG && !opts.noPlate) {
          var LP = makeLayer({ mount: function (cv) { plate.insertAdjacentElement('afterend', cv); }, host: function () { return plateG; }, relTo: function () { return plateG; }, mip: true, holdable: true });
          LP.items = [{ img: plate, kind: 'plate', hide: false, band: [1130 / 1921, 1810 / 1921], url: base + 'plate_mask.png' }]; S.layers.push(LP);
        }
        S.layers.forEach(function (L) { L.items.forEach(function (it) { loadMask(it.url, function (m) { it.maskImg = m; if (!m) fail(L, 'mask ' + it.url); }); }); });
      } catch (e) { S.layers.forEach(function (L) { fail(L, e); }); api.destroy(); return false; }
      // cached boxes: re-measured only when something that can move them changes (width change, fonts, load, a picture or the hero resizing)
      S.intro = document.getElementById('intro'); S.gen++;
      S.iw = window.innerWidth;
      S.onResize = function () { if (window.innerWidth !== S.iw) { S.iw = window.innerWidth; invalidate(); } };   // a height-only change (phone address bar) moves nothing: the hero is svh, and its size is watched below
      S.onLoad = function () { invalidate(); };
      window.addEventListener('resize', S.onResize, { passive: true });
      window.addEventListener('load', S.onLoad, false);
      if (document.fonts && document.fonts.ready) { var gen = S.gen; document.fonts.ready.then(function () { if (gen === S.gen && !S.destroyed) invalidate(); }); }
      if ('ResizeObserver' in window) { S.ro2 = new ResizeObserver(function () { invalidate(); }); S.layers.forEach(function (L) { L.items.forEach(function (it) { S.ro2.observe(it.img); }); }); }
      // a layer whose canvas is more than 80 css px outside the viewport is not painted (the old per-frame rect test used 40 px; the extra margin covers the observer's one-frame delay)
      if ('IntersectionObserver' in window) {
        S.ioL = new IntersectionObserver(function (en) { en.forEach(function (e) { S.layers.forEach(function (L) { if (L.canvas === e.target) L.vis = e.isIntersecting; }); }); }, { rootMargin: '80px 0px 80px 0px', threshold: 0 });
        S.layers.forEach(function (L) { S.ioL.observe(L.canvas); });
      }
      if ('IntersectionObserver' in window) { S.io = new IntersectionObserver(function (en) { S.heroVisible = en[0].isIntersecting; }, { threshold: 0 }); S.io.observe(hero); }
      if ('ResizeObserver' in window) { S.ro = new ResizeObserver(function () { api.resize(); }); S.ro.observe(hero); }
      if (window.matchMedia) { S.rmQ = window.matchMedia('(prefers-reduced-motion: reduce)'); S.rmH = function () { if (S.rmQ.matches) { S.layers.forEach(showOriginals); S.layers.forEach(function (L) { L.canvas.style.display = 'none'; }); S.active = false; } }; if (S.rmQ.addEventListener) S.rmQ.addEventListener('change', S.rmH); }
      S.ok = true; return true;
    },

    // hold(true): the plate layer (invisible until the hero fades in) is not painted; its textures and shader are still warmed once.
    // deferUploads(true): not even that (used while the pearls fly). hold(false) at the moment the art starts to appear.
    hold: function (on) { S.hold = !!on; },
    deferUploads: function (on) { S.noUpload = !!on; },
    rate: function (n) { S.every = Math.max(1, Math.round(n) || 1); },   // draw on every n-th frame() call

    resize: function () { S.layers.forEach(function (L) { L.m = null; if (!L.dead) { try { sizeLayer(L); } catch (e) { } } }); },

    frame: function (seconds) {
      if (S.destroyed || !S.active) return;
      var t = +seconds || 0; S.t = t;
      if (!visibleNow()) return;
      if (S.every > 1 && (++S.n % S.every)) return;   // rate(2): every second frame (the picture still depends only on t)
      var ev = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], n = 0, i;
      for (i = S.events.length - 1; i >= 0 && n < 3; i--) {
        var e = S.events[i], age = t - e.t0;
        if (age < -1e-6 || age > e.dur * 2.5 + 2) continue;
        ev[n++] = [age, e.dur, e.str];
      }
      var br = breezes(t); ev[3] = br[0]; ev[4] = br[1];
      var ph = {
        sway: [phase(t, 3.9, .13), phase(t, 5.3, .61), phase(t, 2.6, .37), phase(t, 7.9, .83)],
        gust: [phase(t, 11.3, .21) * -1, phase(t, 7.1, .55) * -1, phase(t, 17.9, .05) * -1, 0],
        fl: [phase(t, .27, .1), phase(t, .17, .5), phase(t, .43, .9), 2.2],
        ev: ev
      };
      // wave moving to the left: argument is (omega*t + k*x), so use +phase on x; flip sign above
      ph.gust = [-ph.gust[0], -ph.gust[1], -ph.gust[2], 0];
      for (i = 0; i < S.layers.length; i++) {
        var L = S.layers[i];
        try { drawLayer(L, t, ph); } catch (err) { fail(L, err); }
      }
    },

    gust: function (strength, seconds) {
      var s = Math.max(0, Math.min(1.5, strength == null ? 1 : +strength)), d = Math.max(.6, +seconds || 3);
      S.events.push({ t0: S.t, str: s, dur: d }); if (S.events.length > 24) S.events.shift();
    },

    setActive: function (on) {
      S.active = !!on;
      if (!on) { S.layers.forEach(function (L) { if (L.canvas) L.canvas.style.visibility = 'hidden'; showOriginals(L); L.drawn = false; }); }
      else S.layers.forEach(function (L) { if (L.canvas) L.canvas.style.visibility = ''; });
    },

    destroy: function () {
      S.layers.forEach(function (L) {
        showOriginals(L);
        try { var x = L.gl && L.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { }
        if (L.canvas && L.canvas.parentNode) L.canvas.parentNode.removeChild(L.canvas);
      });
      if (S.io) S.io.disconnect(); if (S.ro) S.ro.disconnect(); if (S.ro2) S.ro2.disconnect(); if (S.ioL) S.ioL.disconnect();
      if (S.onResize) window.removeEventListener('resize', S.onResize, { passive: true });
      if (S.onLoad) window.removeEventListener('load', S.onLoad, false);
      S.onResize = S.onLoad = null; S.gen++;
      if (S.rmQ && S.rmH && S.rmQ.removeEventListener) S.rmQ.removeEventListener('change', S.rmH);
      S.layers = []; S.io = S.ro = S.ro2 = S.ioL = null; S.ok = false; S.destroyed = true;
    }
  };
  window.Wind = api;
})();

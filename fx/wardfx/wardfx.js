/* wardfx.js - the Wardrobe backdrop comes alive: waves roll in and the foam washes up the sand, palms and foliage sway in a breeze, clouds drift.
 *
 * Two layers (the four wardrobe pictures share the identical beach; only the couples differ):
 *   1. BACKGROUND PLATE  sections/wardrobe/assets/plate.webp   the beach with nobody on it (tools/wardfx/mkplate.py)
 *   2. PEOPLE            sections/wardrobe/assets/pp_<id>.webp  the couples of one tab as RGBA, shadows included
 * Motion masks: ward_fx.png (R palm/foliage tip weight, G sea, B cloud) and ward_fx2.png (R shore-wash zone, G waterline height, B leafy-ness),
 * made by tools/wardfx/mkmask.py. The shader warps and lights ONLY the plate, then lays the people over it unwarped, so the couples never move.
 *
 * One WebGL canvas per scene, a sibling of the scene <img> inside the same moving/masked .wd-clip, so the tab sweep, the entrance and the
 * data-sfx animations apply to it unchanged (section.js mirrors each img animation onto img._twin). All canvases draw the same plate at the
 * same shared clock, so the old and the new scene always agree on every beach pixel during a sweep; only the couples differ.
 *
 * Anything missing or wrong (reduced motion, no WebGL, asset 404, shader error, context loss): the plain <img> of the scene stays, exactly as before.
 * WebGL2 if present else WebGL1 (the shader is GLSL ES 1.00 so it runs on both). Largest texture 1080x1322. Paused off-screen and when the page is hidden.
 *
 * Every condition that can keep it from running (all reported by ?fxdebug=1):
 *   reduced motion (VWS / html.rm / media query / ?rm=1); no WebGL context at all; shader compile/link error; plate / mask / people file fails to load;
 *   the scene <img> never loads; createImageBitmap missing is NOT a blocker (the <img> is uploaded instead). No deviceMemory / saveData / IntersectionObserver
 *   gate: without IntersectionObserver it simply draws always. Max texture size is checked (needs >= 1322).
 */
(function () {
  'use strict';
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var BASE = SRC ? new URL('../../sections/wardrobe/assets/', SRC).href : 'sections/wardrobe/assets/';
  var DPR_CAP = 3, MAX_W = 1300;
  var DEBUG = /[?&]fxdebug=1/.test(location.search);

  var VS = 'attribute vec2 aP;varying vec2 vUv;void main(){vUv=aP*0.5+0.5;vUv.y=1.0-vUv.y;gl_Position=vec4(aP,0.0,1.0);}';
  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'varying vec2 vUv;uniform sampler2D uPlate,uM1,uM2,uPpl;uniform float uT;',
    'const vec2 D=vec2(1080.0,1322.0);const float TAU=6.2831853;const float HZ=736.0;',
    'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}',
    'float skew(float p){return sin(p+0.55*sin(p+0.6));}',
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float h11(float x){return fract(sin(x*127.1)*43758.5453);}',
    'float vn(float x){float i=floor(x);float f=fract(x);f=f*f*(3.0-2.0*f);return mix(h11(i),h11(i+1.0),f);}',
    'void main(){',
    '  vec2 uv=vUv;vec2 p=uv*D;float t=uT;',
    '  vec3 m=texture2D(uM1,uv).rgb;vec3 n=texture2D(uM2,uv).rgb;',
    '  m*=step(0.03,m);float wz=n.r*step(0.03,n.r);',
    '  float y0=780.0+n.g*160.0;',
    '  vec2 d=vec2(0.0);',
    /* the shore wash: one slow cycle (~6 s): the foam front runs up the sand, hangs, slides back */
    '  float u=fract(t/6.0);',
    '  float adv=u<0.36?ss(0.0,0.36,u):(u<0.46?1.0:1.0-ss(0.46,1.0,u));',
    '  float yf=y0+30.0*adv-2.0;',
    /* palms and foliage: slow skewed sway with a passing gust; frond tips move most, trunks hardly */
    '  if(m.r>0.0){',
    '    float w=pow(m.r,1.15),lag=p.x*0.0021+p.y*0.0012;',
    '    float gf=0.55*sin(t*TAU/11.0+p.x*0.0035-lag)+0.3*sin(t*TAU/7.3+p.x*0.006+0.8)+0.15*sin(t*TAU/4.9+1.7);',
    '    float G=ss(-0.6,0.9,gf);',
    '    float sp=p.x*0.004+p.y*0.005;',
    '    float o=0.62*skew(t*TAU/4.4-lag*1.4+sp)+0.38*skew(t*TAU/3.1-lag*1.9+sp*1.7+1.3);',
    '    float amp=14.0*(0.6+0.8*G)*w;',
    '    d.x=amp*o-5.0*G*w;',
    '    d.y=amp*0.42*sin(t*TAU/5.2-lag*1.6+sp*1.3+0.7)*(0.5+0.5*o);',
    '    float fa=2.6*(0.3+0.7*G)*sqrt(m.r)*(0.35+0.65*n.b);',      /* leaf flutter */
    '    d.x+=fa*sin(t*TAU/1.15+p.x*0.14+p.y*0.08+lag*3.0);',
    '    d.y+=fa*0.7*sin(t*TAU/1.5+p.x*0.07-p.y*0.12);',
    '  }',
    /* sea: layered ripples travelling toward the shore (towards +y), calm at the horizon */
    '  float span=max(y0-HZ,40.0);float dyh=max(p.y-HZ,0.0);float sS=clamp(dyh/span,0.0,1.0);float qq=log(1.0+dyh/26.0)*10.0;',
    '  if(m.g>0.0){',
    '    float a=m.g*(0.15+0.85*pow(sS,0.8));',
    '    float r1=sin(qq-t*1.3+1.4*sin(p.x*0.011+t*0.17));',
    '    float r2=sin(qq*1.9-t*1.8+p.x*0.007+1.7);',
    '    float r3=sin(qq*3.3-t*0.65+p.x*0.019+0.8*sin(p.x*0.031+t*0.2));',
    '    d.x+=a*7.5*(0.5*r1+0.3*r2+0.2*r3);',
    '    d.y+=a*4.4*sin(qq*1.25-t*1.05+p.x*0.005);',
    '  }',
    /* the foam that is already on the plate rides the wash */
    '  d.y+=11.0*adv*wz*(1.0-ss(y0+4.0,y0+34.0,p.y));',
    /* clouds: slow drift */
    '  if(m.b>0.0){',
    '    d.x+=m.b*13.0*sin(t*TAU/26.0+p.y*0.003)+m.b*3.0*sin(t*TAU/16.0+p.x*0.004);',
    '    d.y+=m.b*2.0*sin(t*TAU/22.0+p.x*0.005);',
    '  }',
    '  vec3 c=texture2D(uPlate,uv-d/D,-0.4).rgb;',
    /* sea light: bright crests rolling to the shore, darker troughs, soft glints */
    '  if(m.g>0.0){',
    '    float ph=qq*1.15-t*1.3+0.9*sin(p.x*0.010+t*0.18)+vn(p.x*0.02+qq*0.7)*1.6;',
    '    float cr=pow(0.5+0.5*sin(ph),5.0);',
    '    float k=m.g*(0.25+0.75*sS)*ss(4.0,40.0,dyh);',
    '    c+=vec3(0.80,0.92,1.0)*cr*0.2*k;',
    '    c*=1.0-0.045*(0.5+0.5*sin(ph-1.3))*k;',
    '    vec2 cell=vec2(p.x/17.0,qq*2.1);vec2 ci=floor(cell+vec2(0.0,-t*0.22));vec2 cf=fract(cell+vec2(0.0,-t*0.22))-0.5;',
    '    float hh=h21(ci);float tw=0.5+0.5*sin(t*(0.8+1.4*hh)+hh*40.0);',
    '    float shape=exp(-cf.x*cf.x*16.0)*exp(-cf.y*cf.y*30.0);',
    '    float gl=smoothstep(0.55,1.0,hh)*pow(tw,3.0)*shape*0.6*m.g*ss(0.0,30.0,dyh);',
    '    c=1.0-(1.0-c)*(1.0-vec3(1.0,0.97,0.88)*gl);',
    '  }',
    /* shoreline foam: a lacy white front with a thin trail, wet darker sand behind it */
    '  if(wz>0.0){',
    '    float lace=vn(p.x*0.045+t*0.3)*0.55+vn(p.x*0.13-t*0.5+p.y*0.2)*0.45;',
    '    float edge=smoothstep(0.28,0.72,lace);',
    '    float band=exp(-pow((p.y-yf)/6.0,2.0));',
    '    float trail=exp(-pow((p.y-(yf-14.0))/3.5,2.0))*0.6;',
    '    float fo=(band*(0.45+0.55*edge)+trail*edge)*wz*ss(0.02,0.2,adv);',
    '    float wet=ss(y0-3.0,y0+4.0,p.y)*(1.0-ss(yf-4.0,yf+1.0,p.y))*wz*ss(0.02,0.2,adv);',
    '    c*=1.0-0.075*wet;c+=vec3(-0.01,0.0,0.02)*wet;',
    '    c=mix(c,vec3(0.99,0.995,1.0),clamp(fo,0.0,1.0)*0.9);',
    '  }',
    /* the couples last, unwarped (premultiplied) */
    '  vec4 pp=texture2D(uPpl,uv,-0.4);',
    '  c=pp.rgb+c*(1.0-pp.a);',
    '  gl_FragColor=vec4(c,1.0);',
    '}'
  ].join('\n');

  var inst = [], assets = null, T = 0, last = 0, raf = 0, frozen = false, started = false;
  var info = { state: 'pending', reason: 'waiting for the Wardrobe section', gl: '-', canvas: '-', fps: 0, scenes: 0 };
  var frames = 0, fpsT = 0;
  function say(state, reason) { info.state = state; if (reason != null) info.reason = reason; }

  function reduced() {
    return (window.VWS && VWS.reducedMotion && VWS.reducedMotion()) || document.documentElement.classList.contains('rm') ||
      (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]rm=1/.test(location.search);
  }

  /* ---------- ?fxdebug=1 badge (nothing at all without the flag) ---------- */
  window.FXDBG = window.FXDBG || {};
  window.FXDBG.wardfx = function () {
    return info.state + (info.reason ? ' (' + info.reason + ')' : '') + ' | gl' + info.gl + ' | ' + info.canvas + ' | ' + info.fps + ' fps | scenes ' + info.scenes + '/' + inst.length;
  };
  if (DEBUG) {
    var badge = null;
    var showBadge = function () {
      if (!badge) {
        badge = document.createElement('div');
        badge.style.cssText = 'position:fixed;left:4px;top:4px;z-index:2147483647;max-width:94vw;padding:4px 6px;border-radius:6px;background:rgba(0,0,0,.72);color:#9f9;' +
          'font:10px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;pointer-events:none';
        badge.setAttribute('aria-hidden', 'true');
        (document.body || document.documentElement).appendChild(badge);
      }
      var o = window.FXDBG, lines = [];
      for (var k in o) { if (typeof o[k] === 'function') { try { lines.push(k + ': ' + o[k]()); } catch (e) { lines.push(k + ': ?'); } } }
      badge.textContent = lines.join('\n');
    };
    setInterval(showBadge, 500);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showBadge); else showBadge();
  }

  /* ---------- assets ---------- */
  function loadImg(url) {
    return new Promise(function (res, rej) {
      var im = new Image(); im.decoding = 'async';
      im.onload = function () { res(im); };
      im.onerror = function () { rej(new Error('load ' + url.split('/').pop())); };
      im.src = url;
    });
  }
  /* an ImageBitmap uploads without the slow image read-back path; if the browser has no (or a limited) createImageBitmap the <img> is uploaded as it is */
  function bitmapOf(im, premul) {
    if (!window.createImageBitmap) return Promise.resolve(im);
    return createImageBitmap(im, { premultiplyAlpha: premul ? 'premultiply' : 'none', colorSpaceConversion: 'none' }).then(function (b) { return b; }, function () { return im; });
  }
  var ppCache = {};
  function loadPeople(id) {
    if (!ppCache[id]) ppCache[id] = loadImg(BASE + 'pp_' + id + '.webp').then(function (im) { return bitmapOf(im, true); });
    return ppCache[id];
  }

  /* ---------- one scene = one canvas ---------- */
  function Scene(panel, img, art, clip) {
    this.panel = panel; this.img = img; this.art = art; this.clip = clip; this.id = img.getAttribute('data-p') || '';
    this.cv = null; this.gl = null; this.ok = false; this.on = false; this.lost = false; this.cw = 0; this.ch = 0; this.vis = false; this.pp = null; this.v2 = false;
  }
  Scene.prototype.setup = function () {
    var cv = document.createElement('canvas'); cv.className = 'wd-gl'; cv.setAttribute('aria-hidden', 'true');
    var gl = null, o = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false };
    try { gl = cv.getContext('webgl2', o); } catch (e) {}
    this.v2 = !!gl;
    if (!gl) { try { gl = cv.getContext('webgl', o) || cv.getContext('experimental-webgl', o); } catch (e2) {} }
    if (!gl) throw new Error('no WebGL context');
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 1322) throw new Error('MAX_TEXTURE_SIZE ' + gl.getParameter(gl.MAX_TEXTURE_SIZE) + ' < 1322');
    this.cv = cv; this.gl = gl;
    var me = this;
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); me.lost = true; me.release(); say('fallback', 'WebGL context lost (' + me.id + ')'); });
    cv.addEventListener('webglcontextrestored', function () { try { me.lost = false; me.build(); me.size(true); me.on = false; me.tryOn(); } catch (er) { me.kill(er); } });
    this.build();
    this.clip.insertBefore(cv, this.img.nextSibling);
    this.size(true);
    info.gl = this.v2 ? '2' : '1';
  };
  Scene.prototype.build = function () {
    var gl = this.gl, v2 = this.v2;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s)); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(pr, 0, 'aP'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(pr));
    gl.useProgram(pr); this.pr = pr; this.uT = gl.getUniformLocation(pr, 'uT');
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ['uPlate', 'uM1', 'uM2', 'uPpl'].forEach(function (nm, i) { gl.uniform1i(gl.getUniformLocation(pr, nm), i); });
    function tex(unit, src, premul, mip) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul ? 1 : 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (mip && v2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }   /* WebGL1: non-power-of-two textures cannot be mip-mapped */
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    tex(0, assets.plate, false, true); tex(1, assets.m1, false, false); tex(2, assets.m2, false, false); tex(3, this.pp, true, true);
  };
  Scene.prototype.size = function (force) {
    if (!this.gl || this.lost) return;
    var w = this.art.clientWidth; if (!w) return;
    var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    var pw = Math.max(2, Math.min(MAX_W, Math.round(w * dpr))), ph = Math.round(pw * 1322 / 1080);
    if (!force && pw === this.cw && ph === this.ch) return;
    this.cw = pw; this.ch = ph; this.cv.width = pw; this.cv.height = ph;
    info.canvas = pw + 'x' + ph + ' @dpr' + (window.devicePixelRatio || 1);
    if (this.on) this.draw();
  };
  Scene.prototype.draw = function () {
    if (!this.gl || this.lost) return;
    var gl = this.gl; gl.viewport(0, 0, this.cw, this.ch); gl.uniform1f(this.uT, T); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  /* swap the picture for the canvas only at a quiet moment: nothing animating inside the art, so the canvas and the img agree */
  Scene.prototype.tryOn = function () {
    if (this.on || this.lost || !this.cv) return;
    var running = 0;
    try { running = this.art.getAnimations ? this.art.getAnimations({ subtree: true }).length : 0; } catch (e) {}
    if (running) return;
    this.draw(); this.on = true;
    this.img._twin = this.cv; this.panel.classList.add('wd-glon');
    say('running', '');
  };
  Scene.prototype.release = function () {        /* context lost / failure: the plain picture is shown again */
    this.on = false; this.img._twin = null; this.panel.classList.remove('wd-glon');
  };
  Scene.prototype.kill = function (err) {
    this.release(); this.ok = false;
    if (this.cv && this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
    say('fallback', (err && err.message) || 'error');
    try { console.warn('wardfx', err); } catch (e) {}
  };
  Scene.prototype.shown = function () { return this.on && (this.panel.classList.contains('is-on') || this.panel.classList.contains('is-leaving')); };

  function loop(ts) {
    raf = 0; if (document.hidden || frozen) return;
    if (last) T = (T + Math.min(0.1, (ts - last) / 1000)) % 3600; last = ts;
    for (var i = 0; i < inst.length; i++) {
      var s = inst[i]; if (!s.ok) continue;
      if (!s.on) s.tryOn();
      if (s.vis && s.shown()) { s.draw(); frames++; }
    }
    if (!fpsT) fpsT = ts;
    if (ts - fpsT >= 1000) { info.fps = Math.round(frames * 1000 / (ts - fpsT)); frames = 0; fpsT = ts; }
    raf = requestAnimationFrame(loop);
  }
  function go() { if (!raf && !frozen && !document.hidden && inst.some(function (s) { return s.vis; })) { last = 0; fpsT = 0; frames = 0; raf = requestAnimationFrame(loop); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; info.fps = 0; }

  function start(sec) {
    if (started) return; started = true;
    say('pending', 'loading the plate and masks');
    var panels = [].slice.call(sec.querySelectorAll('.wd-panel'));
    Promise.all([loadImg(BASE + 'plate.webp'), loadImg(BASE + 'ward_fx.png'), loadImg(BASE + 'ward_fx2.png')]).then(function (a) {
      return Promise.all([bitmapOf(a[0], false), bitmapOf(a[1], false), bitmapOf(a[2], false)]);
    }).then(function (b) {
      assets = { plate: b[0], m1: b[1], m2: b[2] };
      run(panels);
    }, function (err) { say('fallback', (err && err.message) || 'asset load failed'); });
  }

  function run(panels) {
    /* the tab on screen first, then the others */
    var order = panels.slice().sort(function (a, b) { return (b.classList.contains('is-on') ? 1 : 0) - (a.classList.contains('is-on') ? 1 : 0); });
    order.forEach(function (p) {
      var img = p.querySelector('.wd-layer'), art = p.querySelector('.wd-art'), clip = p.querySelector('.wd-clip');
      if (!img || !art || !clip) return;
      var s = new Scene(p, img, art, clip); inst.push(s); info.scenes = 0;
      function ready() {
        if (s.ok || s.pending || !img.naturalWidth) return; s.pending = true;
        loadPeople(s.id).then(function (pp) {
          s.pp = pp;
          try { s.setup(); s.ok = true; info.scenes = inst.filter(function (x) { return x.ok; }).length; go(); }
          catch (er) { s.kill(er); }
        }, function (er) { s.kill(er); });
      }
      if (img.complete && img.naturalWidth) ready(); else img.addEventListener('load', ready, { once: true });
      if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { s.vis = es[es.length - 1].isIntersecting; s.vis ? go() : (inst.some(function (x) { return x.vis; }) || stop()); }, { rootMargin: '80px' }).observe(art);
      else s.vis = true;
      if ('ResizeObserver' in window) new ResizeObserver(function () { s.size(false); }).observe(art);
    });
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : go(); });
    window.WardFx = {
      scenes: inst, stop: function () { frozen = true; stop(); }, go: function () { frozen = false; go(); },
      setTime: function (t) { T = t; inst.forEach(function (s) { if (s.on) s.draw(); }); },
      sync: function () { inst.forEach(function (s) { if (s.on && s.shown()) s.draw(); }); }   /* section.js calls this as a scene is about to be shown */
    };
    setTimeout(function () {                    /* nothing came up after a while: say why */
      if (info.state === 'pending') say('fallback', inst.length ? 'no scene became ready (images not loaded?)' : 'no panels found');
    }, 15000);
  }

  function init() {
    if (reduced()) { say('fallback', 'reduced motion'); return; }
    var tries = 0;
    (function look() {
      var sec = document.getElementById('wardrobe');
      if (sec && sec.querySelector('.wd-panel .wd-layer')) return start(sec);
      if (++tries < 80) setTimeout(look, 250); else say('fallback', 'wardrobe section never mounted');
    })();
  }
  if (window.VWS && VWS.onOpen) VWS.onOpen(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

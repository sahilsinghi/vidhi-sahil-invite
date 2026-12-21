/* beach.js - the Countdown beach comes alive: gentle sea ripple + glints, palm breeze, sunset glow.
 * One WebGL canvas laid exactly over `.cd-beach` (which keeps the painted background as the fallback).
 * Masks: sections/countdown/assets/beach_sway.png (R tip weight, G lag, B flutter), beach_sea.png (R water).
 * Made by tools/beach/mkmask.py. Starts after the opening (VWS.onOpen); paused off-screen / tab hidden.
 * Reduced motion or no WebGL: nothing happens, the painted image stays. No per-frame layout reads. */
(function () {
  'use strict';
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var BASE = SRC ? new URL('../../sections/countdown/assets/', SRC).href : 'sections/countdown/assets/';
  var W0 = 1080, H0 = 921, DPR_CAP = 2, MAX_W = 1400;
  var q = new URLSearchParams(location.search);

  var VS = 'attribute vec2 aP;varying vec2 vUv;void main(){vUv=aP*0.5+0.5;vUv.y=1.0-vUv.y;gl_Position=vec4(aP,0.0,1.0);}';
  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'varying vec2 vUv;uniform sampler2D uImg,uSway,uSea;uniform float uT,uGl,uMo;uniform vec2 uDim;',
    'const vec2 D=vec2(1080.0,921.0);',
    'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}',
    'float skew(float p){return sin(p+0.55*sin(p+0.6));}',
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'void main(){',
    '  vec2 uv=vUv;vec2 p=uv*D;float t=uT;const float TAU=6.2831853;',
    '  vec3 sw=texture2D(uSway,uv).rgb;float sea=texture2D(uSea,uv).r;',
    '  vec2 d=vec2(0.0);',
    // ---- palms / flowers: slow skewed sway with a passing gust, flutter grows with the gust, weight grows to the tip
    '  if(sw.r>0.01){',
    '    float w=pow(sw.r,1.4),lag=sw.g;',
    '    float gf=0.55*sin(t*TAU/11.0+p.x*0.0035-lag)+0.3*sin(t*TAU/7.3+p.x*0.006+0.8)+0.15*sin(t*TAU/4.9+1.7);',
    '    float G=ss(-0.6,0.9,gf);',                          // 0..1 gustiness
    '    float sp=p.x*0.004+p.y*0.006;',
    '    float o=0.62*skew(t*TAU/4.6-lag*1.4+sp)+0.38*skew(t*TAU/3.3-lag*1.9+sp*1.7+1.3);',
    '    float amp=8.0*(0.55+0.75*G)*w;',
    '    d.x=amp*o-3.0*G*w;',                                // gust pushes toward the land (left)
    '    d.y=amp*0.45*sin(t*TAU/5.2-lag*1.6+sp*1.3+0.7)*(0.5+0.5*o);',
    '    float fa=1.1*(0.3+0.7*G)*sw.b*sqrt(sw.r);',
    '    d.x+=fa*sin(t*TAU/1.15+p.x*0.14+p.y*0.08+lag*3.0);',
    '    d.y+=fa*0.7*sin(t*TAU/1.5+p.x*0.07-p.y*0.12);',
    '  }',
    // ---- sea: layered ripples travelling toward the shore, calmer at the horizon
    '  float s=clamp((p.y-506.0)/170.0,0.0,1.0);',
    '  if(sea>0.01){',
    '    float qq=log(1.0+(p.y-506.0)/26.0)*10.0;',
    '    float a=sea*(0.1+0.9*pow(s,0.8));',
    '    float r1=sin(qq-t*0.8+1.4*sin(p.x*0.011+t*0.17));',
    '    float r2=sin(qq*1.9-t*1.15+p.x*0.007+1.7);',
    '    float r3=sin(qq*3.3-t*0.55+p.x*0.019+0.8*sin(p.x*0.031+t*0.2));',
    '    d.x+=a*3.0*(0.5*r1+0.3*r2+0.2*r3)*uMo;',
    '    d.y+=a*1.8*sin(qq*1.25-t*0.7+p.x*0.005)*uMo;',
    '  }',
    '  vec4 c=texture2D(uImg,uv-d/D);',
    '  vec3 add=vec3(0.0);float aa=0.0;',
    // ---- sunset glow, breathing over 7 s
    '  float br=0.5+0.5*sin(t*TAU/7.0);',
    '  vec2 sp0=vec2(765.0,470.0);vec2 e=(p-sp0)/vec2(1.45,1.0);float r=length(e);',
    '  float rad=125.0+28.0*br;',
    '  float glow=exp(-pow(r/rad,2.0))*(0.05+0.05*br)+exp(-pow(r/45.0,2.0))*(0.05+0.04*br);',
    '  glow*=1.0-0.55*ss(500.0,640.0,p.y)*(1.0-sea);',     // below the horizon only the water takes the light
    '  add+=vec3(1.0,0.80,0.48)*glow*uGl;aa=max(aa,glow*uGl);',
    // horizon shimmer: faint warm light travelling along the horizon
    '  float hz=exp(-pow((p.y-505.0)/5.5,2.0))*exp(-pow((p.x-770.0)/330.0,2.0));',
    '  float hs=0.5+0.5*sin(p.x*0.035-t*0.8+1.2*sin(p.x*0.011+t*0.3));hs*=0.5+0.5*sin(p.x*0.013+t*0.45);',
    '  add+=vec3(1.0,0.86,0.58)*hz*(0.05+0.13*hs)*uGl;',
    // ---- sun path glints on the water
    '  if(sea>0.01){',
    '    float dy=p.y-506.0;',
    '    float cx=768.0+dy*0.06,hw=20.0+dy*0.6;',
    '    float pathW=exp(-pow((p.x-cx)/hw,2.0))*(1.0-ss(120.0,175.0,dy));',
    '    float qq2=log(1.0+dy/26.0)*10.0;',
    '    float band=pathW*(0.45+0.55*sin(qq2*2.2-t*1.0+sin(p.x*0.02)))*0.14;',
    '    vec2 cell=vec2(p.x/22.0,qq2*1.9);vec2 ci=floor(cell+vec2(0.0,-t*0.18));vec2 cf=fract(cell+vec2(0.0,-t*0.18))-0.5;',
    '    float hh=h21(ci);float tw=0.5+0.5*sin(t*(0.7+1.3*hh)+hh*40.0);',
    '    float shape=exp(-cf.x*cf.x*14.0)*exp(-cf.y*cf.y*26.0);',
    '    float sp1=smoothstep(0.45,1.0,hh)*pow(tw,3.0)*shape;',
    '    float wide=exp(-pow((p.x-cx)/(hw*2.4+40.0),2.0))*0.45+0.0;',
    '    float gl2=(band+sp1*(pathW*0.55+wide*0.3))*sea*smoothstep(0.0,0.04,dy);',
    '    add+=vec3(1.0,0.93,0.78)*gl2*uGl;aa=max(aa,gl2*uGl);',
    '  }',
    '  vec3 col=1.0-(1.0-c.rgb)*(1.0-add);',
    '  gl_FragColor=vec4(col,max(c.a,aa));',
    '}'
  ].join('\n');

  function init() {
    (window.FXDBG = window.FXDBG || {}).beach = function () { return 'not running (no host / reduced motion / no IntersectionObserver / no WebGL / assets not loaded)'; };   // ?fxdebug=1 badge (fx/wardfx)
    var host = document.querySelector('#countdown .cd-beach');
    if (!host || host.querySelector('canvas.cd-gl')) return;
    if (window.VWS && VWS.reducedMotion()) return;
    if (!('IntersectionObserver' in window)) return;
    var cv = document.createElement('canvas');
    cv.className = 'cd-gl'; cv.setAttribute('aria-hidden', 'true');
    var gl = null;
    try {
      var o = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
      gl = cv.getContext('webgl2', o) || cv.getContext('webgl', o);
    } catch (e) {}
    if (!gl) return;
    var isGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

    var prog, U = {}, texs = [], imgs = {}, ready = false, drawn = false, lost = false;
    var cw = 0, ch = 0, vis = false, raf = 0, last = 0, T = 0;
    window.FXDBG.beach = function () { return !ready ? 'pending / fallback (assets or build failed)' : lost ? 'fallback (context lost)' : (vis && !document.hidden ? 'running' : 'paused') + ' | gl' + (isGL2 ? 2 : 1) + ' | ' + cw + 'x' + ch; };

    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function build() {
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(prog, 0, 'aP'); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      ['uImg', 'uSway', 'uSea', 'uT', 'uGl', 'uMo', 'uDim'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uSway, 1); gl.uniform1i(U.uSea, 2);
      gl.uniform1f(U.uGl, 1); gl.uniform1f(U.uMo, 1);
      uploadAll();
    }
    function upload(unit, img, premul, mip) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul ? 1 : 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (mip && isGL2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      texs.push(t);
    }
    function uploadAll() { texs = []; upload(0, imgs.img, true, true); upload(1, imgs.sway, false, false); upload(2, imgs.sea, false, false); }

    function fail() {                         // anything goes wrong: static painted image stays
      stop(); host.classList.remove('gl'); if (cv.parentNode) cv.parentNode.removeChild(cv);
    }
    function size(w) {
      var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      var pw = Math.max(2, Math.min(MAX_W, Math.round(w * dpr))), ph = Math.round(pw * H0 / W0);
      if (pw === cw && ph === ch) return;
      cw = pw; ch = ph; cv.width = cw; cv.height = ch;
      if (ready && !lost) { gl.viewport(0, 0, cw, ch); draw(); }
    }
    function draw() {
      gl.viewport(0, 0, cw, ch);
      gl.uniform1f(U.uT, T); gl.uniform2f(U.uDim, cw, ch);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!drawn) { drawn = true; host.classList.add('gl'); }
    }
    function loop(ts) {
      raf = 0; if (!vis || document.hidden || lost) return;
      if (last) T = (T + Math.min(0.1, (ts - last) / 1000)) % 3600; last = ts;
      draw(); raf = requestAnimationFrame(loop);
    }
    function go() { if (ready && vis && !document.hidden && !lost && !raf) { last = 0; raf = requestAnimationFrame(loop); } }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

    new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; vis ? go() : stop(); }, { rootMargin: '60px' }).observe(host);
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : go(); });
    if ('ResizeObserver' in window) new ResizeObserver(function (es) { size(es[es.length - 1].contentRect.width); }).observe(host);
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; stop(); host.classList.remove('gl'); drawn = false; });
    cv.addEventListener('webglcontextrestored', function () {
      try { lost = false; build(); draw(); go(); } catch (er) { fail(); }
    });

    var n = 0, names = { img: 'beach.webp', sway: 'beach_sway.png', sea: 'beach_sea.png' };
    Object.keys(names).forEach(function (k) {
      var im = new Image(); im.decoding = 'async';
      im.onload = function () {
        imgs[k] = im;
        if (++n < 3) return;
        try {
          host.appendChild(cv); size(host.clientWidth || host.getBoundingClientRect().width || 390);
          build(); ready = true; draw(); go();
        } catch (er) { console.warn('beach.js', er); fail(); }
      };
      im.onerror = fail;
      im.src = BASE + names[k];
    });
    window.BeachFx = { canvas: cv, setTime: function (t) { T = t; if (ready) draw(); }, stop: stop, go: go };
  }

  if (window.VWS && VWS.onOpen) VWS.onOpen(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

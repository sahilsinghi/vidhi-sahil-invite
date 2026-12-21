/* wardfx.js - the Wardrobe backdrop comes alive: palms and foliage sway, small waves roll in with glints, clouds drift.
 * The couples and their clothes never move: sections/wardrobe/assets/ward_fx.png (made by tools/wardfx/mkmask.py) is 0 on and
 * around every person in all four scenes (R palm/foliage weight, G sea, B cloud drift), and every displacement is multiplied by it.
 * One WebGL2 canvas per scene, a sibling of the scene <img> inside the same moving/masked .wd-clip, so the tab sweep, the entrance
 * and the data-sfx animations apply to it unchanged (section.js mirrors each img animation onto img._twin).
 * One shared clock and one rAF loop draw every visible canvas, so the old and new scenes match exactly during a sweep.
 * No WebGL2, reduced motion, context loss or any error: the plain <img> stays. Paused off-screen and when the tab is hidden. */
(function () {
  'use strict';
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var MASK = SRC ? new URL('../../sections/wardrobe/assets/ward_fx.png', SRC).href : 'sections/wardrobe/assets/ward_fx.png';
  var DPR_CAP = 2, MAX_W = 1300;

  var VS = '#version 300 es\nin vec2 aP;out vec2 vUv;void main(){vUv=aP*0.5+0.5;vUv.y=1.0-vUv.y;gl_Position=vec4(aP,0.0,1.0);}';
  var FS = [
    '#version 300 es', 'precision highp float;', 'in vec2 vUv;out vec4 oC;',
    'uniform sampler2D uImg,uMask;uniform float uT;',
    'const vec2 D=vec2(1080.0,1322.0);const float TAU=6.2831853;',
    'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}',
    'float skew(float p){return sin(p+0.55*sin(p+0.6));}',
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'void main(){',
    '  vec2 uv=vUv;vec2 p=uv*D;float t=uT;',
    '  vec3 m=texture(uMask,uv).rgb;m*=step(0.03,m);',          // exactly 0 wherever the mask is (nearly) 0: people stay pixel-identical
    '  vec2 d=vec2(0.0);',
    // palms and foliage: slow skewed sway with a passing gust; frond tips move most, trunks (weight 0) not at all
    '  if(m.r>0.0){',
    '    float w=pow(m.r,1.2),lag=p.x*0.0021+p.y*0.0012;',
    '    float gf=0.55*sin(t*TAU/11.0+p.x*0.0035-lag)+0.3*sin(t*TAU/7.3+p.x*0.006+0.8)+0.15*sin(t*TAU/4.9+1.7);',
    '    float G=ss(-0.6,0.9,gf);',
    '    float sp=p.x*0.004+p.y*0.005;',
    '    float o=0.62*skew(t*TAU/4.6-lag*1.4+sp)+0.38*skew(t*TAU/3.3-lag*1.9+sp*1.7+1.3);',
    '    float amp=9.2*(0.6+0.75*G)*w;',
    '    d.x=amp*o-3.4*G*w;',
    '    d.y=amp*0.42*sin(t*TAU/5.2-lag*1.6+sp*1.3+0.7)*(0.5+0.5*o);',
    '    float fa=1.7*(0.3+0.7*G)*sqrt(m.r);',                  // small leaf flutter
    '    d.x+=fa*sin(t*TAU/1.15+p.x*0.14+p.y*0.08+lag*3.0);',
    '    d.y+=fa*0.7*sin(t*TAU/1.5+p.x*0.07-p.y*0.12);',
    '  }',
    // sea: layered ripples travelling toward the shore (towards +y), calm at the horizon
    '  if(m.g>0.0){',
    '    float dy=max(p.y-742.0,0.0),s=clamp(dy/130.0,0.0,1.0);',
    '    float qq=log(1.0+dy/26.0)*10.0;',
    '    float a=m.g*(0.15+0.85*pow(s,0.8));',
    '    float r1=sin(qq-t*1.15+1.4*sin(p.x*0.011+t*0.17));',
    '    float r2=sin(qq*1.9-t*1.6+p.x*0.007+1.7);',
    '    float r3=sin(qq*3.3-t*0.55+p.x*0.019+0.8*sin(p.x*0.031+t*0.2));',
    '    d.x+=a*4.6*(0.5*r1+0.3*r2+0.2*r3);',
    '    d.y+=a*3.2*sin(qq*1.25-t*0.95+p.x*0.005);',
    '  }',
    // clouds: very slow drift
    '  if(m.b>0.0){',
    '    d.x+=m.b*9.5*sin(t*TAU/30.0+p.y*0.003)+m.b*2.4*sin(t*TAU/18.0+p.x*0.004);',
    '    d.y+=m.b*1.6*sin(t*TAU/25.0+p.x*0.005);',
    '  }',
    '  vec4 c=texture(uImg,uv-d/D,-0.35);',
    // soft glints on the water only
    '  float gl=0.0;',
    '  if(m.g>0.0){',
    '    float dy=max(p.y-742.0,0.0),qq2=log(1.0+dy/26.0)*10.0;',
    '    vec2 cell=vec2(p.x/17.0,qq2*2.1);vec2 ci=floor(cell+vec2(0.0,-t*0.22));vec2 cf=fract(cell+vec2(0.0,-t*0.22))-0.5;',
    '    float hh=h21(ci);float tw=0.5+0.5*sin(t*(0.8+1.4*hh)+hh*40.0);',
    '    float shape=exp(-cf.x*cf.x*16.0)*exp(-cf.y*cf.y*30.0);',
    '    gl=smoothstep(0.55,1.0,hh)*pow(tw,3.0)*shape*0.55*m.g*smoothstep(0.0,30.0,dy);',
    '  }',
    '  vec3 col=1.0-(1.0-c.rgb)*(1.0-vec3(1.0,0.97,0.88)*gl*c.a);',
    '  oC=vec4(col,c.a);',
    '}'
  ].join('\n');

  var inst = [], maskImg = null, maskBmp = null, T = 0, last = 0, raf = 0, frozen = false, started = false, hiddenPage = false;

  function reduced() {
    return (window.VWS && VWS.reducedMotion && VWS.reducedMotion()) || document.documentElement.classList.contains('rm') ||
      (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || /[?&]rm=1/.test(location.search);
  }

  function Scene(panel, img, art, clip) {
    this.panel = panel; this.img = img; this.art = art; this.clip = clip;
    this.cv = null; this.gl = null; this.ok = false; this.on = false; this.lost = false; this.cw = 0; this.ch = 0; this.vis = false;
  }
  Scene.prototype.setup = function () {
    var cv = document.createElement('canvas'); cv.className = 'wd-gl'; cv.setAttribute('aria-hidden', 'true');
    var gl = null;
    try { gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch (e) {}
    if (!gl) return false;
    this.cv = cv; this.gl = gl;
    var me = this;
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); me.lost = true; me.release(); });
    cv.addEventListener('webglcontextrestored', function () { try { me.lost = false; me.build(); me.size(true); me.on = false; me.tryOn(); } catch (er) { me.kill(); } });
    this.build();
    this.clip.insertBefore(cv, this.img.nextSibling);
    this.size(true);
    return true;
  };
  Scene.prototype.build = function () {
    var gl = this.gl;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(pr, 0, 'aP'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); this.pr = pr; this.uT = gl.getUniformLocation(pr, 'uT');
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(gl.getUniformLocation(pr, 'uImg'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'uMask'), 1);
    function tex(unit, src, premul, mip) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul ? 1 : 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    tex(0, this.bmp || this.img, true, true); tex(1, maskBmp || maskImg, false, false);
  };
  Scene.prototype.size = function (force) {
    if (!this.gl || this.lost) return;
    var w = this.art.clientWidth; if (!w) return;
    var dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    var pw = Math.max(2, Math.min(MAX_W, Math.round(w * dpr))), ph = Math.round(pw * 1322 / 1080);
    if (!force && pw === this.cw && ph === this.ch) return;
    this.cw = pw; this.ch = ph; this.cv.width = pw; this.cv.height = ph;
    if (this.on) this.draw();
  };
  Scene.prototype.draw = function () {
    if (!this.gl || this.lost) return;
    var gl = this.gl; gl.viewport(0, 0, this.cw, this.ch); gl.uniform1f(this.uT, T); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  /* swap the picture for the canvas only at a quiet moment: nothing animating inside the art, so the canvas and the img agree */
  Scene.prototype.tryOn = function () {
    if (this.on || this.lost || !this.cv) return;
    var running = this.art.getAnimations ? this.art.getAnimations({ subtree: true }).length : 0;
    if (running) return;
    this.draw(); this.on = true;
    this.img._twin = this.cv; this.panel.classList.add('wd-glon');
  };
  Scene.prototype.release = function () {        /* context lost / failure: the plain picture is shown again */
    this.on = false; this.img._twin = null; this.panel.classList.remove('wd-glon');
  };
  Scene.prototype.kill = function () {
    this.release(); this.ok = false;
    if (this.cv && this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
  };
  Scene.prototype.shown = function () { return this.on && (this.panel.classList.contains('is-on') || this.panel.classList.contains('is-leaving')); };

  function loop(ts) {
    raf = 0; if (document.hidden || frozen) return;
    if (last) T = (T + Math.min(0.1, (ts - last) / 1000)) % 3600; last = ts;
    var any = false;
    for (var i = 0; i < inst.length; i++) {
      var s = inst[i]; if (!s.ok) continue;
      if (!s.on) s.tryOn();
      if (s.vis && s.shown()) { s.draw(); any = true; }
    }
    raf = requestAnimationFrame(loop);
  }
  function go() { if (!raf && !frozen && !document.hidden && inst.some(function (s) { return s.vis; })) { last = 0; raf = requestAnimationFrame(loop); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  function start(sec) {
    if (started) return; started = true;
    var panels = [].slice.call(sec.querySelectorAll('.wd-panel'));
    var im = new Image(); im.decoding = 'async';
    im.onerror = function () {};
    im.onload = function () {
      maskImg = im;
      if (window.createImageBitmap) createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(function (bm) { maskBmp = bm; run(); }, run); else run();
    };
    function run() {
      panels.forEach(function (p) {
        var img = p.querySelector('.wd-layer'), art = p.querySelector('.wd-art'), clip = p.querySelector('.wd-clip');
        if (!img || !art || !clip) return;
        var s = new Scene(p, img, art, clip); inst.push(s);
        function ready() {
          if (s.ok || s.pending || !img.naturalWidth) return; s.pending = true;
          function fin() {
            try { if (!s.setup()) return; s.ok = true; go(); }
            catch (er) { console.warn('wardfx', er); s.kill(); }
          }
          /* an ImageBitmap uploads without the slow image read-back path (and its driver warning) */
          if (window.createImageBitmap) createImageBitmap(img, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }).then(function (bm) { s.bmp = bm; fin(); }, fin);
          else fin();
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
    }
    im.src = MASK;
  }

  function init() {
    if (reduced()) return;
    var tries = 0;
    (function look() {
      var sec = document.getElementById('wardrobe');
      if (sec && sec.querySelector('.wd-panel .wd-layer')) return start(sec);
      if (++tries < 80) setTimeout(look, 250);
    })();
  }
  if (window.VWS && VWS.onOpen) VWS.onOpen(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

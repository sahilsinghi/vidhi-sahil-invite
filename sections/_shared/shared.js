/* window.VWS: tiny helper for page sections. Load after base.css, before section.js files. */
(function(){
  var secs={}, fired=false, cbs=[], mounted=false;
  var q=new URLSearchParams(location.search);
  document.documentElement.classList.add('js');
  function reducedMotion(){
    return !!(q.has('rm')||document.documentElement.classList.contains('rm')||
      (window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches));
  }
  function onOpen(fn){ if(fired) fn(); else cbs.push(fn); }
  document.addEventListener('vws:open',function(){
    if(fired) return; fired=true;
    cbs.splice(0).forEach(function(f){ try{f();}catch(e){console.error(e);} });
  });
  function mountOne(n){
    var s=secs[n]; if(!s||s.done) return;
    var el=document.getElementById(n); if(!el) return;
    s.done=true;
    try{ if(s.def.mount) s.def.mount(el); }catch(e){ console.error('VWS mount '+n,e); }
    if(s.def.onOpen) onOpen(function(){ try{s.def.onOpen(el);}catch(e){console.error(e);} });
  }
  function mountAll(){ mounted=true; Object.keys(secs).forEach(mountOne); }
  function register(name,def){
    secs[name]={def:def||{},done:false};
    if(mounted) mountOne(name);
  }
  function section(name){ return document.getElementById(name); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',mountAll); else mountAll();
  window.VWS={register:register,onOpen:onOpen,reducedMotion:reducedMotion,section:section};
})();

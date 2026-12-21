/* Adds .in to [data-reveal] once; fires 'vws:section' ({detail:{id}}) on document when each .sec first enters.
   Load LAST (after all section.js). Re-scans after mount, so JS-built [data-reveal] elements work. */
(function(){
  var rm=window.VWS?VWS.reducedMotion():false;
  var seenSec={}, dio=null, io=null, sio=null, watched=new WeakSet();
  function fire(el){ var id=el.id||el.getAttribute('data-charm'); if(id&&!seenSec[id]){seenSec[id]=1;
    document.dispatchEvent(new CustomEvent('vws:section',{detail:{id:id}}));} }
  function prep(e){ var k=e.children; for(var i=0;i<k.length;i++) k[i].style.setProperty('--i',i); }
  function words(e){ // wrap words of every text node in .rv-w spans (text stays real and selectable)
    var n=0, w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT), t, list=[];
    while((t=w.nextNode())) if(t.nodeValue.trim()) list.push(t);
    list.forEach(function(t){ var f=document.createDocumentFragment();
      t.nodeValue.split(/(\s+)/).forEach(function(p){ if(!p) return;
        if(/^\s+$/.test(p)) f.appendChild(document.createTextNode(p));
        else { var s=document.createElement('span'); s.className='rv-w'; s.style.setProperty('--i',n++); s.textContent=p; f.appendChild(s); } });
      t.parentNode.replaceChild(f,t); });
  }
  var lio=null;
  function loops(){ // pause [data-loop] animations while off-screen
    var ls=document.querySelectorAll('[data-loop]:not([data-lw])'); if(!ls.length||!('IntersectionObserver' in window)) return;
    if(!lio) lio=new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('off',!e.isIntersecting);});},{rootMargin:'80px'});
    ls.forEach(function(e){e.setAttribute('data-lw','1');e.classList.add('off');lio.observe(e);});
  }
  function scan(){
    loops();
    document.querySelectorAll('[data-reveal="words"]:not([data-sp])').forEach(function(e){e.setAttribute('data-sp','1');words(e);});
    document.querySelectorAll('[data-reveal="stagger"]:not([data-sp])').forEach(function(e){e.setAttribute('data-sp','1');prep(e);});
    var rs=document.querySelectorAll('[data-reveal]:not(.in)'), ss=document.querySelectorAll('.sec');
    if(rm||!('IntersectionObserver' in window)){
      rs.forEach(function(e){e.classList.add('in');}); ss.forEach(fire); return;
    }
    if(!io){
      io=new IntersectionObserver(function(es){es.forEach(function(e){
        if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.1});
      sio=new IntersectionObserver(function(es){es.forEach(function(e){
        if(e.isIntersecting){fire(e.target);sio.unobserve(e.target);}});},{threshold:.1});
    }
    if(!dio) dio=new IntersectionObserver(function(es){es.forEach(function(e){
        if(e.isIntersecting){e.target.classList.add('in');dio.unobserve(e.target);}});},{threshold:0,rootMargin:'0px 0px -10% 0px'});
    rs.forEach(function(e){ if(!watched.has(e)){watched.add(e);(e.getAttribute('data-reveal')==='draw'?dio:io).observe(e);} });
    ss.forEach(function(e){ if(!watched.has(e)){watched.add(e);sio.observe(e);} });
  }
  function go(){ scan(); setTimeout(scan,0); VWS.onOpen(scan); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',go); else go();
})();

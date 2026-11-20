/* Fiqi Group — shared page behaviour: sticky nav, scroll reveals, count-up
   stats, toast helper, and the "get involved" shortcuts. Loaded by both
   index.html and diiwaanka-ceelasha.html; every block is a no-op when the
   elements it targets are absent from the page. */
(function(){
  "use strict";
  // nav scroll
  var nav = document.getElementById('nav');
  if (nav) {
    var onScroll = function(){ nav.classList.toggle('scrolled', window.scrollY > 8); };
    onScroll(); window.addEventListener('scroll', onScroll, {passive:true});
  }

  // reveal on scroll
  var io = new IntersectionObserver(function(es){
    es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } });
  }, {threshold:.12});
  document.querySelectorAll('.fade-up').forEach(function(el){ io.observe(el); });

  // count-up
  var counted = new IntersectionObserver(function(es){
    es.forEach(function(e){
      if(!e.isIntersecting) return;
      var el = e.target, target = parseFloat(el.dataset.count), suf = el.dataset.suf || "";
      var v = 0, steps = 38, inc = target/steps;
      var t = setInterval(function(){
        v += inc; if(v >= target){ v = target; clearInterval(t); }
        el.textContent = Math.round(v) + suf;
      }, 26);
      counted.unobserve(el);
    });
  }, {threshold:.5});
  document.querySelectorAll('[data-count]').forEach(function(el){ counted.observe(el); });

  // toast helper
  var toastT;
  function toast(msg){
    var el = document.getElementById('toast');
    if (!el) return;
    el.innerHTML = '<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.4"/><path d="m6.8 10.2 2.2 2.2 4.3-4.5"/></svg>' + msg;
    el.style.opacity = '1'; el.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(toastT);
    toastT = setTimeout(function(){ el.style.opacity='0'; el.style.transform='translateX(-50%) translateY(20px)'; }, 2800);
  }

  // Expose the toast so the Supabase modules (js/contact-form.js, js/wells.js)
  // can report success and failure with the same UI.
  window.fxToast = toast;

  // get-involved ways
  document.querySelectorAll('.way').forEach(function(w){
    w.addEventListener('click', function(){
      var b = w.querySelector('b');
      var t = b ? b.textContent : '';
      var target = document.getElementById('contact');
      if (target) target.scrollIntoView();
      toast(t + ' — buuxi foomka hoose');
    });
  });
})();

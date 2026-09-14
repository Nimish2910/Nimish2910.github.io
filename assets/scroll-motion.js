(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 860px), (pointer: coarse)');
  // Never animate the lab, its controls, or the hero text containing it.
  const elements = [...document.querySelectorAll('section .reveal, .interlude-inner > *')];
  const items = elements.map(el => ({el, progress:0, shift:0, finished:false}));
  const hero = document.querySelector('.hero');
  const coast = document.querySelector('.interlude');
  let pending = false;
  const clamp = x => Math.max(0,Math.min(1,x));
  function reveal(item) {
    item.progress=1;item.shift=0;item.finished=true;
    item.el.style.removeProperty('--scroll-opacity');
    item.el.style.removeProperty('--scroll-shift');
    item.el.classList.remove('scroll-reveal');
  }
  function update() {
    pending=false;
    if(reduced.matches) {
      items.forEach(reveal);
      hero?.style.removeProperty('--photo-shift');
      coast?.style.removeProperty('--coast-shift');
      return;
    }
    const height=window.innerHeight;
    const small=compact.matches;
    // Finish before text reaches the main reading area; a long scroll distance
    // makes the fade visible without delaying reading or intercepting scrolling.
    const start=height*.98, distance=height*(small?.30:.42);
    const travel=small?12:28;
    // Read positions before writing styles. Subtract our own transform so that
    // animations do not feed back into the next frame's progress calculation.
    const changes=items.filter(item=>!item.finished).map(item=>{
      const top=item.el.getBoundingClientRect().top-item.shift;
      const progress=Math.max(item.progress,clamp((start-top)/distance));
      return {item,progress};
    });
    const labActive=!!document.querySelector('.lab-active');
    const heroRect=!small&&!labActive?hero?.getBoundingClientRect():null;
    const coastRect=!small&&!labActive?coast?.getBoundingClientRect():null;
    for(const {item,progress} of changes) {
      item.progress=progress;
      if(progress>=1 || item.el.contains(document.activeElement)) { reveal(item);continue; }
      const eased=progress*progress*(3-2*progress);
      item.shift=(1-eased)*travel;
      item.el.style.setProperty('--scroll-opacity',eased.toFixed(3));
      item.el.style.setProperty('--scroll-shift',item.shift.toFixed(2)+'px');
      item.el.classList.add('scroll-reveal');
    }
    // Freeze decorative depth while the lab is active. Phones use no parallax.
    if(small) { hero?.style.removeProperty('--photo-shift');coast?.style.removeProperty('--coast-shift'); }
    else if(!labActive) {
      if(heroRect) hero.style.setProperty('--photo-shift',(clamp(-heroRect.top/heroRect.height)*18).toFixed(2)+'px');
      if(coastRect) coast.style.setProperty('--coast-shift',((clamp((height-coastRect.top)/(height+coastRect.height))-.5)*24).toFixed(2)+'px');
    }
  }
  function schedule() { if(!pending) {pending=true;requestAnimationFrame(update);} }
  // Content already in the reading area on a restored/anchor visit is visible.
  for(const item of items) if(item.el.getBoundingClientRect().top<innerHeight*.65) reveal(item);
  document.addEventListener('focusin',event=>{
    for(const item of items) if(item.el.contains(event.target)) reveal(item);
  });
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  window.addEventListener('pageshow',schedule);
  window.addEventListener('load',schedule,{once:true});
  reduced.addEventListener('change',schedule);
  compact.addEventListener('change',schedule);
  document.fonts?.ready.then(schedule);
  update();
})();

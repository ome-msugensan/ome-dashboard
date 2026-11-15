/* Replay chart entrances when a chart enters the viewport. */
(function () {
  'use strict';
  const root=document.getElementById('view');
  if(!root)return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const selector='.chart-box canvas, .lic-chart canvas, .ter-dot-chart, .ter-trend-matrix svg, .ter-bar-chart, .ter-heatmap, .pub-comparison-chart, .bar';
  const observed=new Set();
  const animate=element=>{
    if(motion.matches)return;
    if(element instanceof HTMLCanvasElement){
      const chart=window.Chart && typeof window.Chart.getChart==='function' ? window.Chart.getChart(element) : null;
      if(chart && typeof chart.reset==='function' && typeof chart.update==='function'){chart.reset();chart.update();}
    }else element.classList.add('ome-chart-in-view');
  };
  const observer='IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    entries.forEach(entry=>{if(entry.isIntersecting)animate(entry.target);else entry.target.classList.remove('ome-chart-in-view');});
  },{threshold:0.05}) : null;
  function refresh(){
    observed.forEach(element=>{if(!root.contains(element)){observer?.unobserve(element);observed.delete(element);}});
    root.querySelectorAll(selector).forEach(element=>{if(observed.has(element))return;observed.add(element);if(observer)observer.observe(element);else animate(element);});
  }
  new MutationObserver(refresh).observe(root,{childList:true,subtree:true});
  if(motion.addEventListener)motion.addEventListener('change',()=>{if(motion.matches)observed.forEach(element=>element.classList.remove('ome-chart-in-view'));else observed.forEach(element=>{if(observer){observer.unobserve(element);observer.observe(element);}else animate(element);});});
  refresh();
})();

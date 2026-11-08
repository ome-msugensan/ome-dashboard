/* Keep a horizontal scrollbar accessible while a wide data table is in view. */
(function () {
  'use strict';
  const root=document.getElementById('view');
  if(!root)return;
  const selector='.table-wrap,.lic-table-wrap,.kpi-table-scroll,.ter-table-wrap,.ter-heatmap-scroll';
  const entries=new Map();
  const headings=new Map();
  let frame=0, rediscover=true;
  const resizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(()=>schedule(false)):null;
  function schedule(discover) {
    rediscover=rediscover||discover;
    if(!frame)frame=requestAnimationFrame(update);
  }
  function remove(viewport,entry) {
    entry.controller.abort();resizeObserver?.unobserve(viewport);resizeObserver?.unobserve(entry.table);
    entry.controls.remove();entry.reserve.remove();viewport.classList.remove('ome-wide-scroll-enhanced','ome-wide-scroll-clipped');viewport.style.removeProperty('--ome-scroll-clip-bottom');entries.delete(viewport);
  }
  function add(viewport) {
    const table=viewport.querySelector('table');
    if(!table||viewport.closest('.pub-table-scroll')||entries.has(viewport))return;
    // A nested wrapper should not create a second controller for the same table.
    if(table.closest(selector)!==viewport)return;
    const controls=document.createElement('div');controls.className='ome-float-scroll';controls.hidden=true;
    // Reserve a real space after the table for the control when its end is visible.
    const reserve=document.createElement('div');reserve.className='ome-float-scroll-reserve';reserve.hidden=true;reserve.setAttribute('aria-hidden','true');
    viewport.insertAdjacentElement('afterend',reserve);
    const track=document.createElement('div');track.className='ome-float-scroll-track';track.tabIndex=0;track.setAttribute('role','region');
    track.setAttribute('aria-label','Scroll horizontally: '+(viewport.getAttribute('aria-label')||table.caption?.textContent?.trim()||'data table'));
    const spacer=document.createElement('div');track.append(spacer);controls.append(track);
    const dialog=viewport.closest('dialog');(dialog||document.body).append(controls);
    const controller=new AbortController(),opts={signal:controller.signal,passive:true};
    viewport.addEventListener('scroll',()=>{if(Math.abs(track.scrollLeft-viewport.scrollLeft)>1)track.scrollLeft=viewport.scrollLeft;},opts);
    track.addEventListener('scroll',()=>{if(Math.abs(viewport.scrollLeft-track.scrollLeft)>1)viewport.scrollLeft=track.scrollLeft;},opts);
    track.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      if(e.key==='Home')track.scrollLeft=0;
      else if(e.key==='End')track.scrollLeft=track.scrollWidth;
      else if(e.key==='ArrowLeft')track.scrollLeft-=80;
      else if(e.key==='ArrowRight')track.scrollLeft+=80;
      else return;
      e.preventDefault();
    },{signal:controller.signal});
    const entry={controls,track,spacer,reserve,table,controller,dialog};entries.set(viewport,entry);
    resizeObserver?.observe(viewport);resizeObserver?.observe(table);
  }
  function visibleBounds(viewport,dialog) {
    const rect=viewport.getBoundingClientRect();
    let top=Math.max(0,rect.top),bottom=Math.min(window.innerHeight,rect.bottom),limitBottom=window.innerHeight,left=Math.max(0,rect.left),right=Math.min(window.innerWidth,rect.right);
    if(!dialog) {
      const nav=document.querySelector('nav.tabs');
      if(nav&&!nav.hidden&&getComputedStyle(nav).position==='sticky')top=Math.max(top,nav.getBoundingClientRect().bottom);
    }
    for(let el=viewport.parentElement;el&&el!==document.body;el=el.parentElement) {
      const style=getComputedStyle(el);
      if(/^(auto|scroll|hidden|clip)$/.test(style.overflowX)||/^(auto|scroll|hidden|clip)$/.test(style.overflowY)) {
        const clip=el.getBoundingClientRect();
        if(/^(auto|scroll|hidden|clip)$/.test(style.overflowX)){left=Math.max(left,clip.left);right=Math.min(right,clip.right);}
        if(/^(auto|scroll|hidden|clip)$/.test(style.overflowY)){top=Math.max(top,clip.top);bottom=Math.min(bottom,clip.bottom);limitBottom=Math.min(limitBottom,clip.bottom);}
      }
    }
    if(dialog){const clip=dialog.getBoundingClientRect();top=Math.max(top,clip.top);bottom=Math.min(bottom,clip.bottom);limitBottom=Math.min(limitBottom,clip.bottom);left=Math.max(left,clip.left);right=Math.min(right,clip.right);}
    return {top,bottom,left,right,limitBottom};
  }
  function update() {
    frame=0;
    if(rediscover) {
      rediscover=false;
      for(const [viewport,entry] of entries)if(!viewport.isConnected||!entry.table.isConnected||!viewport.contains(entry.table))remove(viewport,entry);
      document.body.querySelectorAll(selector).forEach(add);
      for(const [table,entry] of headings) {
        if(!table.isConnected||!entry.viewport.isConnected||!entry.viewport.contains(table)||table.tHead!==entry.head) {
          entry.cells.forEach(cell=>{cell.classList.remove('ome-sticky-heading');cell.style.removeProperty('--ome-heading-offset');});
          headings.delete(table);
        }
      }
      document.body.querySelectorAll(selector+',.pub-table-scroll').forEach(viewport=>{
        const table=viewport.querySelector('table'),head=table?.tHead;
        if(!head||head.closest('table')!==table||headings.has(table))return;
        const cells=[...head.querySelectorAll('th,td')].filter(cell=>cell.closest('table')===table);
        if(!cells.length)return;
        cells.forEach(cell=>cell.classList.add('ome-sticky-heading'));
        headings.set(table,{viewport,head,cells,dialog:viewport.closest('dialog')});
      });
    }
    const modal=document.querySelector('dialog:modal');
    for(const [table,entry] of headings) {
      const {viewport,head,cells,dialog}=entry;
      const shown=!viewport.closest('details:not([open])')&&viewport.getClientRects().length>0&&(!dialog||dialog.open)&&(!modal||dialog===modal);
      const bounds=shown?visibleBounds(viewport,dialog):null;
      const headRect=head.getBoundingClientRect(),tableRect=table.getBoundingClientRect();
      const visible=bounds&&bounds.bottom>bounds.top&&bounds.right>bounds.left&&tableRect.bottom>bounds.top;
      const offset=visible?Math.max(0,Math.min(bounds.top-headRect.top,tableRect.bottom-headRect.bottom)):0;
      cells.forEach(cell=>cell.style.setProperty('--ome-heading-offset',offset+'px'));
    }
    for(const [viewport,entry] of entries) {
      const {controls,track,spacer,reserve,dialog}=entry;
      const overflow=Math.max(0,viewport.scrollWidth-viewport.clientWidth);
      // Browsers can still report layout boxes for content inside a closed
      // <details>, even though that content is not actually visible.
      const collapsed=viewport.closest('details:not([open])');
      const shown=!collapsed && viewport.getClientRects().length>0 && viewport.clientWidth>0 && viewport.clientHeight>0 && (!dialog||dialog.open) && (!modal||dialog===modal);
      const needsSpace=shown&&overflow>1;
      if(reserve.hidden===needsSpace)reserve.hidden=!needsSpace;
      const bounds=shown?visibleBounds(viewport,dialog):null;
      const visible=!!bounds&&overflow>1&&bounds.bottom-bounds.top>24&&bounds.right-bounds.left>30;
      // Keep native scrollbars as a fallback; suppress only the horizontal bar for
      // non-vertically-scrolling regions once the floating control is available.
      viewport.classList.toggle('ome-wide-scroll-enhanced',visible&&viewport.scrollHeight<=viewport.clientHeight+1);
      viewport.classList.toggle('ome-wide-scroll-clipped',visible);
      if(controls.hidden===visible)controls.hidden=!visible;
      if(!visible){viewport.style.removeProperty('--ome-scroll-clip-bottom');continue;}
      controls.style.left=bounds.left+'px';controls.style.width=(bounds.right-bounds.left)+'px';
      const controlTop=Math.min(bounds.bottom,Math.max(bounds.top,bounds.limitBottom-26));
      controls.style.top=controlTop+'px';
      // While the table extends below the screen, clip only the portion behind
      // the bar; scrolling reveals it above the bar, like a smaller viewport.
      viewport.style.setProperty('--ome-scroll-clip-bottom',Math.max(0,viewport.getBoundingClientRect().bottom-controlTop)+'px');
      spacer.style.width=(track.clientWidth+overflow)+'px';
      if(Math.abs(track.scrollLeft-viewport.scrollLeft)>1)track.scrollLeft=viewport.scrollLeft;
    }
  }
  const observer=new MutationObserver(()=>schedule(true));
  // Some pages append their dialogs directly to body rather than inside #view.
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden']});
  document.addEventListener('scroll',()=>schedule(false),{capture:true,passive:true});
  document.addEventListener('toggle',()=>schedule(true),true);
  window.addEventListener('resize',()=>schedule(true),{passive:true});
  window.addEventListener('hashchange',()=>schedule(true));
  schedule(true);
})();

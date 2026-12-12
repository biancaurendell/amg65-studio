// This enhancement observes existing controls. Routing, hardware and keyboard
// shortcuts stay in their original handlers; no synthetic clicks or capture.
const pages = document.querySelector("#pages");
const quiet = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
const controls = [
  "button", "a[href]", "summary",
  "[role=button]", "[role=tab]", "[role=option]", "[role=menuitem]",
  "select", "option", "input:is([type=checkbox],[type=radio],[type=range],[type=file],[type=color],[type=button],[type=submit],[type=reset])",
].join(",");
function targetFor(node) {
  if (!(node instanceof Element)) return null;
  let el = node.closest(controls) || node.closest("label")?.control;
  if (el?.matches("option")) el=el.closest("select");
  if (!el?.matches(controls) || !el.closest("#studio,dialog") ||
      el.matches(":disabled,[aria-disabled=true],#theme,select[multiple]") ||
      el.closest(".native-caption,.native-grips,[hidden],[inert]")) return null;
  return el;
}
function materialFor(el) {
  if (el.matches('input[type=range]')) return "range";
  if (el.matches('input[type=checkbox],input[type=radio]')) return "toggle";
  if (el.matches('select,input[type=file],input[type=color],.dl-mat')) return "field";
  if (el.matches(".km-cap,.dl-key,.dl-dot,.ds-cell")) return "key";
  // Lists clip at their real scroll boundary. Compress and settle there, but
  // do not expand their scrollable area when the click is beside an edge.
  if (el.closest("#commandList,#themeList,.ds-saved-list,#ds-playlist,.km-list,.km-steps,dialog")) return "contained";
  return "spring";
}
let held = null;
const releases = new Map();
const pendingPaint=new Set();
const stableAttrs=["id","data-key-index","data-led","data-color","data-media-id","data-brush","data-tab"];
const stableSelector=el=>{
  for(const attr of stableAttrs){
    if(el.hasAttribute(attr)&&el.getAttribute(attr))
      return el.localName+"["+attr+'="'+CSS.escape(el.getAttribute(attr))+'"]';
  }
  return null;
};
function finishPaint(el) {
  el.classList.add("lg-press","lg-release");
  clearTimeout(releases.get(el));
  releases.set(el,setTimeout(()=>clearPress(el),470));
}
const rebindPaint=new MutationObserver(()=>{
  if(!pendingPaint.size)return;
  for(const job of pendingPaint){
    if(!job.scope.isConnected||performance.now()>job.expires||quiet.matches){pendingPaint.delete(job);continue;}
    if(job.el.isConnected)continue;
    const next=job.scope.querySelector(job.selector);
    if(!next||next.matches(":disabled,[aria-disabled=true]")||held?.el===next)continue;
    // Retarget only within the original view; never create a synthetic click.
    pendingPaint.delete(job);
    next.dataset.lgMotionKind=job.kind||materialFor(next);
    next.style.setProperty("--lg-x",job.x);
    next.style.setProperty("--lg-y",job.y);
    finishPaint(next);
  }
});
rebindPaint.observe(document.body,{childList:true,subtree:true});

function clearPress(el) {
  clearTimeout(releases.get(el));
  releases.delete(el);
  el.classList.remove("lg-press", "lg-release");
  el.removeAttribute("data-lg-motion-kind");
  el.style.removeProperty("--lg-x");
  el.style.removeProperty("--lg-y");
}
function cancel() {
  if (held) clearPress(held.el);
  held = null;
}
function press(e, id) {
  if (quiet.matches || held) return;
  const el=targetFor(e.target);
  if (!el || !el.offsetWidth || !el.offsetHeight) return;
  clearPress(el);
  el.dataset.lgMotionKind=materialFor(el);
  if (e.type === "pointerdown") {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--lg-x", (100 * (e.clientX - r.left) / r.width) + "%");
    el.style.setProperty("--lg-y", (100 * (e.clientY - r.top) / r.height) + "%");
  }
  const scope=el.closest("#surface");
  held = {el,id,scope,selector:scope?stableSelector(el):null};
  el.classList.add("lg-press");
}
function release(id) {
  if (held?.id !== id) return;
  const {el,scope,selector} = held;
  held = null;
  if(selector&&scope.isConnected){
    const job={scope,selector,el,kind:el.dataset.lgMotionKind,
      x:el.style.getPropertyValue("--lg-x")||"50%",y:el.style.getPropertyValue("--lg-y")||"50%",
      expires:performance.now()+215};
    // Enter can already have dispatched the native click on keydown.
    const next=el.isConnected?null:scope.querySelector(selector);
    if(next&&!next.matches(":disabled,[aria-disabled=true]")){
      clearPress(el);
      next.dataset.lgMotionKind=job.kind||materialFor(next);
      next.style.setProperty("--lg-x",job.x);
      next.style.setProperty("--lg-y",job.y);
      finishPaint(next);
      return;
    }
    pendingPaint.add(job);
    setTimeout(()=>pendingPaint.delete(job),220);
  }
  // Clean up even when the original node is replaced during the operation.
  finishPaint(el);
}
document.addEventListener("pointerdown", e => {
  if (e.button === 0 && e.isPrimary) press(e, e.pointerId);
}, true);
window.addEventListener("pointerup", e => release(e.pointerId), true);
window.addEventListener("pointercancel", e => { if (e.pointerId === held?.id) cancel() }, true);
window.addEventListener("blur", cancel);
document.addEventListener("keydown", e => {
  const adjusts = e.target instanceof Element && e.target.matches('input[type=range]') &&
    /^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(e.key);
  if (!e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey &&
      (adjusts || e.key === "Enter" || e.key === " ")) press(e, e.key);
}, true);
document.addEventListener("keyup", e => release(e.key), true);

// Anchor the material to the last real trigger. Move and scale its decorative
// pane, never the dialog container, its keyboard focus or native caption.
let trigger=null,triggerAt=0;
document.addEventListener("click",e=>{
  const control=targetFor(e.target);
  if(control&&e.isTrusted){trigger=control;triggerAt=performance.now();}
},true);
const dialogMotion=new MutationObserver(entries=>{
  if(quiet.matches)return;
  for(const {target:dialog,type} of entries){
    if(type!=="attributes"||!dialog.matches("dialog[open]"))continue;
    const preset=dialog.id==="commands"?"#openCommands":dialog.id==="wp-dialog"?"#wp-open":"";
    const candidate=trigger?.isConnected&&performance.now()-triggerAt<850?trigger:
      (preset?document.querySelector(preset):null);
    const pane=dialog.getBoundingClientRect();
    const control=candidate?.getBoundingClientRect();
    const limit=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
    const x=control&&pane.width?(control.left+control.width/2-pane.left)/pane.width:.5;
    const y=control&&pane.height?(control.top+control.height/2-pane.top)/pane.height:0;
    dialog.style.setProperty("--lg-orig-x",(limit(x,0,1)*100)+"%");
    dialog.style.setProperty("--lg-orig-y",(limit(y,0,1)*100)+"%");
  }
});
dialogMotion.observe(document.body,{attributes:true,subtree:true,attributeFilter:["open"]});

// The native input still owns track hit-testing and keyboard changes. Sync
// only a paint variable, including when the GIF editor moves its scrubber.
const sliders=new Set(document.querySelectorAll('#studio input[type=range],dialog input[type=range]'));
function collectRanges(node) {
  if (!(node instanceof Element)) return;
  if (node.matches('input[type=range]')) sliders.add(node);
  for (const slider of node.querySelectorAll('input[type=range]')) sliders.add(slider);
}
new MutationObserver(records=>{
  for(const record of records) for(const node of record.addedNodes) collectRanges(node);
}).observe(document.body,{childList:true,subtree:true});
function showSliderProgress() {
  for (const slider of sliders){
    if(!slider.isConnected){sliders.delete(slider);continue;}
    const min=Number(slider.min||0),max=Number(slider.max||100);
    const fraction=max>min?Math.min(1,Math.max(0,(slider.valueAsNumber-min)/(max-min))):0;
    const value=(fraction*100).toFixed(2)+"%";
    if(slider.style.getPropertyValue("--lg-range-fill")!==value)
      slider.style.setProperty("--lg-range-fill",value);
  }
  requestAnimationFrame(showSliderProgress);
}
requestAnimationFrame(showSliderProgress);

// A single composited pill trails the selected route. Measurements come from
// layout, not pressed/animated bounds. Reading the old painted position lets
// a second click steer a still-moving pill instead of jumping to its last goal.
const lens = document.createElement("span");
lens.setAttribute("aria-hidden", "true");
lens.className = "lg-lens";
let flight, previous;
function align() {
  const current = pages.querySelector("a[aria-current]");
  if (quiet.matches || !current?.offsetWidth || !lens.animate) {
    flight?.cancel();
    lens.remove();
    pages.removeAttribute("data-lg-track");
    previous = null;
    return;
  }
  const next = {x:current.offsetLeft, y:current.offsetTop, w:current.offsetWidth, h:current.offsetHeight};
  // The lens scrolls with its links. Language changes can recreate them,
  // and a wide lens must not travel through the newly collapsed rail.
  const sameSize = lens.isConnected && previous?.w === next.w && previous.h === next.h;
  if (sameSize && previous.x === next.x && previous.y === next.y) return;
  const from = sameSize ? lens.getBoundingClientRect() : null;
  flight?.cancel();
  Object.assign(lens.style, {left:next.x + "px", top:next.y + "px",
    width:next.w + "px", height:next.h + "px"});
  if (!lens.isConnected) pages.append(lens);
  pages.setAttribute("data-lg-track", "");
  previous = next;
  if (!from) return;
  const to = lens.getBoundingClientRect();
  const dx = from.x - to.x + (from.width - to.width) / 2;
  const dy = from.y - to.y + (from.height - to.height) / 2;
  const kick = Math.sign(dy) * Math.min(7, Math.abs(dy) * .10);
  const frame = (offset, x, y, sx, sy) => ({
    offset, transform:"translate(" + x + "px," + y + "px) scale(" + sx + "," + sy + ")",
    easing:"ease-in-out",
  });
  flight = lens.animate([
    frame(0, dx, dy, from.width / to.width, from.height / to.height),
    frame(.23, dx * .49, dy * .52, .935, 1.32),
    frame(.48, 0, -kick, 1.028, .88),
    frame(.69, 0, kick * .36, .988, 1.06),
    frame(.86, 0, -kick * .10, 1.005, .98),
    frame(1, 0, 0, 1, 1),
  ], {duration:430});
}
const changes = new MutationObserver(align);
changes.observe(pages, {childList:true, subtree:true, attributeFilter:["aria-current"]});
// Update before the next frame, not after layout with the old wide lens.
changes.observe(document.querySelector("#studio"), {attributeFilter:["data-rail"]});
new ResizeObserver(align).observe(pages);
quiet.addEventListener("change", () => {
  cancel();pendingPaint.clear();
  for (const el of releases.keys()) clearPress(el);
  align();
});
align();

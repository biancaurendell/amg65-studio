// Fixed chrome belongs to the document, so keep document.scrollingElement
// authoritative. Do not intercept wheel, touchpad or page keyboard events.
const root = document.documentElement;
const page = document.scrollingElement;
const studio = document.querySelector("#studio");
const timers = new WeakMap();
function wake(control) {
  control.toggleAttribute("data-lg-scrolling",true);
  clearTimeout(timers.get(control));
  timers.set(control,setTimeout(()=>control.removeAttribute("data-lg-scrolling"),750));
}

function install() {
  const rail = document.createElement("div"), grip = document.createElement("span");
  rail.id = "lg-page-scroll";
  rail.tabIndex = 0;
  rail.setAttribute("role","scrollbar");
  rail.setAttribute("aria-controls","workspace");
  rail.setAttribute("aria-labelledby","pageName");
  rail.setAttribute("aria-valuenow","0");
  rail.append(grip);
  studio.append(rail);

  let drag = null, frame = 0;
  function sync() {
    frame = 0;
    const track = rail.clientHeight, range = page.scrollHeight - page.clientHeight;
    const overflow = track > 40 && range > 1;
    rail.toggleAttribute("data-overflow",overflow);
    if (!overflow) return;
    const height = Math.round(Math.max(34,Math.min(track * page.clientHeight / page.scrollHeight,156,track * .48)));
    const position = Math.min(1,Math.max(0,page.scrollTop / range));
    grip.style.height = height + "px";
    grip.style.transform = "translateY(" + Math.round((track - height) * position) + "px)";
    rail.setAttribute("aria-valuenow",String(Math.round(100 * position)));
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(sync);
  }
  const sizes = new ResizeObserver(schedule);
  for (const target of [studio,root,rail]) sizes.observe(target);
  window.addEventListener("resize",schedule);
  window.addEventListener("scroll",()=>{wake(rail);schedule()},{passive:true});

  // Clicking the clear part moves one page; capture only thumb drags. Keep
  // the outer 4 px owned by the native window resize handle.
  rail.addEventListener("pointerdown",e=>{
    if (!e.isPrimary || e.button !== 0 || drag) return;
    e.preventDefault();
    const bounds = grip.getBoundingClientRect();
    if (e.clientY < bounds.top || e.clientY > bounds.bottom) {
      window.scrollBy(0,(e.clientY < bounds.top ? -1 : 1) * rail.clientHeight);
      return;
    }
    rail.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, y:e.clientY, start:page.scrollTop};
    rail.toggleAttribute("data-dragging",true);
  });
  rail.addEventListener("pointermove",e=>{
    if (!drag || e.pointerId !== drag.id) return;
    const travel = rail.clientHeight - grip.offsetHeight;
    if (travel > 0) page.scrollTop = drag.start + (e.clientY - drag.y) * (page.scrollHeight - page.clientHeight) / travel;
  });
  function stop() {
    if (drag && rail.hasPointerCapture(drag.id)) rail.releasePointerCapture(drag.id);
    drag = null;
    rail.removeAttribute("data-dragging");
  }
  for (const event of ["pointerup","pointercancel","lostpointercapture"]) rail.addEventListener(event,stop);
  window.addEventListener("blur",stop);

  // Enable only after all listeners are installed. Forced colours restore
  // native rendering directly in CSS, including changes made while running.
  root.toggleAttribute("data-lg-overlay",true);
  schedule();
}

document.addEventListener("scroll",event=>{
  if (event.target instanceof HTMLElement) wake(event.target);
},{capture:true,passive:true});

if (studio && page && window.ResizeObserver && Element.prototype.setPointerCapture &&
    CSS.supports("selector(::-webkit-scrollbar)")) install();

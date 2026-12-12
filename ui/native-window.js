// The ordinary browser keeps its own frame. No shortcut is registered globally.
(() => {
  if (window.__amg65NativeCaption !== true || window.top !== window ||
      typeof window.ipc?.postMessage !== "function") return;
  const bar = document.querySelector(".hub-bar");
  if (!bar) return;
  const root = document.documentElement;
  const send = action => window.ipc.postMessage("caption:" + action);
  const chrome = document.createElement("div");
  chrome.className = "native-caption";
  chrome.setAttribute("role", "group");
  const buttons = new Map();
  const icon = {
    minimize:"M2 8h12", toggle:"M2.5 2.5h11v11h-11z",
    restore:"M5 5V2h9v9h-3 M2 5h9v9H2z", close:"M2.5 2.5l11 11M13.5 2.5l-11 11"
  };
  for (const command of ["minimize","toggle","close"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.caption = command;
    button.innerHTML = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><path/></svg>';
    button.addEventListener("click", () => send(command));
    chrome.append(button);
    buttons.set(command, button);
  }
  window.amg65TraySync = available => {
    root.toggleAttribute("data-tray-available", Boolean(available));
    labels();
  };
  function labels() {
    const en = root.lang.startsWith("en");
    chrome.setAttribute("aria-label", en ? "Window controls" : "窗口控制");
    const names = en
      ? {minimize:"Minimize",toggle:"Maximize",restore:"Restore",close:"Close"}
      : {minimize:"最小化",toggle:"最大化",restore:"还原窗口",close:"关闭窗口"};
    for (const [key,button] of buttons) {
      const action = key === "toggle" && root.hasAttribute("data-maximized") ? "restore" : key;
      if (action === "close" && root.hasAttribute("data-tray-available"))
        names.close = en ? "Hide to system tray" : "收起到系统托盘";
      button.title = names[action];
      button.setAttribute("aria-label", names[action]);
      button.querySelector("path").setAttribute("d", icon[action]);
    }
  }
  window.amg65CaptionSync = value => {
    root.toggleAttribute("data-maximized", Boolean(value));
    labels();
  };
  new MutationObserver(labels).observe(root,{attributes:true,attributeFilter:["lang"]});
  labels();
  // A modal dialog makes its siblings inert. Keep the window buttons reachable
  // in the same fixed location even on first launch, before consent.
  function mount(newest) {
    const open = [...document.querySelectorAll("dialog:modal")];
    const host = newest && open.includes(newest) ? newest :
      open.includes(chrome.parentElement) ? chrome.parentElement : open.at(-1) || document.body;
    if (chrome.parentElement !== host) host.append(chrome);
  }
  const containsDialog = node => node instanceof Element && (node.matches("dialog") || !!node.querySelector("dialog"));
  const dialogs = new MutationObserver(records=>{
    const opened=records.filter(r=>r.type==="attributes"&&r.target instanceof HTMLDialogElement&&r.target.open);
    if(opened.length){mount(opened.at(-1).target);return;}
    if(records.some(r=>r.type==="attributes"?r.target instanceof HTMLDialogElement:
      [...r.addedNodes,...r.removedNodes].some(containsDialog)))mount();
  });
  dialogs.observe(document.body,{attributes:true,attributeFilter:["open"],childList:true,subtree:true});
  mount();
  const grips = document.createElement("div");
  grips.className = "native-grips";
  grips.setAttribute("aria-hidden","true");
  for (const edge of ["n","s","e","w","nw","ne","sw","se"]) {
    const handle = document.createElement("span");
    handle.dataset.edge = edge;
    handle.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !e.isPrimary || root.hasAttribute("data-maximized")) return;
      e.preventDefault();
      send(edge);
    });
    grips.append(handle);
  }
  document.body.append(grips);
  function blank(e) {
    return !e.target.closest("a,button,select,input,textarea,label,[role=option],[role=listbox],[contenteditable=true]");
  }
  for (const surface of [bar,...document.querySelectorAll(".terms-top")]) {
    // Do not start a native drag until the pointer moves. This preserves
    // double-click maximize and leaves menus/inputs and keyboard focus alone.
    let start;
    surface.addEventListener("pointerdown",e => {
      start = e.button===0 && e.isPrimary && blank(e) ? [e.pointerId,e.clientX,e.clientY] : null;
      if (start) surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener("pointermove",e => {
      if (!start || e.pointerId!==start[0] || !(e.buttons & 1)) return;
      if (Math.hypot(e.clientX-start[1],e.clientY-start[2]) < 4) return;
      start=null;
      if (surface.hasPointerCapture(e.pointerId)) surface.releasePointerCapture(e.pointerId);
      send("drag");
    });
    for (const name of ["pointerup","pointercancel","lostpointercapture"])
      surface.addEventListener(name,()=>{start=null});
    surface.addEventListener("dblclick", e => {
      if (e.button===0 && blank(e)) send("toggle");
    });
    surface.addEventListener("dragstart",e=>{if(blank(e))e.preventDefault()});
  }
  root.setAttribute("data-native-caption","");
  send("ready");
})();

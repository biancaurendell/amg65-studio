import { appIcon as icon } from "./aemeath-icons.js";
// AMG65 Studio controller. Views own their DOM; no view code runs before the safety gate.
const byId = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const routes = {
  lighting:["灯光","Lighting",() => import("./device-lighting.js").then(m => m.renderLighting)],
  keys:["按键映射","Key mapping",() => import("./keys-macros.js").then(m => m.renderKeys)],
  macros:["宏编辑器","Macros",() => import("./keys-macros.js").then(m => m.renderMacros)],
  display:["屏幕与点阵","Displays",() => import("./display-settings.js").then(m => m.renderDisplay)],
  settings:["键盘设置","Settings",() => import("./display-settings.js").then(m => m.renderSettings)],
  ai:["AI 快捷语","AI prompts",() => promptDesk],
  devices:["我的设备","My devices",() => import("./device-lighting.js").then(m => m.renderDevices)]
};
const words = {
  scheme:["颜色模式","Color mode"], system:["跟随 Windows","Use Windows setting"],light:["浅色","Light"],dark:["深色","Dark"],
  jump:["跳转","Go to"], preferences:["设置","Settings"], appearance:["外观","Appearance"], workspace:["工作区","Workspace"], hardware:["当前设备","Device"],local:["本地运行","Local"],
  find:["快速跳转","Go to"],before:["连接键盘之前","Before connecting"],
  terms1:["AMG65 Studio 是独立的社区软件，并非键盘厂商的产品。它采用逆向分析得到的通信协议，只在部分设备上经过验证。","AMG65 Studio is independent software, not a manufacturer product. Its reverse-engineered protocols have been tested on a limited set of keyboards."],
  terms2:["写入操作可能覆盖键位、宏、屏幕动画和其他设置。错误的设备定义或指令可能损坏键盘、导致设备无法使用，或影响保修。请先保留原配置。","Writing may replace key mappings, macros, animations and settings. Incorrect definitions or commands could damage or disable the keyboard or void its warranty. Back up your configuration first."],
  terms3:["使用本程序或添加、测试设备定义的风险由你承担。作者和贡献者不对键盘或其他设备受到的损害负责。","You use this software and add or test device definitions at your own risk. The authors and contributors accept no liability for damage to your keyboard or other equipment."],
  agree:["我理解并接受这些风险","I understand and accept these risks"],
  preview:["只想预览？用 --demo 启动，不连接实物。","To preview without hardware, launch with --demo."],
  accept:["进入工作台","Open Studio"]
};
let language="zh-CN", demo=false, allowed=false, devices=[], selected=null, active=null, busyCount=0;
let inventory={}, pulse=0, toastTimer, generation=0;
const t=(zh,en)=>language==="en"?en:zh;
const label=key=>t(routes[key][0],routes[key][1]);
const getRoute=()=>Object.hasOwn(routes,location.hash.slice(1))?location.hash.slice(1):"devices";
const safeId=id=>{
  if(typeof id!=="string" || !id || id==="." || id===".." || /[\\/]/.test(id)) throw Error(t("设备标识无效","Invalid device ID"));
  return "/api/devices/"+encodeURIComponent(id);
};
function toast(message,isError=false) {
  const box=byId("notification");
  box.textContent=String(message); box.toggleAttribute("data-error",!!isError); box.hidden=false;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>box.hidden=true,isError?6200:3200);
}
async function api(path,body) {
  if(typeof path!=="string" || !path.startsWith("/api/") || !new URL(path,location.href).pathname.startsWith("/api/")) throw Error("Invalid API path");
  const writing=body!==undefined;
  if(!allowed && !["/api/sidebar-mode","/api/color-mode","/api/keyboard-look","/api/language","/api/theme","/api/disclaimer","/api/devices"].includes(path)) throw Error(t("请先阅读安全说明","Review the safety notice first"));
  const opts={headers:{"X-Halcyon":"1"},cache:"no-store",redirect:"error",mode:"same-origin"};
  if(writing){
    opts.method="POST";
    if(body instanceof Blob || body instanceof ArrayBuffer || ArrayBuffer.isView(body)) opts.body=body;
    else {opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(body)}
  }
  let response;
  try { response=await fetch(path,opts) }
  catch { throw Error(t("无法连接本地服务，请重试。","Local service unavailable. Please retry.")) }
  if(response.ok && response.headers.get("content-type")?.startsWith("image/")) return response.blob();
  const result=await response.json().catch(()=>null);
  // Device commands have a separate acknowledgement contract from reads and local media.
  const deviceWrite=writing&&/^\/api\/devices\/[^/]+\/(?:lighting|perkey|keymap|macros|settings|clock|display)$/.test(new URL(path,location.href).pathname);
  if(!response.ok || !result || typeof result!=="object" || result.ok===false || (deviceWrite&&result.ok!==true)){
    const missingMedia=response.ok&&result?.ok===false&&/\/(?:originals\/(?:boot|screen)|library(?:\/\d+)?)$/.test(path);
    const fallback=missingMedia?t("未找到原厂素材，可以导入自己的图片或 GIF。","Factory media is missing. Import a picture or GIF instead."):
      response.ok?t("操作未完成，请重试。","The request did not complete. Try again."):
      t("本地服务返回错误","Local request failed")+" ("+response.status+")";
    const message=/^(?:choose a file first|unknown media token)\b/i.test(result?.error||"")?
      t("图片缓存已过期，请重新导入图片或 GIF。","The image cache expired. Import the picture or GIF again."):
      result?.error||fallback;
    const error=new Error(message);
    error.status=response.status;
    error.payload=result;
    throw error;
  }
  return result;
}
function chrome() {
  document.documentElement.lang=language;byId("lang").value=language;
  for(const node of document.querySelectorAll("[data-i]")) node.textContent=t(...words[node.dataset.i]);
  byId("termsLang").textContent=t("EN","中文");
  byId("pages").setAttribute("aria-label",t("工作区","Workspace"));
  byId("pages").innerHTML=["devices","lighting","keys","macros","display","ai","settings"].map(key=>'<a href="#'+key+'" data-view="'+key+'" aria-label="'+label(key)+'" title="'+label(key)+'">'+icon(key)+'<span>'+label(key)+'</span></a>').join("");
  for(const [id,name] of [["menuToggle",t("打开导航","Navigation menu")],["homeShortcut",t("返回我的设备","Back to devices")],["settingsShortcut",t("键盘设置","Keyboard settings")],["lang",t("语言","Language")],["devicePicker",t("当前键盘","Selected keyboard")],["discover",t("重新检测设备","Rescan devices")],["openCommands",t("快速跳转 (Ctrl+K)","Go to page (Ctrl+K)")],["search",t("搜索工作区","Search pages")]]){
    byId(id).title=name; byId(id).setAttribute("aria-label",name);
  }
  sidebarLanguage();
  for (const [selector,key] of [
    ["#menuToggle svg","menu"],["#homeShortcut svg","back"],["#settingsShortcut svg","gear"],
    [".crumb-path","crumb"],[".hub-chevron","chevron"]
  ]) {
    const glyph=document.querySelector(selector);
    if(glyph)glyph.outerHTML=icon(key);
  }
  byId("discover").innerHTML=icon("sync");
  byId("commands").setAttribute("aria-label",t("快速跳转","Go to page"));
  byId("search").placeholder=t("输入页面名称…","Search pages…");
  if(!byId("openCommands").querySelector("svg")) byId("openCommands").insertAdjacentHTML("afterbegin",icon("search"));
}
function markPage(view){
  for(const a of byId("pages").children){
    if(a.dataset.view===view) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current");
  }
  byId("studio").dataset.view=view;
  byId("pageName").textContent=label(view);
  byId("settingsShortcut").setAttribute("aria-pressed",String(view==="settings"));
  document.title=label(view)+" · AMG65 Studio";
}
function showConnection(status) {
  const badge=byId("modeBadge"), connection=byId("connection");
  const medium=status.connection==="wired"?"USB":status.connection==="dongle"?"2.4 GHz":String(status.connection||"");
  const ready=Boolean(status.linked&&medium);
  const level=status.battery;
  const valid=ready&&!status.busy&&!status.checking&&Number.isFinite(level)&&level>=0&&level<=100;
  const source=[demo?t("模拟","Demo"):"",medium].filter(Boolean).join(" · ");
  const reading=status.checking?t("检测中","Checking"):status.busy?t("设备忙碌","Device busy"):
    !ready?t("未连接","Disconnected"):valid?t("电量 ","Battery ")+level+"%":t("电量未上报","Battery not reported");
  if(byId("batterySource").textContent!==source)byId("batterySource").textContent=source;
  if(byId("batteryText").textContent!==reading)byId("batteryText").textContent=reading;
  byId("batteryFill").setAttribute("width",valid?String(16*level/100):"0");
  byId("batteryStatus").toggleAttribute("data-low",valid&&level<=20);
  const text=demo?t("模拟模式","Demo"):status.checking?t("检测中","Checking"):status.busy?t("设备忙碌","Device busy"):ready?medium+" · "+t("已连接","Connected"):
     medium==="2.4 GHz"?t("接收器已连接","Receiver only"):t("未连接","Disconnected");
  byId("connectionText").textContent=text;
  connection.dataset.state=demo?"demo":status.busy?"busy":ready?"ready":"issue";
  connection.title=status.error||text;
  badge.hidden=false;badge.textContent=text;badge.toggleAttribute("data-warning",!demo&&!status.busy&&!status.checking&&!ready);
  badge.dataset.state=status.checking&&!demo?"checking":connection.dataset.state;
  badge.title=status.error || text;
}
function picker(){
  const box=byId("devicePicker");
  box.replaceChildren(...devices.map(d=>new Option([d.vendor,d.name].filter(Boolean).join(" ")||d.id,d.id)));
  if(!devices.length)box.add(new Option(t("无设备","No device"),""));
  box.value=selected?.id||"";box.disabled=devices.length<2;
  box.title=box.selectedOptions[0]?.textContent||"";
  box.style.setProperty("--chars", Math.min(23, (box.title?.length||7)+1));
}
function getInventory(data,desired){
  inventory=data;devices=data.devices||[];
  selected=devices.find(d=>d.id===desired)||devices.find(d=>d.connected)||devices.find(d=>d.id==="leobog-amg65")||devices[0]||null;
  picker();
}
function showError(err,retry){
  const surface=byId("surface");
  surface.innerHTML='<section class="panel studio-message"><h2>'+t("无法打开工作区","Workspace unavailable")+'</h2><p>'+esc(err.message||err)+'</p><button type="button">'+t("重试","Retry")+'</button></section>';
  surface.querySelector("button").onclick=retry;
}

// A detached view cannot send new requests or replace the current screen.
function retire(){
  const old=active;
  active=null;
  if(!old)return;
  old.ctrl.abort();
  for(const stop of old.cleanups){try{stop()}catch(err){console.warn(err)}}
}
const permitted=()=>!busyCount&&!document.querySelector('dialog[open]')&&active?.root.dataset.recording!=="true";
function setView(view){
  if(!Object.hasOwn(routes,view)||!allowed)return;
  if(!permitted()){toast(t("请先结束录制或等待当前操作完成","Finish recording or wait for the current action"),true);return}
  if(location.hash!=="#"+view){location.hash=view;return}
  if(active?.view!==view)render();
}
async function choose(id){
  if(!permitted()){picker();return}
  if(!devices.some(d=>d.id===id))return;
  selected=devices.find(d=>d.id===id);picker();
  try{localStorage.setItem("amg65-studio-device",id)}catch{}
  await render();
}
async function refresh(){
  if(!allowed||!permitted())return;
  const n=generation;
  try{
    const data=await api("/api/devices");
    if(n!==generation || !permitted())return;
    if(Boolean(data.demo)!==demo){location.reload();return}
    getInventory(data,selected?.id);
    await render();
  }catch(err){toast(err.message,true)}
}
async function ping(tab){
  if(!tab || tab!==active || !allowed || !tab.id || busyCount)return;
  if(tab.pending){await tab.pending;return}
  tab.pending=api(safeId(tab.id)+"/status").catch(err=>({connection:null,linked:false,error:err.message}));
  const status=await tab.pending;
  tab.pending=null;
  if(tab!==active)return;
  const changed=JSON.stringify(tab.status)!==JSON.stringify(status);
  for(const item of Object.keys(tab.status))delete tab.status[item];
  Object.assign(tab.status,status);
  showConnection(tab.status);
  if(changed)tab.root.dispatchEvent(new CustomEvent("studio:status",{detail:tab.status}));
}
async function render(){
  if(!allowed)return;
  const seq=++generation,view=getRoute();
  // Keep only the same keyboard's last reading while this view rechecks it.
  const previous=selected && active?.id===selected.id ? active.status : null;
  retire();
  markPage(view);
  const root=document.createElement("div"); root.id="surface";
  const old=byId("surface");old.replaceWith(root);
  root.setAttribute("aria-busy","true");
  const tab=active={id:selected?.id,ctrl:new AbortController(),view,root,status:{...previous},cleanups:[]};
  const current=()=>tab===active && seq===generation;
  const dev=(suffix="")=>safeId(tab.id)+(suffix?"/"+String(suffix).replace(/^\/+/, ""):"");
  const guardedApi=async(path,body)=>{
    if(!current())throw Error(t("页面已切换","Page changed"));
    if(body===undefined)return api(path);
    busyCount++;
    try{return await api(path,body)}finally{busyCount--}
  };
  byId("workspace").focus({preventScroll:true});
  window.scrollTo(0,0);
  showConnection(Object.keys(tab.status).length ? tab.status : {checking:!!tab.id,linked:false});
  try {
    if(!tab.id && !["ai","devices"].includes(view)){
      root.innerHTML='<section class="panel studio-message"><h2>'+t("尚无键盘定义","No keyboard definitions")+'</h2><button>'+t("打开设备库","Open device library")+'</button></section>';
      root.querySelector("button").onclick=()=>setView("devices");
      return;
    }
    const [payload,mount]=await Promise.all([
      tab.id ? api(dev()) : {}, routes[view][2](), ping(tab)
    ]);
    if(!current())return;
    const ctx={
      root,api:guardedApi,dev,device:selected,devices,definition:payload.definition||{},config:payload.config||{},
      lighting:payload.lighting||{},status:tab.status,refreshStatus:async()=>{if(busyCount)return {busy:true};await ping(tab);return tab.status},demo,t,escape:esc,refresh,setView,setDevice:choose,selectDevice:choose,
      inventory,signal:tab.ctrl.signal,isCurrent:current,onDispose(fn){if(current())tab.cleanups.push(fn);else fn()},
      toast(message,error){if(current())toast(message,error)}
    };
    const dispose=await mount(ctx);
    if(typeof dispose==="function")ctx.onDispose(dispose);
    if(current())root.dataset.viewReady=view;
  } catch(err){if(current())showError(err,render)}
  finally{root.removeAttribute("aria-busy")}
}
async function switchLanguage(next){
  if(next===language || busyCount || active?.root.dataset.recording==="true"){byId("lang").value=language;return}
  try{await api("/api/language",{language:next})}
  catch(err){toast(err.message,true);byId("lang").value=language;return}
  language=next;chrome();themeLabel();
  if(allowed)await render();
}
const flip=()=>switchLanguage(t("en","zh-CN"));
byId("termsLang").onclick=flip;
const shell=byId("studio"), toggle=byId("menuToggle");
let sidebarMode="collapsed",savingSidebar=false;
function paintSidebar(){
  const expanded=sidebarMode==="expanded";
  shell.dataset.sidebarMode=sidebarMode;
  shell.dataset.rail=sidebarMode;
  const host=byId(expanded?"chooser":"activeDevice"), box=byId("devicePicker");
  if(box.parentElement!==host)host.append(box);
  const action=expanded?t("收起侧栏","Collapse sidebar"):t("展开侧栏","Expand sidebar");
  toggle.title=action;
  toggle.setAttribute("aria-label",action);
  toggle.setAttribute("aria-expanded",String(expanded));
  toggle.setAttribute("aria-busy",String(savingSidebar));
}
function sidebarLanguage(){paintSidebar()}
toggle.onclick=async()=>{
  if(savingSidebar||!allowed||!permitted())return;
  const before=sidebarMode;
  const mode=before==="expanded"?"collapsed":"expanded";
  savingSidebar=true;
  sidebarMode=mode;
  paintSidebar();
  try{
    if((await api("/api/sidebar-mode",{mode})).ok!==true)throw Error(t("侧栏布局保存失败","Could not save sidebar layout"));
  }catch(err){
    sidebarMode=before;toast(err.message,true);
  }finally{savingSidebar=false;paintSidebar()}
};
byId("homeShortcut").onclick=()=>setView("devices");
byId("settingsShortcut").onclick=()=>setView("settings");
byId("lang").onchange=e=>switchLanguage(e.target.value);
byId("devicePicker").onchange=e=>choose(e.target.value);
byId("discover").onclick=refresh;
byId("pages").onclick=e=>{
  const link=e.target.closest("[data-view]");
  if(link && !e.ctrlKey && !e.metaKey){e.preventDefault();setView(link.dataset.view)}
};
window.addEventListener("hashchange",()=>{
  if(!allowed)return;
  if(!permitted()){history.replaceState(null,"","#"+(active?.view||"devices"));return}
  render();
});
document.addEventListener("visibilitychange",()=>{if(allowed&&!document.hidden)ping(active)});
window.addEventListener("pagehide",()=>{clearInterval(pulse);retire()});

// Theme and language are host preferences, independent of hardware.
// The visible combobox and the form value share a single change handler.
const themeHost=byId("appearance"),themeControl=byId("theme"),themeButton=byId("themeTrigger"),themeList=byId("themeList");
let themeCursor=0;
function syncTheme(){
  byId("themeText").textContent=themeControl.selectedOptions[0]?.textContent||"";
  themeButton.setAttribute("aria-disabled",String(themeControl.disabled));
  themeList.replaceChildren(...Array.from(themeControl.options,(option,i)=>{
    const item=document.createElement("div");
    item.id="themeChoice"+i;item.dataset.value=option.value;
    item.setAttribute("role","option");item.setAttribute("aria-selected",String(option.selected));
    item.textContent=option.textContent;
    return item;
  }));
  if(!themeList.hidden)highlightTheme(themeControl.selectedIndex);
}
function highlightTheme(index){
  themeCursor=Math.min(themeList.children.length-1,Math.max(0,index));
  for(const [i,item] of Array.from(themeList.children).entries())item.toggleAttribute("data-active",i===themeCursor);
  themeButton.setAttribute("aria-activedescendant",themeList.children[themeCursor].id);
}
function closeTheme(){
  themeList.hidden=true;
  themeButton.setAttribute("aria-expanded","false");
  themeButton.removeAttribute("aria-activedescendant");
}
function openTheme(){
  if(!allowed||themeControl.disabled)return;
  themeList.hidden=false;
  themeButton.setAttribute("aria-expanded","true");
  highlightTheme(themeControl.selectedIndex);
}
function commitTheme(index){
  closeTheme();
  if(index===themeControl.selectedIndex||themeControl.disabled)return;
  themeControl.selectedIndex=index;
  themeControl.dispatchEvent(new Event("change",{bubbles:true}));
}
themeButton.onclick=()=>themeList.hidden?openTheme():closeTheme();
themeButton.onkeydown=e=>{
  if(e.key==="Tab"){closeTheme();return}
  if(!["ArrowDown","ArrowUp","Home","End","Enter"," ","Escape"].includes(e.key)||themeControl.disabled)return;
  e.preventDefault();e.stopPropagation();
  if(e.key==="Escape"){closeTheme();return}
  if(e.key==="Enter"||e.key===" "){
    if(!e.repeat)themeList.hidden?openTheme():commitTheme(themeCursor);
    return;
  }
  if(themeList.hidden)openTheme();
  if(e.key==="Home")highlightTheme(0);
  else if(e.key==="End")highlightTheme(themeList.children.length-1);
  else highlightTheme(themeCursor+(e.key==="ArrowDown"?1:-1));
};
themeList.onpointerdown=e=>{if(e.pointerType==="mouse")e.preventDefault()};
themeList.onpointermove=e=>{
  const item=e.target.closest("[role=option]");
  if(item)highlightTheme(Array.from(themeList.children).indexOf(item));
};
themeList.onclick=e=>{
  const item=e.target.closest("[role=option]");
  if(item){commitTheme(Array.from(themeList.children).indexOf(item));themeButton.focus()}
};
for(const event of ["pointerdown","focusin"])document.addEventListener(event,e=>{
  if(!themeList.hidden&&!themeHost.contains(e.target))closeTheme();
},true);
window.addEventListener("blur",closeTheme);
function themeLabel(){
  const node=byId("theme");
  node.setAttribute("aria-label",t("外观","Appearance"));
  node.options[0].textContent=t("默认","Default");
  node.options[1].textContent=t("爱弥斯主题","Aemeath");
  syncTheme();
}
// The native app binds a new loopback port each launch. Use its local profile,
// not origin-scoped browser storage, as the durable preference store.
function applyTheme(theme){
  const name=theme==="aemeath"?theme:"default";
  document.documentElement.dataset.theme=name;
  byId("theme").value=name;
  syncTheme();
}
applyTheme("default");
byId("theme").onchange=async e=>{
  const target=e.target, before=document.documentElement.dataset.theme;
  const theme=target.value;
  closeTheme();
  target.disabled=true;
  applyTheme(theme);
  try{
    const reply=await api("/api/theme",{theme});
    if(reply.ok!==true)throw Error(t("未能保存主题","Could not save theme"));
  }catch(err){applyTheme(before);toast(err.message,true)}
  finally{target.disabled=false;syncTheme()}
};
const finder=byId("commands"), search=byId("search"), list=byId("commandList");
let cursor=0;
function commandResults(){
  const query=search.value.trim().toLowerCase();
  const matches=Object.keys(routes).filter(key=>[key,...routes[key].slice(0,2)].join(" ").toLowerCase().includes(query));
  list.innerHTML=matches.map((key,i)=>'<button class="command-link" data-go="'+key+'" aria-selected="'+(i===0)+'">'+icon(key)+label(key)+'</button>').join("")||'<p class="muted">'+t("未找到页面","No matching pages")+'</p>';
  cursor=0;
}
function openFinder(){
  if(!allowed || !permitted())return;
  search.value="";commandResults();finder.showModal();search.focus();
}
byId("openCommands").onclick=openFinder;
byId("navSearch").onclick=openFinder;
byId("closeCommands").onclick=()=>finder.close();
list.onclick=e=>{
  const link=e.target.closest("[data-go]");
  if(!link)return;
  finder.close();setView(link.dataset.go);
};
search.oninput=commandResults;
search.onkeydown=e=>{
  const items=list.querySelectorAll("button");
  if(!items.length)return;
  if(e.key==="Enter"){e.preventDefault();items[cursor].click();return}
  if(!["ArrowUp","ArrowDown"].includes(e.key))return;
  e.preventDefault();
  cursor=(cursor+(e.key==="ArrowUp"?-1:1)+items.length)%items.length;
  items.forEach((b,i)=>b.setAttribute("aria-selected",String(i===cursor)));
  items[cursor].scrollIntoView({block:"nearest"});
};
document.addEventListener("keydown",e=>{
  if(e.key.toLowerCase()!=="k" || !(e.ctrlKey||e.metaKey) || e.altKey || e.shiftKey || e.repeat || e.defaultPrevented || e.isComposing || !allowed)return;
  if(e.target.closest("textarea,input,select,[contenteditable=true]")||!permitted())return;
  e.preventDefault();openFinder();
});

function promptDesk({root,t,escape:clean}){
  const snippets=[
    [t("继续","Continue"),t("继续","Continue")],
    [t("总结进度","Recap"),t("先总结已经完成的工作，再列出尚未解决的问题。","Summarize progress so far and list the remaining issues.")],
    [t("检查遗漏","Review"),t("请检查有没有遗漏、假设或未经验证的结论。","Check for omissions, assumptions and unverified conclusions.")],
    [t("下一步","Next step"),t("只给我最值得做的下一步，并解释原因。","Give me just the next most useful step and explain why.")]
  ];
  root.innerHTML='<section class="prompt-grid"><div class="panel prompt-desk"><h2>'+t("编辑快捷语","Edit prompt")+'</h2><p>'+t("选一条快捷语，按需编辑，再复制到你正在使用的 AI 对话。","Choose a prompt, edit it, then copy it into your AI chat.")+'</p><textarea id="promptText" aria-label="'+t("快捷语内容","Prompt text")+'" maxlength="4000"></textarea><div class="row"><small id="copyNote" class="muted" role="status"></small><button class="primary" id="copyPrompt">'+icon("copy")+t("复制快捷语","Copy prompt")+'</button></div></div>'+
    '<aside class="panel stack prompt-choices"><h2>'+t("常用快捷语","Quick prompts")+'</h2>'+snippets.map(([n],i)=>'<button data-snippet="'+i+'">'+clean(n)+icon("arrow")+'</button>').join("")+'</aside>'+
    '<div class="panel prompt-help">'+icon("keys")+'<div><h3>'+t("想用实体键？","Prefer a physical key?")+'</h3><p>'+t("可单独打开 ContinueKey，在工具里启用 Ctrl + Alt + F10 或 F13。此页面只在点击复制后更新剪贴板，不读取对话，不调用模型，也不自动发送。","Open the separate ContinueKey utility to enable Ctrl + Alt + F10 or F13. This page only copies text on click. It cannot read chats, call a model or send messages.")+'</p></div></div></section>';
  const box=root.querySelector("#promptText"), action=root.querySelector("#copyPrompt"), note=root.querySelector("#copyNote");
  const update=()=>{
    for(const button of root.querySelectorAll("[data-snippet]"))button.setAttribute("aria-pressed",String(snippets[Number(button.dataset.snippet)][1]===box.value));
    action.disabled=!box.value.trim();
    note.textContent=t("仅复制，不发送","Copy only · no sending");
  };
  for(const button of root.querySelectorAll("[data-snippet]")) button.onclick=()=>{box.value=snippets[Number(button.dataset.snippet)][1];update()};
  box.oninput=update;box.value=snippets[0][1];update();
  action.onclick=async()=>{
    try{await navigator.clipboard.writeText(box.value);note.textContent=t("已复制，可在对话中粘贴","Copied. Paste it into your chat.")}
    catch{box.focus();box.select();note.textContent=t("请按 Ctrl + C 手动复制","Press Ctrl + C to copy the selection")}
  };
}

function requestConsent(){
  const dialog=byId("consent"),check=byId("agree"),proceed=byId("accept");
  dialog.oncancel=e=>e.preventDefault();
  dialog.showModal();
  check.onchange=()=>proceed.disabled=!check.checked;
  return new Promise(resolve=>{
    proceed.onclick=async()=>{
      if(!check.checked||proceed.disabled)return;
      proceed.disabled=true;check.disabled=true;
      try{
        const reply=await api("/api/disclaimer",{});
        if(reply.ok!==true)throw Error(t("安全确认未保存","Consent was not saved"));
        dialog.close();resolve();
      }catch(err){byId("consentError").textContent=err.message;check.disabled=false;proceed.disabled=!check.checked}
    };
  });
}
const windowsDark=matchMedia("(prefers-color-scheme: dark)");
let preference="system",savingMode=false;
function setColorMode(mode){
  preference=["dark","light"].includes(mode)?mode:"system";
  document.documentElement.dataset.colorMode=preference==="system"?(windowsDark.matches?"dark":"light"):preference;
  for(const button of byId("colorMode").querySelectorAll("button"))
    button.setAttribute("aria-pressed",String(button.dataset.mode===preference));
}
setColorMode("system");
windowsDark.addEventListener("change",()=>{if(preference==="system")setColorMode(preference)});
byId("colorMode").onclick=async e=>{
  const mode=e.target.closest("button")?.dataset.mode;
  if(!allowed||savingMode||!mode||mode===preference)return;
  const previous=preference;
  savingMode=true;setColorMode(mode);
  try{
    const reply=await api("/api/color-mode",{mode});
    if(reply.ok!==true)throw Error(t("无法保存颜色模式","Could not save color mode"));
  }catch(err){setColorMode(previous);toast(err.message,true)}
  finally{savingMode=false}
};
async function start(){
  allowed=false;byId("studio").inert=true;
  chrome();themeLabel();
  try{
    const [data,settings,style,color,sidebar]=await Promise.all([api("/api/devices"),api("/api/language"),api("/api/theme").catch(()=>({theme:"default"})),api("/api/color-mode").catch(()=>({mode:"system"})),api("/api/sidebar-mode").catch(()=>({mode:"auto"}))]);
    sidebarMode=sidebar?.mode==="expanded"?"expanded":"collapsed";
    setColorMode(color.mode);
    applyTheme(style.theme);
    language=settings.language==="en"?"en":"zh-CN";
    chrome();themeLabel();
    demo=data.demo===true;
    if(!demo && (await api("/api/disclaimer")).accepted!==true)await requestConsent();
    allowed=true;
    let remembered;
    try{remembered=localStorage.getItem("amg65-studio-device")}catch{}
    getInventory(data,data.devices?.find(d=>d.id===remembered&&d.connected)?.id);
    byId("studio").inert=false;
    if(!Object.hasOwn(routes,location.hash.slice(1)))history.replaceState(null,"","#devices");
    await render();
    clearInterval(pulse);pulse=setInterval(()=>{if(!document.hidden)ping(active)},2800);
  }catch(err){
    byId("studio").inert=false;showError(err,start);
  }
}
start();
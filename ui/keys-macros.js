// Studio key assignments and macros. Local drafts are never sent while editing.
import { keyMaterial, keyArtwork, syncKeyboardLook } from './keyboard-material.js';
import {confirmAction} from './liquid-confirm.js';
const clone = data => JSON.parse(JSON.stringify(data));
const snapshots = new Map(), pending = new Map();
const letters = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
const codes = new Map();
function group(start, names, labels = names) {
  names.forEach((name,i) => codes.set(start+i,[name,labels[i]]));
}
group(4, letters.map(l=>'Key'+l), letters);
group(30, Array.from('1234567890',d=>'Digit'+d), Array.from('1234567890'));
group(40, 'Enter Escape Backspace Tab Space Minus Equal BracketLeft BracketRight Backslash IntlHash Semicolon Quote Backquote Comma Period Slash CapsLock'.split(' '));
const fkeys = Array.from({length:24},(_,i)=>'F'+(i+1));
group(58,fkeys.slice(0,12)); group(104,fkeys.slice(12));
group(70,'PrintScreen ScrollLock Pause Insert Home PageUp Delete End PageDown ArrowRight ArrowLeft ArrowDown ArrowUp NumLock NumpadDivide NumpadMultiply NumpadSubtract NumpadAdd NumpadEnter Numpad1 Numpad2 Numpad3 Numpad4 Numpad5 Numpad6 Numpad7 Numpad8 Numpad9 Numpad0 NumpadDecimal IntlBackslash ContextMenu Power NumpadEqual'.split(' '));
const modifiers = ['L Ctrl','L Shift','L Alt','L Win','R Ctrl','R Shift','R Alt','R Win'];
group(224,'ControlLeft ShiftLeft AltLeft MetaLeft ControlRight ShiftRight AltRight MetaRight'.split(' '),modifiers);
const fromEvent = new Map([...codes].map(([n,[name]])=>[name,n]));
const keyNames = [...codes].map(([n,[,name]])=>[n,name]);
const nameOf = n=>codes.get(n)?.[1] || 'HID '+n;
const back = (v,def)=>Number.isFinite(v)?v:def;
const button = (id,title,cls='')=>'<button type="button" class="btn '+cls+'" id="km-'+id+'">'+title+'</button>';
const words = (t,list)=>list.map(([v,zh,en])=>[v,t(zh,en)]);
const mice = t=>words(t,[[1,'左键','Left'],[2,'右键','Right'],[4,'中键','Middle'],[8,'后退','Back'],[16,'前进','Forward']]);
const consumers = t=>words(t,[[205,'播放 / 暂停','Play / Pause'],[226,'静音','Mute'],[233,'音量 +','Volume +'],[234,'音量 −','Volume −'],[181,'下一首','Next'],[182,'上一首','Previous'],[183,'停止','Stop'],[402,'计算器','Calculator'],[404,'此电脑','My computer'],[394,'邮件','Mail'],[387,'播放器','Media player'],[547,'浏览器主页','Browser home'],[551,'刷新','Refresh'],[550,'停止加载','Stop loading'],[548,'浏览器后退','Browser back'],[549,'浏览器前进','Browser forward'],[545,'搜索','Search'],[554,'收藏','Favorites']]);
function options(ctx,list,value) {
  return list.map(([v,l])=>'<option value="'+ctx.escape(String(v))+'"'+(String(v)===String(value)?' selected':'')+'>'+ctx.escape(String(l))+'</option>').join('');
}
function pick(ctx,id,list,value) {
  const rows = [...list];
  if (Number.isInteger(value) && !rows.some(([v])=>v===value)) rows.push([value,'#'+value]);
  return '<select id="km-'+id+'">'+options(ctx,rows,value)+'</select>';
}
function style() {
  return `<style>
.km{display:grid;gap:16px;min-width:0}.km .panel{display:grid;gap:14px;min-width:0;padding:20px;border:1px solid var(--line);border-radius:var(--radius,3px);background:var(--panel)}
.km .km-line{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.km .km-spacer{flex:1}.km input:not([type=checkbox]),.km select{min-width:0;max-width:100%;background:var(--recess);color:var(--text);border:1px solid var(--line);border-radius:3px;padding:9px 11px;font:inherit}
.km .km-shelf{min-width:0;overflow:auto;padding:5px 4px 14px;container-type:inline-size}
.km .km-case{
  width:min(100%,960px);min-width:580px;margin-inline:auto;padding:clamp(7px,1.14cqw,12px);
  border:1px solid var(--ridge,var(--line));border-radius:clamp(13px,2cqw,22px);
  background:var(--case,var(--recess));container-type:inline-size;
  box-shadow:inset 0 2px var(--rim,#ffffff24),inset 0 -2px var(--depth,#0002),
    0 3px 0 var(--edge,var(--line)),0 5px 0 var(--ridge,var(--line)),0 8px 9px var(--shadow,#0003)
}
/* Four columns per U. The same inset on both axes keeps every 1U footprint square. */
.km .km-board{
  display:grid;width:100%;aspect-ratio:16 / 5;grid-template-columns:repeat(64,minmax(0,1fr));
  grid-template-rows:repeat(5,minmax(0,1fr));gap:0;background:var(--plate,var(--recess));
  border-radius:8px;box-shadow:0 0 0 2px var(--plate,var(--recess)),0 0 0 3px var(--depth,#0002)
}
#workspace #surface.amg-keyboard .km .km-board button.km-cap{
  margin:clamp(1px,.18cqw,1.8px);min-height:0;height:auto;width:auto;place-self:stretch;
  padding:clamp(4px,.74cqw,7px) clamp(3px,.7cqw,7px) 4px;gap:1px;
  font-size:clamp(11px,1.5cqw,14px)
}
.km .km-board .km-legend{white-space:nowrap}
.km .km-board .km-cap[data-kind=modifier] .km-legend{font-size:clamp(10px,1.35cqw,12px);letter-spacing:0}
@container (max-width:690px){
  .km .km-board .km-cap[data-kind=modifier] .km-legend{font-size:10px;letter-spacing:-.03em}
  #workspace #surface.amg-keyboard .km .km-board button.km-cap small{font-size:9px;padding-inline:1px}
}
.km .km-cap{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:2px;padding:1px;min-width:0;border-radius:3px;background:var(--recess);border:1px solid var(--line);color:var(--text);font:600 12px/1.2 var(--font);letter-spacing:.012em;overflow:hidden;cursor:pointer;align-items:flex-start;justify-content:flex-start;padding:8px 0 0 8px;background:#30353b;border-color:#383e44;color:#e2e6e9}.km .km-cap[title^='Esc ·']{background:#d9dde0;color:#20262c}
.km .km-cap small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--accent);font-size:10px}.km .km-cap:hover,.km .km-cap[aria-pressed=true]{border-color:var(--accent);background:var(--soft);color:var(--accent)}.km .km-cap.changed{box-shadow:inset 0 2px #ffb764}
.km .km-board .km-cap{position:relative;isolation:isolate}
.km .km-legend,.km .km-cap small{position:relative;z-index:2;pointer-events:none}
.km .km-cap small{color:inherit;background:color-mix(in srgb,currentColor 10%,transparent);border-radius:2px;padding:1px 3px}
.km .km-aux{display:flex;flex-wrap:wrap;width:min(100%,960px);margin-inline:auto;align-items:center;gap:8px;color:var(--muted);font-size:13px}
.km .km-aux button{display:inline-flex;align-items:center;gap:6px;font-size:13px;padding:5px 12px;min-width:66px}
.km .km-aux small{max-width:140px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#workspace .km [data-key-index][aria-pressed=true]{outline:2px solid var(--accent);outline-offset:1px;z-index:3}
#workspace .km [data-key-index].changed{position:relative}
#workspace .km .km-aux [data-key-index].changed::before{content:"";position:absolute;right:3px;top:3px;width:7px;height:7px;border-radius:50%;background:#ffb764;box-shadow:0 0 0 1px #5c3412;z-index:4;pointer-events:none}
.km .km-fields{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.km .km-mod{display:flex;flex-wrap:wrap;gap:10px;font-size:12px}.km input[type=checkbox]{accent-color:var(--accent)}.km .km-hint{font-size:13px;color:var(--muted);line-height:1.65;margin:0}
.km .km-title{font-size:17px;letter-spacing:.005em;font-weight:700}.km .km-steps{display:grid;gap:6px;max-height:330px;overflow:auto}.km .km-step{display:grid;align-items:center;grid-template-columns:32px minmax(100px,1fr) minmax(110px,1fr) auto auto auto;gap:6px}.km .km-step button{padding:7px 10px}.km .km-meter{accent-color:var(--accent);width:100%;height:7px}.km .km-bad{color:#ffc177}.km button:disabled{opacity:.48;cursor:not-allowed}.km .km-record{padding:16px;border:1px dashed var(--accent);border-radius:3px;outline-offset:3px;color:var(--accent)}.km [hidden]{display:none!important}
</style>`;
}
function same(a,b) {
  function sort(x){return x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x;}
  return JSON.stringify(a,(_,v)=>sort(v))===JSON.stringify(b,(_,v)=>sort(v));
}
function fields(c) { return {keymap:c?.keymap??{},macros:c?.macros??[]}; }
function editor(ctx,section) {
  const {root,t,toast}=ctx;
  const id = (ctx.demo?'demo:':'device:') + ctx.dev() + ':' + section;
  const isMacro=section==='macros';
  const initial=clone(fields(ctx.config));
  let model=clone(initial[section]);
  let busy=false;
  const $=id=>root.querySelector('#km-'+id);
  const old=pending.get(id);
  if(old && same(old.base,initial)) model=clone(old.draft);
  function remember() {
    if(!same(model,initial[section])) pending.set(id,{base:clone(initial),draft:clone(model)});
    else pending.delete(id);
  }
  ctx.onDispose?.(remember);
  function footer(){
    return '<section class="panel"><div class="km-line"><span id="km-state" class="muted"></span><span class="km-spacer"></span>'+button('rollback',t('载入上次保存前的草稿','Load previous snapshot'))+button('revert',t('撤销本轮修改','Discard changes'))+button('save',ctx.demo?t('保存演示','Save demo'):t('写入键盘','Write keyboard'),'primary')+'</div><p class="km-hint">'+
      (ctx.demo?t('演示配置与实机分离。','Demo data is isolated from hardware.'):t('这是本地配置，不是键盘回读。写入会覆盖整张基础键位表；保存宏还会覆盖全部宏。快照仅在本次会话内有效。','Local profile, not device readback. Saving replaces all base mappings; saving macros also replaces every macro. Snapshots last for this session.'))+'</p></section>';
  }
  const online = s=>ctx.demo || (s?.linked && !s.busy && ['wired','dongle'].includes(s.connection));
  let canCommit=true;
  function refreshConnection(){if($('save'))status(canCommit);}
  root.addEventListener('studio:status',refreshConnection);
  ctx.onDispose?.(()=>root.removeEventListener('studio:status',refreshConnection));
  function status(valid=true){
    canCommit=valid;
    const dirty=!same(model,initial[section]);
    $('save').disabled=!dirty||busy||!valid||!online(ctx.status);
    $('revert').disabled=!dirty||busy;
    $('rollback').disabled=!snapshots.has(id)||busy;
    $('state').textContent=!online(ctx.status)?t('离线或忙碌 · 仅可编辑草稿','Offline or busy · Draft only'):dirty?t('草稿 · 尚未保存','Unsaved draft'):t('本地配置','Local profile');
  }
  function wire(draw,check=()=>true) {
    $('revert').onclick=()=>{model=clone(initial[section]);draw();};
    $('rollback').onclick=()=>{if(snapshots.has(id)){model=clone(snapshots.get(id));draw();}};
    $('save').onclick=async()=>{
      if(busy||!online(ctx.status)||!check()||same(initial[section],model))return;
      const target=ctx.dev('/'+section), base=ctx.dev();
      const ready=clone(model);
      if(!ctx.demo && !await confirmAction(ctx,(isMacro?t('全部宏和整张键位表将被覆盖。','All macros AND the full keymap will be replaced.'):t('整张基础键位表将被覆盖。','The entire base keymap will be replaced.'))+'\n'+t('无法读取键盘原有设置。未在本地配置的按键可能恢复默认。确认已另行备份并继续？','Existing hardware settings cannot be read. Unlisted keys may reset. Continue only if you have a separate backup.'),{write:true}))return;
      busy=true;
      const host=root.querySelector('.km');
      host.inert=true;
      try{
        if(!ctx.demo){
          const link=await ctx.api(ctx.dev('/status'));
          if(!online(link)||link.connection!==ctx.status.connection)throw Error(t('键盘未连接、忙碌或连接方式变化。','Keyboard offline, busy or connection changed.'));
          if(ctx.signal?.aborted||!host.isConnected)return;
        }
        const latest=await ctx.api(base);
        if(ctx.signal?.aborted||!host.isConnected)return;
        if(!latest?.config||!same(initial,fields(latest.config))) throw Error(t('本地配置已变更，请刷新后重试。','Local profile changed. Refresh first.'));
        snapshots.set(id, clone(initial[section]));
        const res=await ctx.api(target,{[section]:ready});
        if(res?.ok===false) throw Error(res.error||'No acknowledgement');
        initial[section]=ready;
        if(ctx.config)ctx.config[section]=clone(ready);
        pending.delete(id);
        busy=false; // Clear before draw: it replaces the original host and initializes new controls.
        if(host.isConnected){draw();toast(ctx.demo?t('已保存演示配置','Demo saved'):t('键盘已应答','Keyboard acknowledged'));}
      }catch(e){
        toast(e.message+' · '+t('请刷新核对本地状态，未确认设备写入。','Refresh to check local state. Device write unconfirmed.'),true);
      }finally{busy=false;host.inert=false;if(host.isConnected)status(check());}
    };
  }
  return {$,footer,wire,status,get data(){return model;},set data(v){model=v;}};
}

export function renderKeys(ctx){
  const {root,t,escape:esc,toast}=ctx;
  // The view root survives draft redraws; read the appearance preference once per visit.
  if(ctx.definition.id==='leobog-amg65'){
    root.classList.add('amg-keyboard');
    syncKeyboardLook(ctx,root);
    ctx.onDispose?.(()=>{root.classList.remove('amg-keyboard');delete root.dataset.look;});
  }
  const keys=ctx.definition.layout.keys.filter(k=>Number.isInteger(k.key_index));
  const edit=editor(ctx,'keymap'), {$}=edit;
  const macros=ctx.config.macros||[];
  const types=words(t,[['default','默认','Default'],['key','键盘 / 快捷键','Key / shortcut'],['consumer','媒体与系统','Media & OS'],['mouse','鼠标','Mouse'],['scroll','滚动','Wheel'],['multi','多键组合','Multi-key'],['macro','宏','Macro'],['disabled','禁用','Disabled']]);
  let selected=keys.find(k=>k.key_index===49)||keys[0];
  function label(a){
    if(!a)return '';
    if(a.type==='key')return [...modifiers.filter((_,i)=>a.mods&(1<<i)),...(a.hid?[nameOf(a.hid)]:[])].join('+');
    if(a.type==='multi')return a.keys.filter(Boolean).map(nameOf).join('+');
    if(a.type==='macro')return macros.find(m=>m.id===a.macro)?.name||t('未绑定','Unbound');
    if(a.type==='consumer')return consumers(t).find(([n])=>n===a.usage)?.[1]||'#'+a.usage;
    if(a.type==='mouse')return mice(t).filter(([n])=>a.buttons&n).map(([,s])=>s).join('+');
    if(a.type==='scroll')return a.delta>0?'↑':'↓';
    return types.find(([v])=>v===a.type)?.[1]||a.type;
  }
  function draw(){
    const map=edit.data, index=selected.key_index, action=map[index]||{type:'default'};
    const caps=[],aux=[];
    for(const k of keys){
      const i=k.key_index, summary=label(map[i]);
      const changed=!same(map[i],ctx.config.keymap?.[i]);
      const name=esc(k.label+' · '+i+(summary?' → '+summary:''));
      const attrs=`aria-pressed="${k===selected}" data-key-index="${i}" title="${name}"`;
      const legend=`<span class="km-legend">${esc(k.label)}</span>${summary?'<small>'+esc(String(summary))+'</small>':''}`;
      if(k.label==='Vol+'||k.label==='Vol-'){
        aux.push(`<button type="button" class="btn ${changed?'changed':''}" ${attrs}>${legend}</button>`);
        continue;
      }
      const cap=keyMaterial(ctx,k.label,i);
      const finish=`data-kind="${esc(cap.kind)}" data-tone="${esc(cap.tone)}" ${cap.arcticDark?'data-arctic-dark="true"':''} data-cap-material="${esc(cap.material)}" data-cap-motif="${esc(cap.motif)}"`;
      caps.push(`<button type="button" class="km-cap ${changed?'changed':''}" ${attrs} ${finish} style="grid-column:${1+Math.round(k.x*4)}/span ${Math.round(k.w*4)};grid-row:${1+Math.round(k.y)}">${keyArtwork(ctx,cap)}${legend}</button>`);
    }
    const extras=aux.length?'<div class="km-aux"><span>'+t('音量控制','Volume controls')+'</span>'+aux.join('')+'</div>':'';
    root.innerHTML=style()+'<div class="km"><section class="panel"><div class="km-line"><strong class="km-title">'+t('基础层','Base layer')+'</strong><span class="muted">'+Object.keys(map).length+' '+t('项自定义 · 橙色为本轮更改','custom · amber marks changes')+'</span><span class="km-spacer"></span>'+button('clear',t('重置全部草稿','Reset draft to defaults'))+'</div><div class="km-shelf"><div class="km-case"><div class="km-board">'+caps.join('')+'</div></div></div>'+extras+'</section><section class="panel"><div class="km-line"><strong class="km-title">'+esc(selected.label)+' · '+index+'</strong><span class="muted">'+esc(String(label(action)))+'</span><span class="km-spacer"></span>'+button('f13',t('继续助手 · F13','Continue · F13'))+button('reset',t('恢复此键','Reset key'))+'</div><div class="km-line">'+pick(ctx,'type',types,action.type)+'<div id="km-fields" class="km-fields"></div><span class="km-spacer"></span>'+button('stage',t('加入草稿','Stage assignment'),'primary')+'</div><p class="km-hint">'+t('先选键，再加入草稿。F13 仅输出功能键，需在独立的继续助手中启用 F13；不修改 Fn 层。','Select a key, then stage the assignment. F13 needs the separate Continue companion set to F13. Fn layer is unchanged.')+'</p></section>'+edit.footer()+'</div>';
    for(const cap of root.querySelectorAll('[data-key-index]'))cap.onclick=()=>{selected=keys.find(k=>k.key_index===Number(cap.dataset.keyIndex));draw();root.querySelector('[data-key-index="'+selected.key_index+'"]')?.focus({preventScroll:true});};
    $('reset').onclick=()=>{delete map[index];draw();};
    $('clear').onclick=async()=>{if(await confirmAction(ctx,t('清空草稿中的全部改键？尚不会写入。','Reset all draft bindings? No device write.'))){edit.data={};draw();}};
    $('f13').onclick=()=>{map[index]={type:'key',hid:104,mods:0};draw();};
    function build(){
      const type=$('type').value,a=type===action.type?action:{};
      const mods=modifiers.map((s,i)=>'<label><input type="checkbox" data-bit="'+(1<<i)+'" '+(a.mods&(1<<i)?'checked':'')+'> '+s+'</label>').join('');
      let html='';
      if(type==='key')html=pick(ctx,'hid',[[0,t('仅修饰键','Modifier only')],...keyNames],a.hid??4)+'<div class="km-mod">'+mods+'</div>';
      if(type==='consumer')html=pick(ctx,'usage',consumers(t),a.usage);
      if(type==='mouse')html=pick(ctx,'buttons',mice(t),a.buttons);
      if(type==='scroll')html=pick(ctx,'delta',[[1,t('向上','Up')],[-1,t('向下','Down')]],a.delta);
      if(type==='multi')html=[0,1,2].map(i=>pick(ctx,'multi'+i,[[0,'—'],...keyNames],a.keys?.[i]??[4,5,0][i])).join('');
      if(type==='macro')html=macros.length?pick(ctx,'macro',macros.map((m,i)=>[i,m.name||'#'+(i+1)]),Math.max(0,macros.findIndex(m=>m.id===a.macro)))+pick(ctx,'mode',words(t,[[0,'一次','Once'],[1,'重复','Repeat'],[2,'再按停止','Toggle']]),a.mode)+'<input id="km-count" type="number" min="1" max="255" value="'+Math.max(1,back(a.count,1))+'" aria-label="Repeat">':t('请先保存一个宏。','Save a macro first.');
      $('fields').innerHTML=html;
      if($('mode')){const sync=()=>$('count').hidden=$('mode').value!=='1';$('mode').onchange=sync;sync();}
      $('stage').disabled=type==='macro'&&!macros.length;
    }
    $('type').onchange=build;build();
    $('stage').onclick=()=>{
      const type=$('type').value,a={type},n=k=>Number($(k).value);
      if(type==='key'){
        a.hid=n('hid');a.mods=[...root.querySelectorAll('[data-bit]:checked')].reduce((v,k)=>v|Number(k.dataset.bit),0);
        if(!a.hid&&!a.mods)return toast(t('请选择一个按键或修饰键。','Choose a key or modifier.'),true);
      }
      if(type==='consumer')a.usage=n('usage');
      if(type==='mouse')a.buttons=n('buttons');
      if(type==='scroll')a.delta=n('delta');
      if(type==='multi'){
        a.keys=[0,1,2].map(i=>n('multi'+i)).filter(Boolean);
        if(new Set(a.keys).size!==a.keys.length||a.keys.length<2)return toast(t('请选择两到三个不同按键。','Select two or three distinct keys.'),true);
      }
      if(type==='macro'){
        const macro=macros[n('macro')];
        if(!macro?.events?.length)return toast(t('宏没有步骤。','Macro has no steps.'),true);
        a.macro=macro.id;a.mode=n('mode');
        if(a.mode===1){if(!$('count').checkValidity()||!n('count'))return toast('1–255',true);a.count=n('count');}
      }
      if(type==='default')delete map[index];else map[index]=a;
      draw();
    };
    edit.wire(draw);edit.status();
  }
  draw();
}

// Include slot directory, nonempty slot headers and implicit 10 ms gaps.
export function macroStats(list) {
  let bytes=400, steps=0, balanced=true;
  for(const m of list){
    let keyBefore=false;
    const held=new Set();
    if(m.events.length)bytes+=8;
    for(const [kind,value] of m.events){
      steps++;bytes+=4;
      if(kind==='delay'){keyBefore=false;continue;}
      if(keyBefore)bytes+=4;
      keyBefore=true;
      const key=(kind.startsWith('mouse')?'m':'k')+value;
      if(kind.endsWith('down')){
        if(held.has(key))balanced=false;
        held.add(key);
      }else if(!held.delete(key))balanced=false;
    }
    if(held.size)balanced=false;
  }
  return {bytes,steps,balanced};
}
export function renderMacros(ctx){
  const {root,t,escape:esc,toast}=ctx;
  const edit=editor(ctx,'macros'),{$}=edit;
  const info=ctx.definition.features.macros;
  const maxSlots=Math.min(info.slots||100,100), maxSteps=info.capacity_events||650;
  const kinds=words(t,[['down','按下','Key down'],['up','松开','Key up'],['delay','等待 · ms','Delay · ms'],['mouse_down','鼠标按下','Mouse down'],['mouse_up','鼠标松开','Mouse up']]);
  let active=0,recording=false;
  function allowed(stats){
    return stats.bytes<=3582&&stats.steps<=maxSteps&&edit.data.length<=maxSlots;
  }
  function valid(){
    const stats=macroStats(edit.data);
    return !recording&&stats.balanced&&allowed(stats)&&edit.data.every(m=>String(m.name||'').trim()&&m.events.length);
  }
  function stats(){
    const s=macroStats(edit.data);
    $('meter').value=s.bytes;
    $('stats').textContent=edit.data.length+'/'+maxSlots+' '+t('宏','macros')+'  ·  '+s.steps+'/'+maxSteps+' '+t('步骤','steps')+'  ·  '+s.bytes+'/3582 B';
    $('issue').textContent=!allowed(s)?t('超出容量，请删减步骤。','Capacity exceeded. Remove some steps.'):!s.balanced?t('按下与松开必须配对。','Pair each press with a release.'):!valid()&&!recording?t('请为每个宏命名并添加步骤。','Name each macro and add steps.'):'';
    edit.status(valid());
  }
  function draw(){
    recording=false;delete root.dataset.recording;
    const list=edit.data;
    active=Math.max(0,Math.min(active,list.length-1));
    const m=list[active];
    const selector=pick(ctx,'list',list.map((v,i)=>[i,(i+1)+'  ·  '+(v.name||'—')]),m?active:undefined);
    const title='<div class="km-line"><strong class="km-title">'+t('宏库','Macro library')+'</strong><span id="km-stats" class="muted"></span><span class="km-spacer"></span>'+button('new',t('新建宏','New macro'),'primary')+'</div><progress id="km-meter" class="km-meter" max="3582"></progress>';
    const choices=m?'<div class="km-line">'+selector+'<input maxlength="64" id="km-name" aria-label="Macro name" value="'+esc(String(m.name||''))+'"><span class="km-spacer"></span>'+button('clone',t('复制','Duplicate'))+button('delete',t('删除宏','Delete macro'),'danger')+'</div>':'<p class="km-hint">'+t('从一个按键开始，逐步添加等待或鼠标动作。保存后可在基础层绑定。','Create a macro, add key or mouse actions and delays, then bind it in the base layer.')+'</p>';
    const controls=m?'<section class="panel"><div class="km-line">'+button('pair',t('+ 按键对','+ Key pair'))+button('wait',t('+ 等待','+ Delay'))+button('mouse',t('+ 鼠标对','+ Mouse pair'))+button('one',t('+ 单步','+ Step'))+'<span class="km-spacer"></span>'+button('rec',t('录制键盘','Record keys'))+'</div><div hidden tabindex="0" id="km-capture" class="km-record"></div><div class="km-steps" id="km-steps"></div><p class="km-hint">'+t('仅在录制区聚焦时采集按键；Esc 或失焦停止。不要输入隐私信息。相邻动作之间设备编码自动补 10 ms。','Only the focused recording area captures input. Esc or blur stops. Avoid private data. Adjacent actions receive an automatic 10 ms gap.')+'</p></section>':'';
    root.innerHTML=style()+'<div class="km"><section class="panel">'+title+choices+'<span id="km-issue" class="km-bad" role="status"></span></section>'+controls+edit.footer()+'</div>';
    $('new').disabled=list.length>=maxSlots;
    function addMacro(events){
      if(list.length>=maxSlots)return;
      list.push({id:crypto.randomUUID?.()||'s'+Date.now()+'-'+list.length,name:t('宏 ','Macro ')+(list.length+1),events});
      active=list.length-1;draw();
    }
    $('new').onclick=()=>addMacro([]);
    edit.wire(draw,valid);stats();
    if(!m)return;
    $('list').onchange=()=>{active=Number($('list').value);draw();};
    $('name').oninput=()=>{m.name=$('name').value;$('list').options[active].textContent=(active+1)+' · '+m.name;stats();};
    $('clone').disabled=list.length>=maxSlots;
    $('clone').onclick=()=>addMacro(clone(m.events));
    $('delete').onclick=async()=>{
      const refs=Object.values(ctx.config.keymap||{}).filter(a=>a?.type==='macro'&&a.macro===m.id);
      if(refs.length)return toast(t('请先解除这些按键的绑定：','Unbind keys first: ')+refs.length,true);
      if(await confirmAction(ctx,t('从草稿删除此宏？','Delete macro from draft?'))){list.splice(active,1);draw();}
    };
    const steps=m.events;
    function append(events){
      steps.push(...events);
      if(!allowed(macroStats(list))){steps.splice(steps.length-events.length);toast(t('宏已达容量上限。','Macro capacity reached.'),true);return false;}
      return true;
    }
    function showSteps(end=false){
      const table=$('steps'),top=table.scrollTop;
      table.innerHTML=steps.map(([kind,v],i)=>{
        const input=kind==='delay'?'<input type="number" min="0" max="65535" value="'+Number(v)+'" aria-label="ms">':pick(ctx,'value'+i,kind.startsWith('mouse')?mice(t).slice(0,3):keyNames,v);
        return '<div class="km-step"><small>'+(i+1)+'</small>'+pick(ctx,'kind'+i,kinds,kind)+input+'<button class="btn" type="button" aria-label="Move up" '+(!i?'disabled':'')+'>↑</button><button class="btn" type="button" aria-label="Move down" '+(i===steps.length-1?'disabled':'')+'>↓</button><button class="btn" type="button" aria-label="Remove">×</button></div>';
      }).join('');
      Array.from(table.children).forEach((row,i)=>{
        const [,kind,value,up,down,remove]=row.children;
        kind.onchange=()=>{
          const k=kind.value, prior=steps[i];
          const family=x=>x==='delay'?0:x.startsWith('mouse')?1:2;
          steps[i]=[k,family(k)===family(prior[0])?prior[1]:[100,1,4][family(k)]];
          showSteps();
        };
        value.onchange=()=>{const v=Number(value.value);if(value.value!==''&&value.checkValidity())steps[i][1]=v;else value.value=steps[i][1];stats();};
        const move=j=>{[steps[i],steps[j]]=[steps[j],steps[i]];showSteps();};
        up.onclick=()=>move(i-1);down.onclick=()=>move(i+1);
        remove.onclick=()=>{steps.splice(i,1);showSteps();};
      });
      table.scrollTop=end?table.scrollHeight:top;stats();
    }
    const sets={pair:[['down',4],['up',4]],mouse:[['mouse_down',1],['mouse_up',1]],wait:[['delay',100]],one:[['down',4]]};
    for(const [op,events] of Object.entries(sets))$(op).onclick=()=>{if(append(clone(events)))showSteps(true);};
    const box=$('capture'), held=new Set();
    let last=0;
    function stop(){
      if(!recording)return;
      recording=false;delete root.dataset.recording;
      for(const value of held)append([['up',value]]);
      held.clear();box.hidden=true;
      $('rec').textContent=t('录制键盘','Record keys');showSteps(true);
    }
    function indicate(){
      box.textContent=t('录制中 · Esc 停止 · 已录步骤 ','Recording · Esc to stop · Steps ')+steps.length;
    }
    $('rec').onclick=()=>{
      if(recording){stop();return;}
      recording=true;last=0;root.dataset.recording='true';
      box.hidden=false;indicate();box.focus();stats();
      $('rec').textContent=t('停止','Stop');
    };
    $('rec').onmousedown=e=>{if(recording)e.preventDefault();};
    box.onblur=stop;
    box.onkeydown=box.onkeyup=e=>{
      if(!recording)return;
      e.preventDefault();e.stopPropagation();
      if(e.code==='Escape'){stop();return;}
      const key=fromEvent.get(e.code), down=e.type==='keydown';
      if(!key||e.repeat||held.has(key)===down)return;
      const now=performance.now(), events=[];
      if(last)events.push(['delay',Math.min(65535,Math.round(now-last))]);
      events.push([down?'down':'up',key]);
      if(!append(events)){stop();return;}
      if(down)held.add(key);else held.delete(key);
      last=now;indicate();stats();
    };
    showSteps();
  }
  ctx.onDispose?.(()=>{delete root.dataset.recording;recording=false;});
  draw();
}

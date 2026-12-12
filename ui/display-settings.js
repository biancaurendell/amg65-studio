// AMG65 Studio · host-side drafts. No hardware calls while editing.
import {createUserMediaLibrary} from "./user-media-library.js";
function panel(ctx, content) {
  const {root, t, demo, device, definition} = ctx;
  const base = ctx.dev('').replace(/\/$/, '');
  const call = async (suffix, body) => {
    let r;
    try {r = await ctx.api(base + '/' + suffix, body)}
    catch(e) {
      // Optional OEM resources return HTTP 200 + {ok:false} when not installed.
      if (/^(?:originals\/|library(?:\/|$))/.test(suffix) && e.status===200 && e.payload?.ok===false && !e.payload.error) return null;
      if (suffix.startsWith('media?')) {
        if (/expected a 63x5/i.test(e.message)) throw Error(t('逐格取色需要 63 × 5 或等比例灯格图，请改用「完整保留」再导入。','Use a 63 × 5 LED grid or select Contain and import again.'));
        if (/not an image|no frames|empty gif/i.test(e.message)) throw Error(t('图片无法解码，请换一张完整的 PNG、JPG、WebP 或 GIF。','Cannot decode this file. Try a valid PNG, JPG, WebP or GIF.'));
      }
      throw e;
    }
    if (r?.ok===false && !r.error && /^(?:originals\/|library(?:\/|$))/.test(suffix)) return null;
    if (!r || r.ok === false) throw Error(r?.error || t('请求未完成','Request did not complete'));
    return r;
  };
  root.innerHTML = `<section class="ds">
    <style>
      .ds{display:grid;gap:14px;min-width:0;--ds-space:clamp(14px,1.6vw,24px);font:14px/1.45 var(--font);color:var(--text)}
      .ds *{box-sizing:border-box;min-width:0}
      .ds .ds-panel{padding:var(--ds-space);display:grid;gap:15px;align-content:start;background:var(--panel)}
      .ds h2,.ds h3,.ds p{margin:0}.ds h2{font-size:16px;font-weight:650}.ds h3{font-size:14px;font-weight:600}
      .ds p,.ds small{color:var(--muted);font-size:12px;line-height:1.6;overflow-wrap:anywhere}
      .ds .ds-row,.ds .ds-split{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
      .ds .ds-split{justify-content:space-between}
      .ds label{font-size:13px;display:inline-flex;align-items:center;gap:9px}
      .ds input,.ds select{accent-color:var(--accent);max-width:100%}
      .ds input[type=number],.ds select,.ds input[type=text],.ds button.btn{font-size:13px;padding:7px 12px;min-height:34px;border-radius:3px}
      .ds input[type=number],.ds select,.ds input[type=text]{border:1px solid var(--line);color:var(--text);background:var(--recess)}
      .ds input[type=number]{width:76px;font-family:var(--mono);padding-inline:8px}
      .ds input[type=checkbox]{width:16px;height:16px}
      .ds input[type=color]{width:34px;height:32px;padding:0;border:0;background:transparent;cursor:pointer}
      .ds input[type=file]{width:min(280px,100%);color:var(--muted);font-size:12px}
      .ds input[type=file]::file-selector-button{border:1px solid var(--line);background:var(--bg);color:var(--text);border-radius:3px;padding:8px 12px;margin-right:10px;cursor:pointer;font:500 13px var(--font)}
      .ds input[type=file]:hover::file-selector-button{border-color:var(--accent)}
      .ds .ds-line{padding-block:16px;border-top:1px solid var(--line);font-size:14px}
      .ds .ds-line:has(input:disabled){color:var(--muted)}
      .ds .ds-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:var(--line)}
      .ds .ds-grid>.ds-panel{gap:0}.ds .ds-grid p{margin:7px 0 16px}
      .ds .ds-grid .ds-line:last-child{padding-bottom:0}
      .ds .ds-stage{padding:0;gap:0}
      .ds .ds-stage-head{padding:14px var(--ds-space)}
      .ds #ds-count,.ds output{font:12px var(--mono);font-variant-numeric:tabular-nums}
      .ds #ds-count{white-space:nowrap}
      .ds .ds-display{background:#070b10;padding:clamp(24px,3.5vw,54px) var(--ds-space)}
      .ds #ds-matrix{display:block;width:100%;cursor:crosshair;touch-action:none;background:#070b10}
      .ds .ds-transport{display:flex;gap:14px;align-items:center;padding:12px var(--ds-space);background:var(--recess);flex-wrap:wrap}
      .ds #ds-pause{min-width:70px}.ds #ds-scrub{flex:1 1 180px;height:24px}
      .ds .ds-editor{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,28%);align-items:stretch}
      .ds .ds-tools,.ds .ds-rail{display:grid;gap:14px;align-content:start;padding:var(--ds-space)}
      .ds .ds-rail{border-left:1px solid var(--line)}
      .ds .ds-rail label{line-height:1.45}
      .ds .ds-range{display:grid;grid-template-columns:1fr auto;gap:8px;font-size:13px;align-items:center}
      .ds .ds-range output{color:var(--accent)}.ds .ds-range input{grid-column:1/-1;width:100%}
      .ds .ds-tools>div,.ds .ds-tools>details{padding-top:13px;border-top:1px solid var(--line)}
      .ds .ds-tools>div:first-child{padding:0;border:0}
      .ds #ds-drop{display:grid;gap:7px}.ds #ds-drop:focus-within{color:var(--accent)}
      .ds .ds-tools #ds-text{flex:1;max-width:360px}.ds .ds-tools #ds-style{flex:1;max-width:235px}
      .ds .ds-tools .ds-tool-name{width:78px;flex-shrink:0;color:var(--muted);font-size:13px}
      .ds .ds-tools summary{cursor:pointer;color:var(--muted);font-size:13px}
      .ds .ds-tools summary:hover{color:var(--accent)}.ds .ds-tools details[open] summary{margin-bottom:12px}
      .ds .ds-lcd{display:grid;gap:12px;min-width:0}
      .ds .ds-lcd-card{container-type:inline-size}
      .ds .ds-lcd-inline{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;gap:12px}
      .ds .ds-lcd-preview{margin:0;min-width:0;width:100%;max-width:240px}
      .ds .ds-lcd-preview figcaption{margin-top:5px;color:var(--muted);font-size:12px}
      .ds .ds-lcd-inline .ds-screen{border:1px solid var(--line);border-radius:7px}
      @container (min-width:330px){.ds .ds-lcd-inline{grid-template-columns:minmax(126px,.9fr) minmax(0,1.1fr);gap:clamp(12px,1.4vw,20px)}}
      .ds .ds-screen{display:grid;place-items:center;overflow:hidden;background:var(--recess);aspect-ratio:16/9}
      .ds .ds-screen img{display:block;width:100%;height:100%;object-fit:contain}
      .ds .ds-track{display:grid;gap:4px;background:var(--bg);color:var(--muted);font-size:12px;overflow-wrap:anywhere;position:sticky;top:var(--bar-height,62px);z-index:2;padding:5px 0}
      .ds #ds-result[data-error=true]{color:var(--danger,#ff9586)}.ds progress{width:100%;height:5px;accent-color:var(--accent)}
      .ds [hidden]{display:none!important}.ds button:disabled{opacity:.46;cursor:not-allowed}
      .ds :focus-visible{outline:2px solid var(--accent);outline-offset:3px}
      .ds dialog{max-width:min(440px,90vw);background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:4px;padding:24px}
      .ds dialog::backdrop{background:#0009}.ds dialog p{margin:16px 0}
      .ds #ds-playlist{max-height:120px;overflow:auto;padding-inline-start:21px;color:var(--muted);font-size:13px;overflow-wrap:anywhere;margin:0}
      @media(max-width:1060px){.ds .ds-tools .ds-tool-name{width:65px}.ds .ds-transport{gap:9px}.ds .ds-tools input[type=file]{width:min(220px,100%)}}
      @media(max-width:850px){.ds .ds-editor,.ds .ds-lcd,.ds .ds-grid{grid-template-columns:1fr}.ds .ds-screen{max-width:335px;width:100%;justify-self:center}.ds .ds-rail{border-left:0;border-top:1px solid var(--line)}.ds .ds-tools .ds-tool-name{width:100%}}
      .ds .ds-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:12px}
      .ds .ds-actions .ds-panel{padding:14px var(--ds-space);gap:10px;align-content:start}
      .ds .ds-actions button.btn{flex:1 0 auto;max-width:100%;white-space:normal}
      .ds .ds-actions h3{font-size:16px}
      .ds .ds-saved{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px 8px}
      .ds .ds-saved .ds-saved-title{grid-column:1;grid-row:1;font-weight:600}
      .ds .ds-saved-list{grid-column:1/-1;grid-row:2;display:flex;flex-wrap:wrap;gap:6px;min-width:0;max-height:138px;overflow:auto;padding:2px}
      .ds .ds-saved-list button.ds-pick{flex:0 1 auto;min-width:0;text-align:left;overflow-wrap:anywhere}
      .ds .ds-saved-list .ds-pick[aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 13%,var(--panel))}
      .ds .ds-saved .ds-remove{grid-row:1;grid-column:2;justify-self:end;min-height:28px;padding:3px 9px}
      .ds .ds-history .ds-receipt{display:grid;text-align:left;gap:5px;width:100%;border:1px solid var(--line);border-radius:6px;padding:7px 9px;background:var(--panel);color:var(--text);cursor:pointer}
      .ds .ds-history .ds-receipt:hover,.ds .ds-history .ds-receipt:focus-visible{border-color:var(--accent)}
      .ds .ds-receipt span{font-size:12px;color:var(--accent);font-weight:600}
      .ds .ds-output-note:empty,.ds .ds-saved-status:empty{display:none}
      .ds .ds-output-note,.ds .ds-saved-status{color:var(--muted);overflow-wrap:anywhere}
      .ds .ds-saved-status[data-error=true]{color:var(--danger,#ff9586)}
      .ds .ds-actions small{font-variant-numeric:tabular-nums}
      .ds #ds-more,.ds #ds-lcd-card{scroll-margin-block:96px 20px}
      .ds #ds-lcd-editor{border-top:1px solid var(--line);padding-top:12px}
      .ds #ds-lcd-editor[hidden]{display:none}
      .ds #ds-lcd-editor h4{margin:0;font-size:14px}
      .ds #ds-more summary{font-weight:600;color:var(--accent)}
      .ds .ds-track:has(#ds-result:empty):has(progress[hidden]){display:none}
      .ds #ds-report{padding:10px var(--ds-space);background:var(--panel);font-size:12px;font-variant-numeric:tabular-nums}
      .ds #ds-link{color:var(--text);font-size:13px}.ds #ds-job{color:var(--muted);overflow-wrap:anywhere}
      .ds #ds-job[data-error=true]{color:var(--danger,#ff9586)}
      .ds .ds-history{display:flex;flex-wrap:wrap;gap:16px;align-items:start}
      .ds .ds-history figure{flex:1 1 215px;max-width:520px;margin:9px 0 0}
      .ds .ds-history figcaption{margin:0 0 5px;color:var(--muted);font-size:12px}
      .ds .ds-history canvas{display:block;width:100%;height:auto}
      .ds .ds-history #ds-history-lcd{flex:0 1 200px}
      .ds #ds-last-lcd{display:block;width:120px;max-width:100%;height:auto}
    </style>
    <div class="ds-track"><div role="status" id="ds-result" aria-live="polite"></div><progress id="ds-progress" value="0" max="1" hidden></progress></div>
    ${content}
    <dialog aria-labelledby="ds-title"><h2 id="ds-title"></h2><p>${t('将覆盖键盘上对应的内容。操作完成前请勿断开设备或关闭应用。','This overwrites the selected item on the keyboard. Keep the app open and the keyboard connected until complete.')}</p>
      <form method="dialog" class="ds-split"><button class="btn" autofocus value="no">${t('取消','Cancel')}</button><button class="btn primary" value="yes">${t('确认写入','Confirm write')}</button></form>
    </dialog>
  </section>`;
  const host = root.querySelector('.ds'), $ = id => host.querySelector('#ds-' + id);
  const alive = () => host.isConnected && !ctx.signal?.aborted;
  const report = (s,err=false) => {
    $('result').textContent = s;
    $('result').dataset.error = String(err);
    if (err && alive()) ctx.toast(s,true);
  };
  const permit = (f, status=ctx.status) => {
    const spec = definition.features?.[f];
    const link = status && 'connection' in status ? status.connection : device?.connected;
    return !!spec && (demo || (!!link && status?.linked !== false && (!spec.connections || spec.connections.includes(link))));
  };
  let busy=false;
  const writeBlock=f=>{
    if(!permit(f)){
      const con=definition.features?.[f]?.connections;
      return con?.length===1&&con[0]==='wired'
        ?t('请用 USB 数据线连接键盘，再写入。','Connect the keyboard via USB to write.')
        :t('请先连接键盘。','Connect the keyboard before writing.');
    }
    if(!demo&&ctx.status?.busy)return t('键盘正在处理上一项操作，请稍后再试。','The keyboard is busy. Try again when the current job finishes.');
    if(($(f==='lcd'?'upload-lcd':'write-'+f))?.dataset.ready==='no')return t('先导入文件，或者从「导入记录」选一项。','Import a file or choose one from My media first.');
    return '';
  };
  const update = () => {
    for (const b of host.querySelectorAll('[data-ds]')){
      if(b.hasAttribute('data-write-intent')){
        const reason=writeBlock(b.dataset.ds);
        b.disabled=busy;
        const note=$(b.dataset.ds+'-write-note');
        if(note&&note.textContent!==reason)note.textContent=reason;
      }else b.disabled=busy||(!demo&&!!ctx.status?.busy)||!permit(b.dataset.ds)||b.dataset.ready==='no';
    }
  };
  const writeIntent=f=>{
    if(busy||!alive())return false;
    const reason=writeBlock(f);
    if(!reason)return true;
    report(reason,true);
    return false;
  };
  const run = async fn => {
    if (busy || !alive()) return;
    busy=true; update();
    const controls=[...host.querySelectorAll('button:not([data-ds]):not(dialog button), input, select')].filter(b=>!b.disabled);
    controls.forEach(b=>b.disabled=true);
    try {await fn()} catch (e) {report(e.message||String(e),true)}
    finally {controls.forEach(b=>b.disabled=false);busy=false;update();$('progress').hidden=true}
  };
  const write = (feature,label,fn) => run(async()=>{
    if (!demo) {
      const dlg=host.querySelector('dialog[aria-labelledby="ds-title"]');
      $('title').textContent=label;
      dlg.returnValue='no';
      const ok=await new Promise(resolve=>{
        dlg.onclose=()=>resolve(dlg.returnValue==='yes');
        dlg.showModal();
      });
      if(!ok||!alive())return;
      const status = await call('status');
      if(!permit(feature,status)||status.busy) throw Error(t('设备未就绪，请检查连接或等待当前操作结束。','Device unavailable. Check the connection or wait for the current job.'));
    }
    if(!alive())return;
    report(t('正在处理，请保持连接…','Working. Keep the device connected…'));
    await fn();
    if(alive())report(demo?t('模拟完成，未写入键盘。','Simulation complete. No device was changed.'):t('操作完成。','Operation complete.'));
  });
  update();
  const ticker=setInterval(()=>{if(!alive())clearInterval(ticker);else update()},1400);
  ctx.onDispose?.(()=>{clearInterval(ticker);host.querySelectorAll('dialog[open]').forEach(dlg=>dlg.close('no'))});
  if(demo)report(t('演示模式 · 所有写入仅模拟','Demo · Writes are simulated'));
  return {$,call,alive,report,run,write,update,writeIntent,busy:()=>busy};
}

export function renderSettings(ctx) {
  const {definition,config,t}=ctx;
  const opts=definition.features?.settings?.options||[];
  const labels={
    game_mode:t('游戏模式','Game mode'), disable_win:t('锁定 Win 键','Lock Windows key'),
    disable_alt_tab:t('锁定 Alt + Tab','Lock Alt + Tab'),disable_alt_f4:t('锁定 Alt + F4','Lock Alt + F4'),
    fn_switch:t('交换 Fn 功能层','Swap Fn layer'),sleep:t('背光休眠','Backlight sleep')
  };
  const row=k=>`<label class="ds-split ds-line"><span>${labels[k]}</span>${k==='sleep'?
    `<select id="ds-sleep">${[t('从不','Never'),1,5,30].map((n,i)=>`<option value="${i}">${n}${i?t(' 分钟',' min'):''}</option>`).join('')}</select>`:
    `<input type="checkbox" id="ds-${k}">`}</label>`;
  const keys=opts.filter(k=>Object.hasOwn(labels,k)), game=keys.filter(k=>k==='game_mode'||k.startsWith('disable_'));
  const { $,call,write,report }=panel(ctx,`<div class="ds-grid">
    <section class="ds-panel"><h2>${t('游戏防误触','Game controls')}</h2><p>${t('组合键锁定仅在游戏模式开启时生效。','Shortcut locks only apply in game mode.')}</p>${game.map(row).join('')}</section>
    <section class="ds-panel"><h2>${t('日常使用','Everyday use')}</h2><p>${t('交换功能层后，顶排按键无需按住 Fn 即可触发功能。','Swap layers to use the top-row functions without holding Fn.')}</p>${keys.filter(k=>!game.includes(k)).map(row).join('')}</section>
    </div><section class="ds-panel"><div class="ds-split"><p>${t('初始值来自本机记录，不是键盘回读。写入将覆盖整组设置。','Values are local records, not a device readback. Applying replaces the full settings group.')}</p>
      <div class="ds-row"><button id="ds-save-settings" class="btn primary" data-ds="settings">${t('应用设置','Apply settings')}</button>
      <button id="ds-reset" class="btn">${t('撤销编辑','Revert edits')}</button></div></div></section>`);
  let prior={...config?.settings};
  const lock=()=>game.filter(k=>k.startsWith('disable_')).forEach(k=>$(k).disabled=!$('game_mode')?.checked);
  const reset=()=>{
    for(const k of keys) if(k==='sleep')$(k).value=String(prior[k]??0);else $(k).checked=!!prior[k];
    lock();
  };
  reset();
  if($('game_mode'))$('game_mode').onchange=lock;
  $('reset').onclick=()=>{reset();report(t('已撤销本页编辑。','Edits reverted.'))};
  if(!keys.length){$('save-settings').hidden=true;report(t('当前设备无可用设置。','No settings available.'));return}
  $('save-settings').onclick=()=>write('settings',t('覆盖键盘设置？','Replace keyboard settings?'),async()=>{
    const settings={...prior};
    for(const k of keys) settings[k]=k==='sleep'?Number($(k).value):$(k).checked;
    await call('settings',{settings});
    prior=settings;if(config)config.settings={...settings};
  });
}


// Matrix pixels are packed RGB in logical row order; the Rust transport handles the physical panel.
function rgb64(bytes){
  let s='';
  for(let p=0;p<bytes.length;p+=8192)s+=String.fromCharCode(...bytes.subarray(p,p+8192));
  return btoa(s);
}
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));

// Original 5-row pixel choreography. No source images are loaded by the app.
export function panelAnimation(name,width=63,height=5,count=64){
  const bytes=new Uint8Array(width*height*3*count);
  // A pair of reflected waves and an orbiting train of diamonds.
  for(let f=0;f<count;f++)for(let x=0;x<width;x++){
    const phase=2*Math.PI*(x/width-f/count);
    for(let y=0;y<height;y++){
      const offset=y-(height-1)/2,band=Math.abs(offset);
      const distance=name==='twins'
        ?Math.abs(band-(height-1)*.47*Math.sin(phase*2))
        :Math.abs(band-Math.abs((phase*4/Math.PI+12)%2-1)*(height-1)*.5);
      const intensity=Math.exp(-4*distance*distance);
      const hue=(1+Math.cos(phase+y*.4))/2;
      bytes.set([109+145*hue,213-98*hue,252-52*hue].map(c=>Math.round(c*intensity)),
        3*((f*height+y)*width+x));
    }
  }
  return bytes;
}

// The panel has one global frame interval. Repeat frames to reproduce a variable
// GIF cadence, rounding cumulative times rather than each frame in isolation.
function matrixPlan(delays,frameCount,ticks,capacity){
  const direct=Array.from({length:frameCount},(_,i)=>i);
  if(!delays||delays.length!==frameCount)return {ticks,indices:direct};
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const total=delays.reduce((a,b)=>a+b,0);
  const unit=delays.reduce(gcd);
  if(unit%10===0&&unit<=1020&&total/unit<=capacity)
    return {ticks:unit/10,indices:delays.flatMap((ms,i)=>Array(ms/unit).fill(i))};
  const step=Math.min(102,Math.max(1,Math.ceil(total/(10*capacity))));
  const samples=Math.min(capacity,Math.max(frameCount,Math.round(total/(10*step))));
  let cumulative=0;
  const indices=[];
  for(let i=0;i<frameCount;i++){
    cumulative+=delays[i];
    const end=Math.min(samples-frameCount+i+1,Math.max(indices.length+1,Math.round(cumulative*samples/total)));
    while(indices.length<end)indices.push(i);
  }
  return {ticks:step,indices};
}

// Session records belong to the selected model and process, not a live framebuffer.
// This reads only the app's upload history. The shell owns hardware status polling.
function watchDisplays(ctx, $, call, alive, update, w, h, selectRecord) {
  const {t,demo}=ctx, names={matrix:t('点阵','Matrix'),boot:t('开机动画','Startup'),lcd:'LCD'};
  const tracks=['matrix','boot','lcd'];
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen={},loops={},records={};
  for(const k of tracks)$('recall-'+k).onclick=()=>{if(records[k])selectRecord(k,records[k])};
  let disposed=false,pending=false,refreshAgain=false,lastSignature='',hadError=false;
  const current=()=>!disposed&&alive();
  const link=()=>{
    const s=ctx.status||{};
    const via=s.connection==='wired'?'USB':s.connection==='dongle'?'2.4 GHz':'';
    $('link').textContent=demo?t('演示模式','Demo'):
      s.busy?t('设备忙','Device busy'):s.linked&&via?via+' · '+t('已连接','Connected'):
      s.error?t('连接未确认','Connection unknown'):s.connection==='dongle'?t('接收器已连接，键盘未就绪','Receiver detected, keyboard unavailable'):t('未连接','Disconnected');
    $('connection-note').textContent=demo?'':s.connection==='wired'&&s.linked?'':t('可导入和预览，上传至键盘需连接 USB。','Import and preview are available. Connect via USB to upload.');
    update();
  };
  const clearMedia=k=>{
    clearTimeout(loops[k]);delete seen[k];delete records[k];
    const el=$('last-'+k);
    el.hidden=true;$('history-'+k).hidden=true;
    if(k==='lcd')el.removeAttribute('src');
  };
  const paint=(k,r)=>{
    clearMedia(k);
    if(!r)return;
    const el=$('last-'+k),when=Number(r.at_ms);
    const time=Number.isFinite(when)?new Date(when).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):'';
    const stamp=[names[k],time,r.frames+t(' 帧',' frames')];
    if(k!=='lcd'&&Number.isFinite(r.brightness))stamp.push(r.brightness+'%');
    $('last-info-'+k).textContent=stamp.filter(Boolean).join(' · ');
    if(k==='lcd'){
      if(!r.preview?.startsWith('data:image/gif;base64,'))return;
      el.alt=t('上次上传的 LCD 预览，并非设备画面','Previous LCD upload, not a live screen');
      el.src=r.preview;el.hidden=false;$('history-'+k).hidden=false;records[k]=r;
      return;
    }
    if(!r.pixels)return;
    const bytes=from64(r.pixels),stride=3*w*h;
    if(!stride||bytes.length!==stride*r.frames||!r.frames)return;
    const g=el.getContext('2d'),interval=Math.max(10,Number(r.interval_ms)||100);
    let frame=0;
    const draw=()=>{
      if(!current()||el.hidden)return;
      if(!document.hidden){
        g.fillStyle='#070b10';g.fillRect(0,0,el.width,el.height);
        for(let i=0;i<w*h;i++){
          const j=frame*stride+3*i;
          g.fillStyle='rgb('+bytes[j]+','+bytes[j+1]+','+bytes[j+2]+')';
          g.fillRect(i%w*8+1,Math.floor(i/w)*8+1,6,6);
        }
        frame=(frame+1)%r.frames;
      }
      if(!still&&r.frames>1)loops[k]=setTimeout(draw,document.hidden?1000:interval);
    };
    seen[k]=r.at_ms;el.hidden=false;$('history-'+k).hidden=false;records[k]=r;draw();
  };
  const status=job=>{
    const label=names[job?.target]||'';
    const out=$('job');
    out.dataset.error=String(job?.state==='error');
    out.textContent=job?.state==='running'?label+' · '+(demo?t('模拟中','Simulating'):t('正在上传','Uploading'))+' '+Math.round((job.progress||0)*100)+'%':
      job?.state==='error'?label+' · '+(job.error||t('上传未完成','Upload incomplete')):
      job?.state==='done'?label+' · '+(demo?t('模拟完成','Simulation complete'):t('上次上传完成','Upload completed')):
      '';
  };
  const sync=async(force=false)=>{
    if(!current()||document.hidden&&!force)return;
    if(pending){refreshAgain=refreshAgain||force;return}
    pending=true;
    try{
      const meta=await call('display/preview?meta=1');
      if(!current())return;
      if(meta.readback!==false||meta.scope!=='session'||typeof meta.demo!=='boolean'||meta.demo!==demo)throw Error('unknown session');
      status(meta.job);
      const signature=r=>JSON.stringify(tracks.map(k=>r[k]?.at_ms??null));
      if(force||hadError||signature(meta)!==lastSignature){
        const data=tracks.some(k=>meta[k])?await call('display/preview'):meta;
        if(!current())return;
        if(data.readback!==false||data.scope!=='session'||data.demo!==demo)throw Error('session changed');
        status(data.job);
        for(const k of tracks){
          if(force||hadError||!data[k]||seen[k]!==data[k].at_ms){
            paint(k,data[k]);
            if(data[k])seen[k]=data[k].at_ms;
          }
        }
        lastSignature=signature(data);
        hadError=false;
        return data;
      }
      hadError=false;
    }catch{
      if(!current())return;
      hadError=true;tracks.forEach(clearMedia);
      $('job').textContent=t('当前无法获取上传记录','Upload history unavailable');
    }finally{
      pending=false;
      if(refreshAgain&&current()){refreshAgain=false;void sync(true)}
    }
  };
  const resume=()=>{if(!document.hidden)void sync()};
  ctx.root.addEventListener('studio:status',link);
  document.addEventListener('visibilitychange',resume);
  link();const initial=sync(true);
  const poll=setInterval(()=>{if(current())void sync();else clearInterval(poll)},6500);
  ctx.onDispose?.(()=>{
    disposed=true;clearInterval(poll);
    ctx.root.removeEventListener('studio:status',link);
    document.removeEventListener('visibilitychange',resume);
    tracks.forEach(clearMedia);
  });
  return {sync,status,initial};
}
// Editor drafts are session-local. Only explicit imports enter the app-local media library;
// hardware transfer tokens are never saved.
const screenDrafts=new Map();
async function sampleScreens(ctx){
  if(ctx.definition.id!=='leobog-amg65')return null;
  const res=await fetch('/matrix-sample.json',{mode:'same-origin',redirect:'error',signal:ctx.signal,cache:'no-cache'});
  if(!res.ok)return null;
  const item=await res.json();
  return item?.source==='bundled_sample'&&item.width===63&&item.height===5?item:null;
}
async function atlasPreview(meta){
  if(meta?.frames!==37||meta.interval_ms!==40||!Number.isInteger(meta.columns)||meta.columns<1||meta.columns>16)return null;
  const image=new Image();
  image.src='/lcd-sample.png';
  await image.decode();
  if(image.naturalWidth!==240*meta.columns||image.naturalHeight!==135*Math.ceil(meta.frames/meta.columns))return null;
  return image;
}

export function renderDisplay(ctx) {
  const {definition,t}=ctx, {matrix:m,lcd:l,clock}=definition.features||{};
  const W=m?.width||63,H=m?.height||5,N=W*H*3;
  const fit=k=>`<label>${t('适配','Fit')}<select id="ds-${k}-fit"><option value="cover">${t('裁切铺满','Crop')}</option><option value="contain">${t('完整保留','Contain')}</option>${k==='matrix'?`<option value="grid">${t('逐格取色 · 左起','Sample LEDs · left')}</option>`:''}</select></label>`;
  const source=(k,multi)=>`<input aria-label="${t('导入图片或 GIF','Import picture or GIF')}" type="file" accept=".png,.jpg,.jpeg,.gif,.webp" id="ds-${k}-input" ${multi?'multiple':''}>`;
  const lcdEditor=()=>`<section id="ds-lcd-editor" tabindex="-1" class="ds-lcd" hidden aria-labelledby="ds-lcd-editor-heading">
      <h4 id="ds-lcd-editor-heading">${t('播放列表设置','Playlist settings')}</h4>
      <div class="ds-row">${fit('lcd')}<label><input type="checkbox" id="ds-append">${t('追加到列表','Append to list')}</label></div>
      <ol id="ds-playlist"></ol>
      <div class="ds-row">
        <button id="ds-clear-lcd" class="btn">${t('清空列表','Clear list')}</button>
        <button class="btn" id="ds-load-screen">${t('预览原厂屏幕','Preview original LCD')}</button>
        <button class="btn" id="ds-restore-screen" data-ds="lcd" hidden>${t('恢复原厂屏幕','Restore original LCD')}</button>
      </div>
    </section>`;
  const actions=(k,spec)=>{
    if(!spec)return '';
    const matrix=k==='matrix', name=matrix?t('点阵长屏','LED matrix'):t('LCD 小屏','LCD screen');
    const saved=`<div class="ds-saved">
        <span class="ds-saved-title" id="ds-saved-label-${k}">${t('导入记录','Import history')}</span>
        <div id="ds-saved-${k}" class="ds-saved-list" role="group" aria-labelledby="ds-saved-label-${k}"><small>${t('导入图片后可在这里直接点选','Imported pictures appear here')}</small></div>
        <button class="btn ds-remove" type="button" id="ds-remove-${k}" hidden>${t('移除','Remove')}</button>
      </div>`;
    return `<section class="ds-panel${matrix?'':' ds-lcd-card'}" ${matrix?'':'id="ds-lcd-card" tabindex="-1"'} aria-label="${name}">
      <div class="ds-split"><h3>${name}</h3><small>${spec.width} × ${spec.height}</small></div>
      ${matrix?saved:`<div class="ds-lcd-inline">
        <figure class="ds-lcd-preview" aria-label="${t('LCD 小屏预览','LCD preview')}">
          <div class="ds-screen" id="ds-screen"><span class="muted">${t('图片预览','Image preview')}</span></div>
          <figcaption id="ds-lcd-info"></figcaption>
        </figure>
        ${saved}
      </div>`}
      <div class="ds-row">
        <button class="btn primary" type="button" id="ds-import-${k}" aria-controls="ds-${k}-input">${t('导入图片或 GIF','Import image or GIF')}</button>
        <button class="btn" type="button" id="ds-manage-${k}" aria-controls="${matrix?'ds-more':'ds-lcd-editor'}" ${matrix?'':'aria-expanded="false"'}>${matrix?t('编辑点阵','Edit matrix'):t('编辑播放列表','Edit playlist')}</button>
        <button class="btn" type="button" id="ds-upload-${k}" data-ds="${k}" data-write-intent ${matrix?'':'data-ready="no"'} aria-describedby="ds-${k}-write-note" aria-label="${name} · ${t('写入键盘','Write to keyboard')}">${t('写入键盘','Write to keyboard')}</button>
      </div>
      <small id="ds-${k}-write-note" class="ds-output-note"></small>
      <small id="ds-${k}-saved-status" class="ds-saved-status" role="status"></small>
      ${matrix?'':`<div hidden>${source('lcd',true)}</div>${lcdEditor()}`}
      </section>`;
  };
  const { $,call,alive,report,run,write,update,writeIntent,busy }=panel(ctx,`
    <section id="ds-report" aria-label="${t('连接和上传记录','Connection and upload history')}">
      <div class="ds-split"><div class="ds-row"><strong id="ds-link"></strong><span id="ds-job"></span></div>
      <small id="ds-connection-note"></small></div>
      <div class="ds-history">
        ${['matrix','boot','lcd'].map(k=>`<figure id="ds-history-${k}" hidden>
          <figcaption id="ds-last-info-${k}"></figcaption>
          <button class="ds-receipt" id="ds-recall-${k}" type="button" aria-describedby="ds-last-info-${k}">
          ${k==='lcd'?`<img id="ds-last-lcd" alt="" hidden>`:`<canvas id="ds-last-${k}" width="${W*8}" height="${H*8}" aria-label="${k==='boot'?t('上次开机动画预览','Last startup upload'):t('上次点阵上传预览','Last matrix upload')}" hidden></canvas>`}
          <span>${t('载入预览','Load preview')}</span></button>
        </figure>`).join('')}
      </div>
    </section>
    <dialog id="ds-remove-dialog" aria-labelledby="ds-remove-title">
      <h2 id="ds-remove-title">${t('从导入记录移除？','Remove from My media?')}</h2>
      <p id="ds-remove-text"></p>
      <form method="dialog" class="ds-split"><button class="btn" autofocus value="no">${t('取消','Cancel')}</button><button class="btn primary" value="yes">${t('移除','Remove')}</button></form>
    </dialog>
    <div class="ds-actions">${actions('matrix',m)}${actions('lcd',l)}</div>
    ${m?`<section class="ds-panel ds-stage">
      <header class="ds-split ds-stage-head">
        <h2>${t('本地预览 · 点阵','Local preview · Matrix')} · ${W} × ${H}</h2>
        <small id="ds-count"></small>
      </header>
      <div class="ds-display">
        <canvas id="ds-matrix" width="${W*16}" height="${H*16}" tabindex="0" aria-label="${t('点阵画布，方向键移动，空格绘制，删除键擦除','Pixel grid. Arrows move, Space draws, Delete erases.')}"></canvas>
      </div>
      <div class="ds-transport">
        <button class="btn" id="ds-pause"></button>
        <input type="range" id="ds-scrub" min="1" max="1" value="1" aria-label="${t('定位到帧','Seek frame')}">
        <label>${t('起始帧','In')}<input type="number" id="ds-in" min="1" value="1"></label>
        <label>${t('结束帧','Out')}<input type="number" id="ds-out" min="1" value="1"></label>
        <button class="btn" id="ds-trim">${t('保留选段','Trim')}</button>
        <button class="btn" id="ds-undo">${t('撤销','Undo')}</button>
      </div>
      <div class="ds-editor">
        <div class="ds-tools">
          <div id="ds-drop">
            <div class="ds-split"><h3>${t('导入图片或 GIF','Import image or GIF')}</h3>${fit('matrix')}</div>
            <div class="ds-row">${source('matrix',false)}<small>${t('或拖放到这里','or drop a file here')}</small></div>
            <small>${t('65 × 5 灯格图可选「逐格取色」，保留左侧 63 列。超过 260 帧自动抽帧。','For 65 × 5 artwork, Sample LEDs keeps the left 63 columns. Longer clips are sampled to 260 frames.')}</small>
          </div>
          <div class="ds-row"><label class="ds-tool-name" for="ds-style">${t('预设动画','Preset')}</label>
            <select id="ds-style" aria-label="${t('动画风格','Style')}"><option value="sample" selected>${t('双星轨迹','Twin orbits')}</option><option value="session" hidden disabled>${t('上次上传','Last upload')}</option><option value="prism">${t('棱镜','Prism')}</option><option value="twins">${t('双波','Twin waves')}</option><option value="flight">${t('纸飞机','Paper flight')}</option><option value="aurora">${t('极光','Aurora')}</option><option value="sweep">${t('流星','Comet')}</option><option value="pulse">${t('脉冲','Pulse')}</option></select>
            <button class="btn" id="ds-generate">${t('载入预设','Load preset')}</button>
          </div>
          <div class="ds-row"><label class="ds-tool-name" for="ds-text">${t('滚动文字','Banner')}</label>
            <input type="text" id="ds-text" spellcheck="false" autocomplete="off" maxlength="48" placeholder="A-Z / 0-9" value="AMG65">
            <button class="btn" id="ds-scroll">${t('生成文字','Create banner')}</button>
          </div>
          <div class="ds-row"><label class="ds-tool-name" for="ds-color">${t('画笔颜色','Brush')}</label>
            <input id="ds-color" type="color" value="#00c8f4">
            <button class="btn" id="ds-clear">${t('清空画布','Clear canvas')}</button>
            <small>${t('拖动绘制，右键擦除。只编辑当前帧。','Drag to draw. Right-click erases on this frame.')}</small>
          </div>
          <details id="ds-more">
            <summary>${t('素材管理 · 预设与原厂动画','Media library · Presets & originals')}</summary>
            <div class="ds-row">
              <button class="btn" id="ds-prism">${t('棱镜','Prism')}</button>
              <button class="btn" id="ds-twins">${t('双波','Twin waves')}</button>
              <button id="ds-library" class="btn">${t('原厂动画库','Factory library')}</button>
              <select aria-label="${t('原厂动画','Factory animation')}" id="ds-pick" hidden></select>
              <button id="ds-load-boot" class="btn">${t('预览原厂开机动画','Preview factory startup')}</button>
              <button id="ds-restore-boot" class="btn" data-ds="matrix" hidden>${t('恢复原厂开机动画','Restore original startup')}</button>
            </div>
          </details>
        </div>
        <aside class="ds-rail" aria-label="${t('点阵输出','Matrix output')}">
          <h3>${t('播放设置','Playback')}</h3>
          <div class="ds-range"><label for="ds-bright">${t('亮度','Brightness')}</label><output for="ds-bright" id="ds-bval">25%</output>
            <input id="ds-bright" type="range" min="1" max="100" value="25"></div>
          <div class="ds-range"><label for="ds-speed">${t('帧间隔','Frame interval')}</label><output for="ds-speed" id="ds-sval">100 ms</output>
            <input id="ds-speed" type="range" min="1" max="102" value="10"></div>
          <label id="ds-time-wrap" hidden><input type="checkbox" id="ds-native">${t('跟随 GIF 节奏','Follow GIF timing')}</label>
          <small id="ds-timing"></small>
          <label><input type="checkbox" id="ds-boot">${t('替换开机动画（上限 200 帧）','Replace startup (max 200 frames)')}</label>
          <button id="ds-write-matrix" class="btn primary" data-ds="matrix" data-write-intent aria-describedby="ds-matrix-write-note" data-ready="no">${t('写入点阵','Write matrix')}</button>
        </aside>
      </div>
    </section>`:''}
    ${clock?`<section class="ds-panel"><div class="ds-split"><h2>${t('键盘时钟','Keyboard clock')}</h2><button id="ds-clock" class="btn" data-ds="clock">${t('同步电脑时间','Sync computer time')}</button></div></section>`:''}`);
  const revealMatrix=()=>{
    const target=$('more');target.open=true;
    target.scrollIntoView({block:'center'});
    target.querySelector('summary').focus({preventScroll:true});
  };
  for(const k of ['matrix','lcd']){
    if(!$(k+'-input'))continue;
    $('import-'+k).onclick=()=>$(k+'-input').click();
    if(k==='matrix'){
      $('manage-matrix').onclick=revealMatrix;
      $('upload-matrix').onclick=()=>$('write-matrix').click();
    }else{
      $('manage-lcd').onclick=()=>{
        const editor=$('lcd-editor');
        editor.hidden=!editor.hidden;
        $('manage-lcd').setAttribute('aria-expanded',String(!editor.hidden));
        if(!editor.hidden)editor.scrollIntoView({block:'nearest'});
      };
    }
  }
  const missingFactory=()=>report(t('本机没有这份原厂素材。可直接导入图片或 GIF。','This factory item is not installed. Import an image or GIF instead.'));
  const recall={};
  const historyView=watchDisplays(ctx,$,call,alive,update,W,H,(kind,record)=>run(async()=>{
    if(!await recall[kind]?.(record)||!alive())return;
    const label=kind==='lcd'?'lcd-card':'matrix';
    $(label).scrollIntoView({block:'center'});
    $(label).focus({preventScroll:true});
    report(t('已载入上次写入的动画预览。','Loaded the last uploaded animation into preview.'));
  }));
  const cacheKey=[ctx.demo?'demo':'live',definition.id,W,H,l?.width,l?.height].join(':');
  const drafts=screenDrafts.get(cacheKey)||{};
  screenDrafts.set(cacheKey,drafts);
  const library=createUserMediaLibrary(ctx);
  const savedItems={matrix:[],lcd:[]}, loadSaved={};
  const picked=drafts.picked??={};
  let listEpoch=0;
  function saySaved(k,message,error=false){
    if(!alive())return;
    const status=$(k+'-saved-status');
    status.textContent=message;
    status.dataset.error=String(error);
  }
  function renderSaved(k){
    const list=$('saved-'+k);
    if(!list||!alive())return;
    const items=savedItems[k];
    const ids=items.map(item=>item.id);
    const focus=list.contains(document.activeElement)?document.activeElement.dataset.mediaId:null;
    if(ids.join(',')!==list.dataset.order){
      const rows=items.map(item=>{
        const button=document.createElement('button');
        button.type='button';button.className='btn ds-pick';button.dataset.mediaId=item.id;
        button.textContent=item.name+(item.count>1?' · '+item.count+' '+t('个文件','files'):'');
        return button;
      });
      if(!rows.length){
        const empty=document.createElement('small');
        empty.textContent=t('导入图片后可在这里直接点选','Imported pictures appear here');
        rows.push(empty);
      }
      list.replaceChildren(...rows);list.dataset.order=ids.join(',');
    }
    const active=ids.includes(picked[k])?picked[k]:'';
    for(const button of list.querySelectorAll('button[data-media-id]')){
      button.setAttribute('aria-pressed',String(button.dataset.mediaId===active));
      if(focus===button.dataset.mediaId&&document.activeElement!==button)button.focus({preventScroll:true});
    }
    $('remove-'+k).hidden=!active;
  }
  function clearPicked(k){
    if(picked[k]){
      picked[k]='';renderSaved(k);saySaved(k,'');
    }
  }
  async function refreshLibrary(){
    const request=++listEpoch;
    try{
      const items=await library.list();
      if(!alive()||request!==listEpoch)return;
      for(const k of ['matrix','lcd']){
        savedItems[k]=items.filter(item=>item.kind===k);
        renderSaved(k);
      }
    }catch(e){
      if(request===listEpoch)for(const k of ['matrix','lcd'])if($('saved-'+k))saySaved(k,e.message,true);
    }
  }
  async function saveImported(k,entries){
    try{
      const item=await library.save(k,'',entries);
      if(!alive())return;
      savedItems[k]=[item,...savedItems[k].filter(x=>x.id!==item.id)];
      picked[k]=item.id;
      renderSaved(k);
      saySaved(k,t('已保存到导入记录 · ','Saved to My media · ')+item.name);
      void refreshLibrary();
      return true;
    }catch(e){
      if(!alive())return;
      picked[k]='';renderSaved(k);
      saySaved(k,t('仅预览，未保存到导入记录。','Preview only. Not saved to My media.')+' '+e.message,true);
      return false;
    }
  }
  for(const k of ['matrix','lcd']){
    const list=$('saved-'+k);
    if(!list)continue;
    list.onclick=e=>{
      const button=e.target.closest('button[data-media-id]');
      if(!button||!list.contains(button))return;
      const id=button.dataset.mediaId;
      run(async()=>{
        try{
          const item=await library.load(id);
          if(!alive())return;
          if(item.kind!==k)throw Error(t('这项素材不适用于此屏幕。','This item belongs to the other display.'));
          if(!await loadSaved[k](item.files)||!alive())return;
          picked[k]=id;
          saySaved(k,t('已选用 · ','Selected · ')+item.name);
          report('');
        }finally{renderSaved(k)}
      });
    };
    $('remove-'+k).onclick=()=>run(async()=>{
      const id=picked[k], item=savedItems[k].find(item=>item.id===id);
      if(!item)return;
      const dlg=$('remove-dialog');
      $('remove-text').textContent=item.name+' · '+t('只移除已保存的副本，不会更改键盘。','Removes the saved copy only. The keyboard is unchanged.');
      dlg.returnValue='no';
      const ok=await new Promise(resolve=>{
        dlg.onclose=()=>resolve(dlg.returnValue==='yes');
        dlg.showModal();
      });
      if(!ok||!alive())return;
      await library.remove(id);
      if(!alive())return;
      picked[k]='';savedItems[k]=savedItems[k].filter(x=>x.id!==id);renderSaved(k);
      saySaved(k,t('已从导入记录移除。','Removed from My media.'));
      void refreshLibrary();
    });
  }
  void refreshLibrary();
  const sample=sampleScreens(ctx).catch(()=>null);
  // Initial GETs may finish after an edit or navigation. Only consume this snapshot
  // at first mount; later status polls must never replace an active editor.
  const initial=Promise.race([historyView.initial,new Promise(resolve=>setTimeout(()=>resolve(null),1800))]);
  const transfer=async body=>{
    if(!alive())return;
    try{
      await call('display',body);
      $('progress').hidden=false;$('progress').value=0;
      while(alive()){
        await new Promise(resolve=>setTimeout(resolve,350));
        if(!alive())return;
        const job=await call('display/job');
        if(!alive())return;
        historyView.status(job);
        if(job.state==='done')return;
        if(job.state!=='running')throw Error(job.error||t('无法确认写入结果，请检查设备。','Write status unknown. Check the keyboard.'));
        $('progress').value=job.progress;
        report(t('正在处理，请保持连接 · ','Working, stay connected · ')+Math.round(job.progress*100)+'%');
      }
    }finally{
      if(alive())void historyView.sync(true);
    }
  };
  const importMedia=async(k,file,append,fit=$(k+'-fit').value)=>{
    if(!file?.size||file.size>40*1024*1024)throw Error(t('空文件或文件超过 40 MiB。','Each file must be nonempty and at most 40 MiB.'));
    const q=new URLSearchParams({target:k,fit});
    if(append)q.set('append',append);
    report(t('本机转换中 · ','Converting locally · ')+file.name);
    return call('media?'+q.toString(),file);
  };
  if(clock)$('clock').onclick=()=>write('clock',t('同步键盘时钟？','Sync keyboard clock?'),()=>call('clock',{slot:1}));
  if(m){
    const c=$('matrix'),g=c.getContext('2d');
    let pixels=new Uint8Array(N),frame=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let x=0,y=0,drag=false,erase=false,history=[],timer,original=false;
    let delays=null, sourceFile=null, baseSpeed=10, baseFit='cover';
    const undoPoint=()=>{
      history.push({pixels:pixels.slice(),frame,original,delays,baseSpeed,baseFit,sourceFile,native:$('native').checked});
      if(history.length>10)history.shift();
    };
    const plan=()=>{
      const limit=$('boot').checked?200:m.max_frames;
      return matrixPlan($('native').checked?delays:null,pixels.length/N,+$('speed').value,limit);
    };
    const timing=()=>{
      const p=plan(), frames=pixels.length/N, limit=$('boot').checked?200:m.max_frames;
      $('time-wrap').hidden=!delays||frames===1;
      $('sval').textContent=(p.ticks*10)+' ms';
      const sourceMs=$('native').checked&&delays?delays.reduce((a,b)=>a+b,0):frames*p.ticks*10;
      const duration=(p.indices.length*p.ticks/100).toFixed(2);
      $('timing').textContent=frames>limit?t('选段过长，请先裁剪。','Trim to fit the selected slot.'):
        (sourceFile?sourceFile.name+' · ':'')+t('预览 ','Preview ')+(sourceMs/1000).toFixed(2)+' s  ·  '+
        t('键盘估算 ','Device estimate ')+duration+' s / '+p.indices.length+t(' 帧（固定间隔）',' frames (fixed interval)');
    };
    const resetTimeline=()=>{
      const n=pixels.length/N;
      for(const id of ['scrub','in','out'])$(id).max=String(n);
      $('in').value='1';$('out').value=String(n);$('scrub').value=String(frame+1);
      $('speed').value=String(baseSpeed);
      $('matrix-fit').value=baseFit;
      timing();
    };
    const draw=()=>{
      g.fillStyle='#070b10';g.fillRect(0,0,c.width,c.height);
      for(let i=0;i<W*H;i++){
        const j=frame*N+i*3;
        const col=pixels.subarray(j,j+3);
        g.fillStyle=col.some(v=>v)?'rgb('+col.join(',')+')':'#1e2934';
        g.beginPath();g.arc(i%W*16+8,Math.floor(i/W)*16+8,6,0,2*Math.PI);g.fill();
      }
      if(c.matches(':focus-visible')){g.strokeStyle='white';g.strokeRect(x*16+1,y*16+1,14,14)}
      $('scrub').value=String(frame+1);
      $('count').textContent=(frame+1)+' / '+pixels.length/N+' · '+t('全亮预览','Full-bright preview');
      $('pause').textContent=paused?t('播放','Play'):t('暂停','Pause');
      $('pause').hidden=pixels.length===N;
      $('undo').hidden=!history.length;
      $('restore-boot').hidden=!original;
    };
    const tick=()=>{
      clearTimeout(timer);if(!alive())return;
      draw();
      if(!paused&&pixels.length>N)timer=setTimeout(()=>{frame=(frame+1)%(pixels.length/N);tick()},$('native').checked&&delays?delays[frame]:Number($('speed').value)*10);
    };
    ctx.onDispose?.(()=>clearTimeout(timer));
    const replace=(data,save=true,isOriginal=false,ms=null,file=null)=>{
      if(!data.length||data.length%N!==0||data.length/N>m.max_frames)throw Error(t('点阵帧数据无效。','Invalid matrix frames.'));
      if(save){undoPoint();touch();clearPicked('matrix');}pixels=data;original=isOriginal;frame=0;sourceFile=file;
      baseFit=$('matrix-fit').value;
      delays=Array.isArray(ms)&&ms.length===data.length/N?ms.map(d=>Math.max(10,Math.round(Number(d)||100))):null;
      $('native').checked=!!delays&&delays.length>1;
      baseSpeed=delays?Math.max(1,Math.min(102,Math.round(delays[0]/10))):+$('speed').value;
      resetTimeline();tick();
    };
    const generate=()=>{
      touch();
      const name=$('style').value;
      if(name==='prism'||name==='twins'){
        $('speed').value='10';
        replace(panelAnimation(name,W,H,Math.min(64,m.max_frames)),history.length>0||pixels.some(Boolean));
        return;
      }
      if($('style').value==='flight'){
        // Five rows: folded lower wing, bright spine, faint pink wake. Wrap at the panel edge.
        const sprite=['ii.......','.biii....','..bwwwwwi','.biip....','ii.......'];
        const ink={i:[130,225,255],w:[222,250,255],b:[62,139,208],p:[251,164,208]};
        const count=Math.min(m.max_frames,W), flight=new Uint8Array(count*N);
        for(let f=0;f<count;f++){
          const x0=Math.floor(f*W/count)+Math.floor(W*.29);
          const put=(x,y,color)=>{
            if(y<0||y>=H)return;
            flight.set(color,f*N+3*(y*W+((x%W)+W)%W));
          };
          for(let i=0;i<W;i+=11)put(i,(i*7+1)%H,[12,26,39]);
          for(let d=1;d<=17;d++){
            const y=Math.floor(H/2)+Math.round(.82*Math.sin((x0-d)*4*Math.PI/W));
            const alpha=Math.pow((18-d)/18,1.35)*(d%4===0?.34:.82);
            put(x0-d,y,[255,143,191].map(v=>Math.round(v*alpha)));
          }
          sprite.forEach((row,y)=>[...row].forEach((ch,x)=>{
            if(ink[ch])put(x0+x,y+Math.floor((H-5)/2),ink[ch]);
          }));
        }
        $('speed').value='20';$('sval').textContent='200 ms';
        replace(flight,true);
        return;
      }
      const n=Math.min(m.max_frames,60), data=new Uint8Array(n*N);
      for(let f=0;f<n;f++)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
        const a=2*Math.PI*(i/W-f/n),b=j/H*2*Math.PI;
        const intensity=$('style').value==='sweep'?Math.pow((1+Math.cos(a+.1*j))/2,15):
          $('style').value==='pulse'?.5+.49*Math.sin(f*2*Math.PI/n):.54+.45*Math.sin(a*2+Math.sin(b));
        const p=f*N+(j*W+i)*3;
        data.set([120+100*Math.sin(a),140+100*Math.cos(a+b*.3),255].map(v=>Math.round(v*intensity)),p);
      }
      replace(data,!!history.length||pixels.some(v=>v>0));
    };
    let revision=0;
    const setReady=(value=true)=>{$('write-matrix').dataset.ready=value?'yes':'no';update()};
    const touch=()=>{revision++;c.dataset.source='draft';setReady()};
    const install=(r,kind,undo=false)=>{
      if(!r||!Number.isInteger(r.frames)||r.frames<1||r.frames>m.max_frames||typeof r.pixels!=='string')return false;
      if(kind==='bundled_sample'&&(r.frames!==167||r.interval_ms!==100||W!==63||H!==5))return false;
      let bytes;
      try{bytes=from64(r.pixels)}catch{return false}
      if(bytes.length!==N*r.frames)return false;
      const ms=Math.max(10,Math.min(1020,Math.round(Number(r.interval_ms)||100)));
      // Session payloads already include device brightness; avoid applying it twice.
      if(kind==='session'){$('bright').value='100';$('bval').textContent='100%';}
      replace(bytes,undo,false,Array(r.frames).fill(ms));
      c.dataset.source=kind;
      $('style').value=kind==='bundled_sample'?'sample':'session';
      setReady();
      return true;
    };
    // Preserve edited state across page switches, independently for each device.
    ctx.onDispose?.(()=>{
      if(!revision||$('write-matrix').dataset.ready==='no')return;
      drafts.matrix={pixels,frame,paused,history,original,delays,sourceFile,baseSpeed,baseFit,
        native:$('native').checked,bright:$('bright').value,style:$('style').value,
        text:$('text').value,color:$('color').value,start:$('in').value,end:$('out').value};
    });
    const restore=drafts.matrix;
    if(restore){
      ({pixels,frame,paused,history,original,delays,sourceFile,baseSpeed,baseFit}=restore);
      $('native').checked=restore.native;$('bright').value=restore.bright;$('bval').textContent=restore.bright+'%';
      $('style').value=restore.style;$('text').value=restore.text;$('color').value=restore.color;
      resetTimeline();$('in').value=restore.start;$('out').value=restore.end;
      touch();tick();
    }else{
      setReady(false);resetTimeline();tick();
      void (async()=>{
        const record=(await initial)?.matrix;
        if(!alive()||revision)return;
        if(record?.at_ms&&install(record,'session'))return;
        const fallback=await sample;
        if(!alive()||revision)return;
        if(!install(fallback,'bundled_sample')){
          c.dataset.source='empty';
          $('count').textContent=t('暂无本地动画，请导入或绘制。','No local animation. Import a file or draw.');
          $('style').value='aurora';
        }
      })();
    }
    const choosePreset=async()=>{
      const selected=$('style').value;
      if(selected!=='sample'&&selected!=='session'){generate();return;}
      const request=++revision;
      const record=selected==='sample'?await sample:(await initial)?.matrix;
      if(!alive()||request!==revision)return;
      if(!install(record,selected==='sample'?'bundled_sample':'session',true))
        report(t('未找到对应的本地动画。','No matching local animation.'),true);
    };
    $('generate').onclick=choosePreset;
    for(const preset of ['prism','twins'])$(preset).onclick=()=>{$('style').value=preset;generate()};
    $('native').onchange=()=>{touch();timing();tick()};
    $('boot').onchange=()=>{
      const boot=$('boot').checked;
      $('upload-matrix').textContent=boot?t('上传开机动画','Upload startup'):t('上传至键盘','Upload to keyboard');
      $('upload-matrix').setAttribute('aria-label',boot?t('上传开机动画','Upload startup'):t('点阵长屏 · 上传至键盘','LED matrix · Upload to keyboard'));
      $('write-matrix').textContent=boot?t('写入开机动画','Write startup'):t('写入点阵','Write matrix');
      timing();
    };
    $('scrub').oninput=()=>{if(c.dataset.source)touch();paused=true;frame=Math.min(pixels.length/N-1,Math.max(0,+$('scrub').value-1));tick()};
    $('trim').onclick=()=>{
      const start=+$('in').value,end=+$('out').value;
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>pixels.length/N){
        report(t('请输入有效帧范围，起点不能大于终点。','Enter a valid frame range, with In no greater than Out.'),true);return;
      }
      const saved=$('native').checked;
      replace(pixels.slice((start-1)*N,end*N),true,false,saved?delays?.slice(start-1,end):null);
      report(t('已保留选段；撤销可恢复原动画。','Selection kept. Undo to restore the animation.'));
    };
    // Hand-set glyphs: each digit encodes one three-pixel row, top to bottom.
    const type3={
      A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',H:'55755',I:'72227',J:'11152',
      K:'55655',L:'44447',M:'57755',N:'57775',O:'25552',P:'65644',Q:'25573',R:'65655',S:'34216',T:'72222',
      U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247',
      0:'75557',1:'26227',2:'71247',3:'71617',4:'55711',5:'74717',6:'64757',7:'71122',8:'75757',9:'75713',
      ' ':'00000','!':'22202','?':'61202','-':'00700','.':'00002',':':'02020','+':'02720','/':'11244','_':'00007'
    };
    $('scroll').onclick=()=>{
      const text=$('text').value.trim().toUpperCase();
      if(!text){report(t('请输入滚动内容。','Enter a message to scroll.'),true);return}
      if([...text].some(ch=>!Object.hasOwn(type3,ch))){
        report(t('点阵只有 5 行，复杂汉字无法清晰显示。请改用拼音、英文、数字或 ! ? - . : + / _，也可导入自绘 GIF。','The five rows fit A–Z, digits, spaces and ! ? - . : + / _. Use romanized text or import your own GIF.'),true);
        return;
      }
      const count=W+4*text.length;
      const budget=Math.min(m.max_frames,$('boot').checked?200:m.max_frames);
      if(count>budget){report(t('动画过长，请将字符数缩减至 ','Shorten the message to this many characters: ')+Math.max(0,Math.floor((budget-W)/4)),true);return}
      const color=[1,3,5].map(i=>parseInt($('color').value.slice(i,i+2),16));
      const data=new Uint8Array(count*N);
      for(let f=0;f<count;f++){
        for(let i=0;i<text.length;i++){
          const glyph=type3[text[i]];
          for(let col=0;col<3;col++){
            const x=(i*4+col+Math.floor(W*.3)+count-f)%count;
            if(x>=W)continue;
            for(let y=0;y<Math.min(H,5);y++){
              if(Number(glyph[y])&(4>>col))data.set(color,f*N+3*((y+Math.max(0,Math.floor((H-5)/2)))*W+x));
            }
          }
        }
      }
      $('speed').value='10';$('sval').textContent='100 ms';
      replace(data,true);
      report(t('滚动文字已生成，采用当前画笔颜色。尚未写入。','Scrolling text generated with the brush color. Not written.'));
    };
    $('pause').onclick=()=>{touch();paused=!paused;tick()};
    $('undo').onclick=()=>{
      if(!history.length)return;
      touch();clearPicked('matrix');const prev=history.pop();
      ({pixels,frame,original,delays,baseSpeed,baseFit,sourceFile}=prev);
      $('native').checked=prev.native;resetTimeline();tick();
      report(t('已撤销上一次编辑。','Last edit undone.'));
    };
    $('clear').onclick=()=>replace(new Uint8Array(N));
    $('speed').oninput=()=>{if(c.dataset.source)touch();$('native').checked=false;baseSpeed=+$('speed').value;timing();tick()};
    $('bright').oninput=()=>{if(c.dataset.source)touch();$('bval').textContent=$('bright').value+'%'};
    const paint=()=>{
      if(busy())return;
      touch();clearPicked('matrix');paused=true;clearTimeout(timer);
      original=false;sourceFile=null;timing();
      const hex=$('color').value;
      pixels.set(erase?[0,0,0]:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),frame*N+(y*W+x)*3);
      draw();
    };
    const mark=e=>{
      const r=c.getBoundingClientRect();
      x=Math.min(W-1,Math.max(0,Math.floor((e.clientX-r.left)/r.width*W)));
      y=Math.min(H-1,Math.max(0,Math.floor((e.clientY-r.top)/r.height*H)));
      paint();
    };
    c.oncontextmenu=e=>e.preventDefault();
    c.onpointerdown=e=>{if(busy())return;undoPoint();drag=true;erase=e.button===2;c.setPointerCapture(e.pointerId);mark(e)};
    c.onpointermove=e=>{if(drag)mark(e)};
    c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>{drag=false};
    c.onfocus=c.onblur=draw;
    c.onkeydown=e=>{
      if(busy())return;
      if(e.key==='ArrowRight')x=(x+1)%W;else if(e.key==='ArrowLeft')x=(x+W-1)%W;
      else if(e.key==='ArrowUp')y=(y+H-1)%H;else if(e.key==='ArrowDown')y=(y+1)%H;
      else if(e.key===' '||e.key==='Delete'){undoPoint();erase=e.key==='Delete';paint()}else return;
      e.preventDefault();draw();
    };
    const convertMatrix=async(file,fit)=>{
      try{
        const r=await importMedia('matrix',file,false,fit);
        if(!alive())return false;
        $('matrix-fit').value=fit;
        replace(from64(r.pixels),true,false,r.delays,file);
        return true;
      }catch(e){if(alive())$('matrix-fit').value=baseFit;throw e}
    };
    loadSaved.matrix=([entry])=>convertMatrix(entry.file,entry.fit);
    recall.matrix=recall.boot=record=>install(record,'session',true);
    const loadMatrix=(file,save=false)=>run(async()=>{
      const fit=$('matrix-fit').value;
      if(!await convertMatrix(file,fit))return;
      if(save)await saveImported('matrix',[{file,fit}]);
      if(alive())report(t('已导入点阵 · ','Matrix imported · ')+file.name);
    });
    $('matrix-input').onchange=e=>{
      const file=e.target.files[0];e.target.value='';if(file)loadMatrix(file,true);
    };
    $('matrix-fit').onchange=()=>{if(sourceFile)loadMatrix(sourceFile);else baseFit=$('matrix-fit').value};
    $('drop').ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'};
    $('drop').ondrop=e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file&&!busy())loadMatrix(file,true)};
    $('write-matrix').onclick=()=>{
      if(!writeIntent('matrix'))return;
      const boot=$('boot').checked;
      if(boot&&pixels.length/N>200){report(t('开机动画上限为 200 帧，请换用短动画。','Startup animation is limited to 200 frames.'),true);return}
      write('matrix',boot?t('替换开机动画？','Replace startup animation?'):t('替换点阵动画？','Replace matrix animation?'),async()=>{
        const {ticks,indices}=plan();
        const packed=new Uint8Array(indices.length*N);
        indices.forEach((i,j)=>packed.set(pixels.subarray(i*N,(i+1)*N),j*N));
        const r=await call('frames',{pixels:rgb64(packed),delays:indices.map(()=>ticks*10)});
        // Rust's HFD encoder calculates the actual interval as 0x66 minus speed.
        await transfer({token:r.token,boot,speed:102-ticks,brightness:+$('bright').value});
      });
    };
    $('library').onclick=()=>run(async()=>{
      const list=(await call('library'))?.items||[];
      if(!list.length){$('pick').hidden=true;return missingFactory()}
      const pick=$('pick');
      pick.replaceChildren(new Option(t('选择原厂动画','Choose animation'),''));
      for(const a of list)pick.add(new Option(a.name+' · '+a.frames,String(a.layer)));
      pick.hidden=false;report(t('选择动画以预览。','Choose an animation for preview.'));
    });
    $('pick').onchange=()=>{if($('pick').value)run(async()=>{const r=await call('library/'+encodeURIComponent($('pick').value));if(!r)return missingFactory();if(alive())replace(from64(r.pixels),true,false,r.delays)})};
    $('load-boot').onclick=()=>run(async()=>{
      const r=await call('originals/boot');
      if(!alive())return;
      if(!r)return missingFactory();
      replace(from64(r.pixels),true,true,r.delays);
      report(t('原厂开机动画预览。使用“恢复”保留原始参数。','Factory startup preview. Restore to retain original settings.'));
    });
    $('restore-boot').onclick=()=>write('matrix',t('恢复原厂开机动画？','Restore factory startup?'),()=>transfer({restore:'boot'}));
  }

  if(l){
    // Keep original File references in the current draft as the conversion cache is short-lived.
    // A failed batch must not invalidate a previous list.
    let sources=[];
    const prepare=async entries=>{
      if(entries.length>l.max_frames)throw Error(t('文件数量超出屏幕容量。','Too many files.'));
      let result;
      for(const [i,{file,fit}] of entries.entries()){
        if(!alive())return;
        result=await importMedia('lcd',file,result?.token,fit);
        if(!result.token||result.parts!==i+1)throw Error(t('播放列表已过期，请重新导入。','Playlist expired. Import the files again.'));
      }
      return result;
    };
    const show=(r,names=[],original=false,source='draft',entries=[])=>{
      if(!alive())return;
      if(r&&!r.preview?.startsWith('data:image/gif;base64,'))throw Error(t('预览格式无效。','Invalid preview format.'));
      version++;cancelAnimation();
      screen.dataset.source=source;screen.dataset.frames=String(r?.frames||0);
      delete screen.dataset.intervalMs;
      if(source==='draft')drafts.lcd={r,names:[...names],entries,original,fit:$('lcd-fit').value,append:r&&$('append').checked};
      if(r){
        const img=new Image();img.alt=t('LCD 播放预览','LCD preview');img.src=r.preview;screen.replaceChildren(img);
      }else screen.textContent=t('图片预览','Image preview');
      sources=entries;
      $('playlist').replaceChildren(...names.map(name=>{const li=document.createElement('li');li.textContent=name;return li}));
      $('lcd-info').textContent=(r?.frames||0)+' / '+l.max_frames+' '+t('帧','frames');
      $('restore-screen').hidden=!original;
      $('upload-lcd').dataset.ready=sources.length?'yes':'no';update();
    };
    const screen=$('screen');
    let version=0,atlasTimer=0;
    const cancelAnimation=()=>{clearTimeout(atlasTimer);atlasTimer=0};
    ctx.onDispose?.(cancelAnimation);
    const loadInitial=async()=>{
      const request=++version;
      const current=()=>alive()&&request===version;
      const last=(await initial)?.lcd;
      if(!current())return;
      if(last?.at_ms&&last.preview?.startsWith('data:image/gif;base64,')&&last.frames>0&&last.frames<=l.max_frames){
        show({preview:last.preview,frames:last.frames},[],false,'session');
        return;
      }
      const meta=(await sample)?.lcd;
      if(!current()||l.width!==240||l.height!==135)return;
      const atlas=await atlasPreview(meta).catch(()=>null);
      if(!current()||!atlas)return;
      const canvas=document.createElement('canvas');
      canvas.width=240;canvas.height=135;
      canvas.style.cssText='display:block;width:100%;height:auto;aspect-ratio:16/9';
      canvas.setAttribute('aria-label',t('本地点阵小屏动画预览','Local LCD animation preview'));
      const g=canvas.getContext('2d');
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const started=performance.now();
      const render=()=>{
        if(!current()||!canvas.isConnected)return;
        const elapsed=performance.now()-started;
        const i=reduced?0:Math.floor(elapsed/meta.interval_ms)%meta.frames;
        if(!document.hidden){
          g.clearRect(0,0,240,135);
          g.drawImage(atlas,(i%meta.columns)*240,Math.floor(i/meta.columns)*135,240,135,0,0,240,135);
        }
        if(!reduced)atlasTimer=setTimeout(render,document.hidden?500:Math.max(4,meta.interval_ms-elapsed%meta.interval_ms));
      };
      screen.dataset.source='bundled_sample';screen.dataset.frames=String(meta.frames);
      screen.dataset.intervalMs=String(meta.interval_ms);
      screen.replaceChildren(canvas);
      $('lcd-info').textContent=meta.frames+t(' 帧',' frames')+' · '+meta.interval_ms+' ms';
      $('upload-lcd').dataset.ready='no';update();render();
    };
    if(drafts.lcd){
      const saved=drafts.lcd;
      $('lcd-fit').value=saved.fit;$('append').checked=saved.append;
      show(saved.r,saved.names,saved.original,'draft',saved.entries);
    }else void loadInitial();
    loadSaved.lcd=async entries=>{
      const r=await prepare(entries);
      if(!alive())return false;
      $('lcd-fit').value=entries[0].fit;$('append').checked=false;
      show(r,entries.map(x=>x.file.name),false,'draft',entries);
      return true;
    };
    recall.lcd=async record=>{
      const data=record.preview?.match(/^data:image\/gif;base64,([A-Za-z0-9+/=]+)$/)?.[1];
      if(!data||!record.frames||record.frames>l.max_frames)return false;
      const name=t('上次写入的 LCD 动画','Last uploaded LCD animation')+'.gif';
      const file=new File([from64(data)],name,{type:'image/gif'});
      if(!await loadSaved.lcd([{file,fit:'contain'}]))return false;
      clearPicked('lcd');return true;
    };
    $('lcd-input').onchange=e=>{
      const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
      run(async()=>{
        const list=$('append').checked?[...sources]:[];
        for(const file of files)list.push({file,fit:$('lcd-fit').value});
        const r=await prepare(list);
        if(!alive())return;
        show(r,list.map(x=>x.file.name),false,'draft',list);
        await saveImported('lcd',list);
        if(alive())report(t('已导入 LCD 播放列表。','Imported into the LCD playlist.'));
      });
    };
    $('clear-lcd').onclick=()=>{show(null);$('append').checked=false;picked.lcd='';renderSaved('lcd');saySaved('lcd','');report(t('已清空预览，键盘未更改。','Preview cleared. Device unchanged.'))};
    $('upload-lcd').onclick=()=>{if(writeIntent('lcd')&&sources.length)write('lcd',t('替换 LCD 播放列表？','Replace LCD playlist?'),async()=>{
      const result=await prepare(sources);
      if(!alive())return;
      if(result.preview!==drafts.lcd?.r?.preview)throw Error(t('图片发生变化，请重新导入后确认。','The image changed. Import it again before uploading.'));
      await transfer({token:result.token,slot:1});
    })};
    $('load-screen').onclick=()=>run(async()=>{
      const original=await call('originals/screen');
      if(!alive())return;
      if(!original)return missingFactory();
      show(original,[],true);clearPicked('lcd');
      report(t('原厂 LCD 预览，尚未写入。','Original LCD preview. Not written.'));
    });
    $('restore-screen').onclick=()=>write('lcd',t('恢复原厂 LCD 内容？','Restore original LCD?'),()=>transfer({restore:'screen'}));
  }
}


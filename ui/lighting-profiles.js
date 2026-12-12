// Lighting profiles are local snapshots. Only the Apply button calls the guarded live writer.
import {keyMaterial} from './keyboard-material.js';
import {confirmAction} from './liquid-confirm.js';

export function aemeathLighting(ctx,keys){
  const {definition:d}=ctx,spec=d.lighting;
  const effect=spec.effects.find(e=>e.perkey);
  if(!effect||d.id!=='leobog-amg65')return null;
  const rose=[235,128,145],cream=[252,205,170],teal=[64,181,175],mint=[137,225,192],lilac=[174,139,216];
  const colors={};
  for(const k of keys){
    if(k.led==null)continue;
    const {material}=keyMaterial(ctx,k.label,k.key_index);
    const shade=material==='glass'?teal:material==='mint'?mint:
      [0,34,49,51,64].includes(k.key_index)?lilac:
      material==='rose'||k.y===0||k.key_index===83?rose:cream;
    colors[k.led]=shade.slice();
  }
  return {effect:effect.id,brightness:Math.min(2,spec.brightness_max??5),speed:2,
    direction:spec.directions?.[0]?.value??0,color:rose,rainbow:false,colors};
}

export function mountLightingProfiles(ctx,host,keys,getState,apply){
  const {t,definition:d}=ctx, spec=d.lighting;
  const builtIn=aemeathLighting(ctx,keys);
  const endpoint=ctx.dev('lighting-profiles');
  const active=()=>ctx.isCurrent?.()!==false&&host.isConnected;
  const leds=new Set(keys.filter(k=>k.led!=null).map(k=>String(k.led)));
  const rgb=c=>Array.isArray(c)&&c.length===3&&c.every(v=>Number.isInteger(v)&&v>=0&&v<=255);
  const level=(n,max)=>Number.isInteger(n)&&n>=0&&n<=(max??5);
  // Never pass an unknown field, effect or LED from a local profile into a write.
  function valid(s){
    return s&&Object.keys(s).sort().join(',')==='brightness,color,colors,direction,effect,rainbow,speed'&&
      spec.effects.some(e=>e.id===s.effect)&&level(s.brightness,spec.brightness_max)&&level(s.speed,spec.speed_max)&&
      (spec.directions?.length?spec.directions.some(v=>v.value===s.direction):s.direction===0)&&
      typeof s.rainbow==='boolean'&&rgb(s.color)&&s.colors&&typeof s.colors==='object'&&!Array.isArray(s.colors)&&
      Object.entries(s.colors).every(([id,c])=>leds.has(id)&&rgb(c));
  }
  const invalid=t('灯光方案与当前键盘不兼容','Profile incompatible with this keyboard');
  let profiles=[],loaded=false,pending=false,operation='';
  host.innerHTML=`
    <div class="dl-head"><strong>${t('灯光方案','Lighting profiles')}</strong><button class="dl-text" data-profile-save>${t('保存当前','Save current')}</button></div>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px">
      <select data-profile-picker aria-label="${t('选择灯光方案','Choose lighting profile')}"></select>
      <button class="btn" data-profile-apply>${t('应用','Apply')}</button>
    </div>
    <div class="dl-actions" data-profile-actions hidden>
      <button class="dl-text" data-profile-rename>${t('重命名','Rename')}</button>
      <button class="dl-text" data-profile-delete>${t('删除','Delete')}</button>
    </div>
    <form class="dl-slot" data-profile-form hidden>
      <input required type="text" name="profileName" aria-label="${t('方案名称','Profile name')}" placeholder="${t('方案名称，最多 32 字','Name, up to 32 characters')}" autocomplete="off">
      <div class="dl-actions"><button type="submit" class="btn">${t('保存','Save')}</button>
        <button type="button" class="dl-text" data-profile-cancel>${t('取消','Cancel')}</button></div>
    </form>`;
  const $=key=>host.querySelector('[data-profile-'+key+']');
  const picker=$('picker'),form=$('form'),input=form.elements.profileName;
  const selected=()=>profiles[Number(picker.value)];
  function update(){
    picker.disabled=pending||!picker.options.length;
    $('apply').disabled=pending||!form.hidden||!picker.options.length;
    $('save').disabled=pending||!loaded||!form.hidden;
    $('actions').hidden=!selected()||!form.hidden;
    for(const b of host.querySelectorAll('form button, [data-profile-actions] button'))b.disabled=pending;
    input.disabled=pending;
  }
  function list(index=builtIn?-1:0){
    picker.replaceChildren();
    if(builtIn)picker.add(new Option(t('爱弥斯 · 内置','Aemeath · Built-in'),'-1'));
    profiles.forEach((p,i)=>picker.add(new Option(p.name,String(i))));
    if(picker.options.length)picker.value=String(index);
    form.hidden=true;update();
  }
  async function save(next,index){
    if(pending||!loaded||!active())return;
    pending=true;update();
    try{
      const result=await ctx.api(endpoint,{profiles:next});
      if(!active())return;
      if(result?.ok!==true)throw Error(t('保存失败','Save failed'));
      profiles=result.profiles??next;list(index);ctx.toast(t('方案已更新','Profiles updated'));
    }catch(e){if(active())ctx.toast(e.message,true)}
    finally{pending=false;if(active())update()}
  }
  picker.onchange=()=>{form.hidden=true;update()};
  $('apply').onclick=()=>{
    if(!active()||pending||!form.hidden||!picker.options.length)return;
    const state=picker.value==='-1'?builtIn:selected()?.state;
    if(!valid(state))return ctx.toast(invalid,true);
    apply(structuredClone(state));
  };
  function edit(mode){
    if(!loaded||pending)return;
    operation=mode;input.value=mode==='rename'?selected().name:'';
    form.hidden=false;update();input.focus();input.select();
  }
  $('save').onclick=()=>edit('save');
  $('rename').onclick=()=>{if(selected())edit('rename')};
  $('cancel').onclick=()=>{form.hidden=true;update();picker.focus()};
  $('delete').onclick=async()=>{
    if(!selected()||pending)return;
    if(await confirmAction(ctx,t('删除本地灯光方案「','Delete local lighting profile “')+selected().name+t('」？','”?')))
      save(profiles.filter(p=>p!==selected()),builtIn?-1:0);
  };
  form.onsubmit=async e=>{
    e.preventDefault();if(form.hidden||pending)return;
    const name=input.value.trim(),rename=operation==='rename';
    if(!name||Array.from(name).length>32||/\p{Cc}/u.test(name))
      return ctx.toast(t('名称请使用 1 至 32 个字符','Use 1–32 characters'),true);
    const lower=name.toLowerCase();
    if(['爱弥斯','aemeath'].includes(lower))return ctx.toast(t('内置名称不可使用','This name is reserved'),true);
    const next=profiles.slice();
    let i=next.findIndex(p=>p.name.toLowerCase()===lower);
    if(rename){
      if(!selected())return;
      if(i>=0&&i!==Number(picker.value))return ctx.toast(t('名称已存在','Name already in use'),true);
      i=Number(picker.value);
    }else if(i>=0){
      if(!await confirmAction(ctx,t('覆盖同名的本地方案？','Replace the existing local profile?')))return;
    }else if(next.length>=12)return ctx.toast(t('最多 12 个方案，请先删除或覆盖','Limit of 12. Delete or replace one first.'),true);
    else i=next.length;
    const state=structuredClone(rename?selected().state:getState());
    if(!valid(state))return ctx.toast(invalid,true);
    next[i]={name,state};save(next,i);
  };
  list();
  return ctx.api(endpoint).then(({profiles:rows})=>{
    if(!active())return;
    if(!Array.isArray(rows)||rows.length>12||rows.some(p=>typeof p?.name!=='string'||!valid(p.state)))throw Error(invalid);
    profiles=rows;loaded=true;list();
  }).catch(e=>{if(active())ctx.toast(e.message,true)});
}

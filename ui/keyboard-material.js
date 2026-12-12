// Shared, appearance-only metadata. The board uses the same original key indices and HID mapping.
export const keyboardLooks=Object.freeze({
  pink:['粉喵星云','Pink Stellar Meow'], arctic:['北极星光','Arctic Starlight'], cyber:['赛博星夜','Cyber Starry Night']
});
const valid=look=>Object.hasOwn(keyboardLooks,look)?look:'pink';
let rememberedLook='pink';
export function syncKeyboardLook(ctx,host) {
  if(!host||ctx.definition.id!=='leobog-amg65')return;
  const controls=[...ctx.root.querySelectorAll('[data-preview-look]')];
  const current=()=>ctx.isCurrent?.()!==false&&host.isConnected;
  const show=look=>{
    host.dataset.look=valid(look);
    controls.forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.previewLook===host.dataset.look)));
  };
  let pending=false, chosen=false;
  show(rememberedLook);
  ctx.api('/api/keyboard-look').then(({look})=>{
    if(current()&&!chosen){rememberedLook=valid(look);show(rememberedLook);}
  }).catch(()=>{});
  for(const control of controls)control.onclick=async()=>{
    if(pending||control.dataset.previewLook===host.dataset.look)return;
    pending=true;chosen=true;
    try{
      const {look}=await ctx.api('/api/keyboard-look',{look:control.dataset.previewLook});
      rememberedLook=valid(look);
      if(current())show(rememberedLook);
    }catch(e){if(current())ctx.toast(e.message,true);}
    finally{pending=false;}
  };
};

// Color zoning is independent of the HID layout. Transparent keys have no printed decoration.
const clearKeys=new Set([24,25,27,28,39,40,41,42,43,44,55,56,57,58,59,71,72,73,74,85]);
const aemeathCaps=new Map([
  [0,['cream','nova']], [92,['rose','rings']], [104,['rose','prism']],
  [32,['rose','trail']], [34,['cream','prism']], [60,['cream','rings']], [106,['rose','']],
  [48,['rose','trail']], [49,['cream','nova']], [50,['cream','orbit']], [76,['rose','trail']], [105,['cream','nova']],
  [64,['slate','trail']], [75,['rose','trail']], [90,['mint','north']], [108,['rose','']],
  [80,['rose','orbit']], [81,['rose','nova']], [82,['rose','prism']], [83,['cream','skyline']], [87,['rose','rings']],
  [88,['mint','west']], [89,['mint','south']], [91,['mint','east']]
]);
export function keyMaterial(ctx,label,index) {
  const kind=label==='Esc'?'escape':label==='Space'?'space':/^[←↑↓→]$/.test(label)?'arrow':label.length>1?'modifier':'alpha';
  const tone=['escape','arrow','space'].includes(kind)||label==='Enter'?'special':kind==='modifier'||/^[5-8]$/.test(label)?'trim':'plain';
  const arcticDark=/^[1-49=0-]$/.test(label)||/^(Home|Del|PgUp|PgDn)$/.test(label);
  const [material,motif]=ctx.definition.id==='leobog-amg65'?(clearKeys.has(Number(index))?['glass','']:aemeathCaps.get(Number(index))||['cream','']):['',''];
  const paw=kind==='arrow'||['Backspace','Caps','Win'].includes(label);
  return {kind,tone,arcticDark,material,motif,paw};
}
// A small vocabulary of geometric marks keeps 1U drawings legible.
const star='<path d="M12 1Q13 11 23 12 13 13 12 23 11 13 1 12 11 11 12 1Z" fill="currentColor"/>';
const compass='<path d="M12 2 20 20 12 15 4 20Z" fill="none" stroke="currentColor" stroke-width="2"/>';
const motifs={
  nova:star,
  rings:'<g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="12" r="6.5"/><circle cx="15" cy="12" r="6.5"/></g>',
  prism:'<path d="M12 2 22 12 12 22 2 12ZM12 7 7 12 12 17 17 12Z" fill="currentColor" fill-rule="evenodd"/>',
  orbit:'<circle cx="12" cy="12" r="7" fill="currentColor"/><ellipse cx="12" cy="12" rx="11" ry="3" transform="rotate(-28 12 12)" fill="none" stroke="#f8f1e5" stroke-width="1.7"/>',
  trail:'<path d="M1 16Q19 16 29 4 M4 20Q19 20 24 14" fill="none" stroke="currentColor" stroke-width="1.6"/><g transform="translate(19 1) scale(.85)">'+star+'</g>',
  skyline:'<path d="M4 13Q51 3 88 13T180 12M4 16Q43 21 83 13T180 9" fill="none" stroke="currentColor" stroke-width="1.4"/><g transform="translate(80)">'+star+'</g>',
  north:compass,west:'<g transform="rotate(-90 12 12)">'+compass+'</g>',
  east:'<g transform="rotate(90 12 12)">'+compass+'</g>',
  south:'<g transform="rotate(180 12 12)">'+compass+'</g>',
  paw:'<g fill="currentColor"><circle cx="7" cy="8" r="2"/><circle cx="17" cy="8" r="2"/><circle cx="12" cy="15" r="3.8"/></g>'
};
export function keyArtwork(ctx,cap) {
  if(ctx.definition.id!=='leobog-amg65')return '';
  const widths={skyline:184,trail:42};
  const svg=(mark,mode)=>`<svg class="amg-cap-art ${mode}" viewBox="0 0 ${widths[mark]||24} 24" aria-hidden="true" focusable="false">${motifs[mark]}</svg>`;
  return (cap.motif?svg(cap.motif,'signature'):'')+(cap.paw?svg('paw','stock'):'');
}

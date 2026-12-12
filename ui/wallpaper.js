import { appIcon } from "./aemeath-icons.js";
// App-local wallpaper. No file path, filename, original metadata or cloud service.
const html=document.documentElement;
const t=(zh,en)=>html.lang.startsWith('en')?en:zh;
const $=id=>document.getElementById('wp-'+id);
const jpeg='image/jpeg',png='image/png',webp='image/webp';
const invalid=()=>new Error(t('请选择有效的静态 PNG、JPEG 或 WebP。','Choose a valid still PNG, JPEG or WebP.'));
const checkSize=(w,h)=>{
  if(!(w>0&&h>0&&w<=10000&&h<=10000&&w*h<=32000000))
    throw Error(t('图片不可超过 3200 万像素，单边不可超过 10000。','Limit: 32 megapixels, 10,000 px per side.'));
};
// Inspect dimensions before invoking browser decoders, including EXIF-oriented JPEGs.
function header(bytes){
  const v=new DataView(bytes),n=v.byteLength;
  const u8=i=>v.getUint8(i), u16=(i,le=false)=>v.getUint16(i,le), u32=(i,le=false)=>v.getUint32(i,le);
  if(n<30)throw invalid();
  if(u32(0)===0x89504e47&&u32(4)===0x0d0a1a0a&&u32(12)===0x49484452){
    checkSize(u32(16),u32(20));
    for(let p=8;p+12<=n;p+=12+u32(p)){
      if(u32(p+4)===0x6163544c)throw invalid();
      if(u32(p+4)===0x49444154)return png;
    }
  }
  if(u16(0)===0xffd8){
    let p=2;
    while(p+8<n&&u8(p++)===255){
      while(p<n&&u8(p)===255)p++;
      if(p+8>n)break;
      const mark=u8(p++),len=u16(p);
      if(len<2||p+len>n)break;
      if([192,193,194].includes(mark)&&len>=8){checkSize(u16(p+5),u16(p+3));return jpeg;}
      if(mark===218||mark===217)break;
      p+=len;
    }
  }
  if(u32(0)===0x52494646&&u32(8)===0x57454250&&u32(4,true)===n-8){
    for(let i=12;i+8<=n;){
      const kind=u32(i),len=u32(i+4,true),d=i+8;
      if(d+len>n)throw invalid();
      if(kind===0x56503858&&len>=10){
        if(u8(d)&2)throw invalid();
        checkSize((u32(d+4,true)&0xffffff)+1,(u32(d+6,true)>>>8)+1);
      }else if(kind===0x56503820&&len>=10){
        checkSize(u16(d+6,true)&16383,u16(d+8,true)&16383);return webp;
      }else if(kind===0x5650384c&&len>=5){
        const dim=u32(d+1,true);checkSize(1+(dim&16383),1+((dim>>>14)&16383));return webp;
      }else if(kind===0x414e494d||kind===0x414e4d46)throw invalid();
      i=d+len+(len&1);
    }
  }
  throw invalid();
}
// Chromium can attach an sRGB ICC chunk even to an opaque canvas. Persist
// only the canvas-generated VP8 chunk, never the user's source container.
function onlyFrame(encoded){
  const data=atob(encoded);
  const u32=i=>data.charCodeAt(i)+256*data.charCodeAt(i+1)+65536*data.charCodeAt(i+2)+16777216*data.charCodeAt(i+3);
  for(let p=12;p+8<=data.length;){
    const n=u32(p+4),end=p+8+n+(n&1);
    if(end>data.length)throw invalid();
    if(data.slice(p,p+4)==='VP8 '){
      const size=4+end-p;
      const le=String.fromCharCode(size&255,(size>>>8)&255,(size>>>16)&255,size>>>24);
      return btoa('RIFF'+le+'WEBP'+data.slice(p,end));
    }
    p=end;
  }
  throw invalid();
}

async function prepare(file){
  if(!file?.size||file.size>20*1024*1024)throw Error(t('文件请控制在 20 MiB 以内。','Maximum file size: 20 MiB.'));
  const raw=await file.arrayBuffer();
  const type=header(raw);
  const bitmap=await createImageBitmap(new Blob([raw],{type}));
  try{
    const {width:w,height:h}=bitmap;
    checkSize(w,h);
    let ratio=Math.min(1,2560/Math.max(w,h),Math.sqrt(4194304/(w*h)));
    const c=document.createElement('canvas'),g=c.getContext('2d',{alpha:false});
    for(let attempt=0;attempt<4;attempt++){
      c.width=Math.max(1,Math.floor(w*ratio));c.height=Math.max(1,Math.floor(h*ratio));
      g.fillStyle='#283340';g.fillRect(0,0,c.width,c.height);
      g.imageSmoothingQuality='high';g.drawImage(bitmap,0,0,c.width,c.height);
      const url=c.toDataURL(webp,.9-attempt*.05);
      if(!url.startsWith('data:image/webp;base64,'))throw invalid();
      const encoded=url.slice(url.indexOf(',')+1);
      if(encoded.length<=2700000)return onlyFrame(encoded);
      ratio*=.8;
    }
    throw Error(t('压缩后图片仍过大，请换一张。','Choose a smaller image.'));
  }finally{bitmap.close();}
}
// Weight common, colorful pixels more heavily than shadows and highlights.
// A neutral photo deliberately retains the chosen theme accent.
function dominant(img){
  const c=document.createElement('canvas');c.width=64;c.height=48;
  const g=c.getContext('2d');g.drawImage(img,0,0,64,48);
  const rgb=g.getImageData(0,0,64,48).data;
  const bins=Array.from({length:24},()=>[0,0,0,0]);
  for(let i=0;i<rgb.length;i+=4){
    const [r,b1,b2]=[rgb[i],rgb[i+1],rgb[i+2]], hi=Math.max(r,b1,b2),lo=Math.min(r,b1,b2),d=hi-lo;
    if(d<18||hi<45||lo>228)continue;
    const h=hi===r?(b1-b2)/d:hi===b1?2+(b2-r)/d:4+(r-b1)/d;
    const bin=bins[(Math.round(h*4)+24)%24], weight=(.12+d/255)**1.5;
    bin[0]+=weight;bin[1]+=r*weight;bin[2]+=b1*weight;bin[3]+=b2*weight;
  }
  const best=bins.sort((a,b)=>b[0]-a[0])[0];
  return best[0]<5?null:best.slice(1).map(v=>Math.round(v/best[0]));
}
function luma(rgb){
  return rgb.map(v=>v/255).reduce((s,x,i)=>s+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4),0);
}
function tone(seed,light){
  // Light accents also carry white text on action buttons. Dark accents carry dark text.
  for(let i=0;i<=100;i++){
    const a=seed.map(v=>Math.round((1-i/100)*v+(light?0:255)*i/100));
    if(light?luma(a)<=.102:luma(a)>=.55)return 'rgb('+a.join(',')+')';
  }
}
async function picture(image){
  if(typeof image!=='string'||!image.length||image.length>2700000||!/^[a-z0-9+/]+={0,2}$/i.test(image))throw invalid();
  const data=atob(image);
  if(data.slice(8,16)!=='WEBPVP8 ')throw invalid();
  const bytes=Uint8Array.from(data,c=>c.charCodeAt(0));
  if(header(bytes.buffer)!==webp)throw invalid();
  const url=URL.createObjectURL(new Blob([bytes],{type:webp}));
  try{
    const img=new Image();img.src=url;await img.decode();
    return {url,image,seed:dominant(img)};
  }catch(e){URL.revokeObjectURL(url);throw e;}
}
async function api(body){
  const opts={headers:{'X-Halcyon':'1'},mode:'same-origin',redirect:'error',cache:'no-store'};
  if(body){opts.method='POST';opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body);}
  const response=await fetch('/api/wallpaper',opts);
  if(!response.ok)throw Error('HTTP '+response.status);
  const result=await response.json();
  if(!result.ok)throw Error('Invalid wallpaper response');
  return result;
}

const open=document.createElement('button');
open.type='button';open.id='wp-open';
open.innerHTML=appIcon('wallpaper')+'<span></span>';
open.setAttribute('aria-haspopup','dialog');
document.getElementById('batteryStatus').before(open);
const dialog=document.createElement('dialog');
dialog.id='wp-dialog';dialog.setAttribute('aria-labelledby','wp-title');
document.body.append(dialog);
const blank=()=>({image:'',url:'',seed:null,enabled:false,auto:false});
let saved=blank(), draft=null, demo=false, loadError=false, busy=false,clearRequested=false;
function apply(settings){
  const active=!!(settings.enabled&&settings.url);
  const auto=!!(active&&settings.seed&&settings.auto);
  html.toggleAttribute('data-wallpaper',active);
  html.toggleAttribute('data-wall-accent',auto);
  if(active)html.style.setProperty('--wp-picture','url("'+settings.url+'")');
  else html.style.removeProperty('--wp-picture');
  for(const light of [true,false]){
    const key=light?'--wp-day':'--wp-night';
    if(auto)html.style.setProperty(key,tone(settings.seed,light));
    else html.style.removeProperty(key);
  }
}
function label(){
  const name=t('壁纸','Wallpaper');
  open.title=name;open.setAttribute('aria-label',name);
  open.querySelector('span').textContent=name;
}
new MutationObserver(label).observe(html,{attributes:true,attributeFilter:['lang']});
label();
function dispose(temp,keep){if(temp?.url&&temp.url!==keep?.url)URL.revokeObjectURL(temp.url);}
function ui(message=''){
  const has=!!draft.url;
  $('preview').hidden=!has;
  if(has)$('preview').src=draft.url;else $('preview').removeAttribute('src');
  $('empty').hidden=has;
  $('enabled').checked=draft.enabled;$('auto').checked=draft.auto;
  $('enabled').disabled=busy||!has;$('auto').disabled=busy||!has||!draft.enabled;
  $('file').disabled=busy;$('choose').disabled=busy;
  $('clear').disabled=busy||(!has&&!loadError);
  $('cancel').disabled=busy;
  $('save').disabled=busy||(!(loadError&&clearRequested)&&['enabled','auto','image'].every(k=>draft[k]===saved[k]));
  $('status').textContent=message||(!has&&saved.url?t('保存后移除应用内副本，不会删除原图。','Saving removes the app copy only.'):draft.auto&&draft.enabled&&!draft.seed?t('以灰色为主，保留主题配色。','Neutral image: keeping your theme accent.'):'');
  const swatch=$('swatch');
  swatch.hidden=!draft.enabled||!draft.auto||!draft.seed;
  apply(draft);
}
function show(){
  if(dialog.open||busy||document.querySelector('dialog[open]'))return;
  draft={...saved};clearRequested=false;
  dialog.innerHTML=`<h2 id="wp-title">${t('应用壁纸','App wallpaper')}</h2>
  <p>${t('只调整 Studio，不更改 Windows 桌面。图片在本机压缩，移除原始元数据。','Studio only. Your Windows desktop stays unchanged. Pictures are compressed locally without source metadata.')}</p>
  <div class="wp-stage"><img hidden alt="" id="wp-preview"><span id="wp-empty">${t('使用主题背景','Theme background')}</span></div>
  <div class="wp-row"><button type="button" id="wp-choose" autofocus>${t('选择图片','Choose image')}</button>
  <input hidden type="file" id="wp-file" accept="image/jpeg,image/png,image/webp">
  <small>PNG · JPEG · WebP ≤ 20 MiB</small></div>
  <label><input type="checkbox" id="wp-enabled">${t('显示壁纸','Show wallpaper')}</label>
  <label><input type="checkbox" id="wp-auto">${t('从壁纸提取主题色','Use wallpaper colors')}<i id="wp-swatch" hidden></i></label>
  <small>${demo?t('演示模式仅在本次运行中保留。','Demo changes last only for this session.'):t('应用会保存压缩副本。停用可保留图片，清除后点保存将移除副本。','Disabling keeps a local copy. Clear and save to remove it.')}</small>
  <div id="wp-status" role="status"></div>
  <div class="wp-row"><button type="button" id="wp-clear">${t('清除壁纸','Clear wallpaper')}</button><span></span>
  <button type="button" id="wp-cancel">${t('取消','Cancel')}</button><button type="button" class="primary" id="wp-save">${t('保存','Save')}</button></div>`;
  $('choose').onclick=()=>$('file').click();
  $('file').onchange=async e=>{
    const file=e.target.files?.[0];e.target.value='';
    if(!file||busy)return;
    busy=true;ui(t('正在本机处理…','Processing locally…'));
    let message='';
    try{
      const next=await picture(await prepare(file));
      dispose(draft,saved);draft={...next,enabled:true,auto:draft.auto};
    }catch(e){message=e.message||t('无法读取这张图片。','Unable to read image.');}
    finally{busy=false;ui(message);}
  };
  for(const key of ['auto','enabled'])$(key).onchange=()=>{draft[key]=$(key).checked;ui();};
  $('clear').onclick=()=>{dispose(draft,saved);draft=blank();clearRequested=true;ui(t('保存后恢复主题背景。','Save to restore the theme background.'));};
  $('cancel').onclick=()=>dialog.close();
  $('save').onclick=async()=>{
    if(busy)return;
    busy=true;ui(t('正在保存…','Saving…'));
    try{
      const {image,auto,enabled}=draft;
      await api(image?{image,enabled,auto}:{clear:true});
      dispose(saved,draft);saved=draft;loadError=false;dialog.close();
    }catch{busy=false;ui(t('保存失败。请重试，或取消以还原。','Save failed. Retry or cancel to restore.'));return;}
    busy=false;
  };
  ui(loadError?t('本地副本无法读取。请选择新图片，或清除后保存。','Cannot read the saved copy. Choose another image or clear it.'):'');
  dialog.showModal();
}
dialog.oncancel=e=>{if(busy)e.preventDefault();};
dialog.onclose=()=>{
  dispose(draft,saved);draft=null;apply(saved);
  dialog.replaceChildren();open.focus({preventScroll:true});
};
open.onclick=show;
open.disabled=true;
async function load(){
  try{
    const result=await api();
    demo=result.demo===true;
    const w=result.wallpaper;
    if(w?.image){
      const asset=await picture(w.image);
      saved={...asset,enabled:w.enabled===true,auto:w.auto===true};
      apply(saved);
    }
  }catch{loadError=true;}
  finally{open.disabled=false;}
}
load();


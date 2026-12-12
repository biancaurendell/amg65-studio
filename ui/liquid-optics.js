// Studio's own optical approximation for Chromium / WebView2. The map is
// generated locally from geometry, never from screenshots or user artwork.
const svgNS = "http://www.w3.org/2000/svg";
const sv = (name, attrs = {}) => {
  const node = document.createElementNS(svgNS, name);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
};
const supported = CSS.supports("backdrop-filter", "url(#lg-probe) blur(1px)") &&
  /Chrom(?:e|ium)\//.test(navigator.userAgent);
if (supported) {
  const access = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)");
  const root = document.querySelector("#studio");
  const defs = sv("defs");
  const svg = sv("svg", {width:0,height:0,"aria-hidden":"true",focusable:"false"});
  svg.style.cssText = "position:fixed;inset:0;pointer-events:none;overflow:hidden";
  svg.append(defs);
  document.body.append(svg);
  const targets = ["#navigation","#themeList",".dl-homebar .dl-looks",".dl-homebar .dl-actions"];
  const cache = new Map(), mounts = new Map();
  const canvas = document.createElement("canvas");
  const brush = canvas.getContext("2d");
  let sequence = 0, queued = false;

  function profile(w,h,r,bevel) {
    // Signed inward distance to an idealized rounded pane. The flat interior
    // stays optically calm. Off-centre edge rays sample toward the lens centre.
    const distance = (x,y) => {
      const qx=Math.abs(x-w/2)-(w/2-r), qy=Math.abs(y-h/2)-(h/2-r);
      return r-Math.hypot(Math.max(0,qx),Math.max(0,qy))-Math.min(Math.max(qx,qy),0);
    };
    const stride = Math.max(1,Math.max(w,h)/600);
    const px = Math.ceil(w/stride), py = Math.ceil(h/stride);
    canvas.width=px;canvas.height=py;
    const image=brush.createImageData(px,py);
    for(let j=0;j<py;j++)for(let i=0;i<px;i++){
      const x=(i+.5)*w/px,y=(j+.5)*h/py, d=distance(x,y);
      const p=(j*px+i)*4;
      let dx=0,dy=0;
      if(d>=-2&&d<bevel){
        const t=Math.max(0,d/bevel);
        const magnitude=.32*(1-t)**1.38 + .06*Math.sin(Math.PI*t)*(1-t);
        dx=(distance(x+.65,y)-distance(x-.65,y))/1.3*magnitude;
        dy=(distance(x,y+.65)-distance(x,y-.65))/1.3*magnitude;
      }
      image.data[p]=Math.round((.5+dx)*255);
      image.data[p+1]=Math.round((.5+dy)*255);
      image.data[p+2]=128;
      image.data[p+3]=255;
    }
    brush.putImageData(image,0,0);
    return canvas.toDataURL("image/png");
  }

  function nextMap(element) {
    const item=mounts.get(element);
    if(!item||access.matches)return;
    const w=element.offsetWidth,h=element.offsetHeight;
    if(w<25||h<18)return;
    const css=getComputedStyle(element);
    const radius=Math.min(Number.parseFloat(css.borderTopLeftRadius)||20,w/2,h/2);
    const key=[w,h,Math.round(radius)].join(":");
    if(item.key===key)return;
    let texture=cache.get(key);
    if(!texture){
      const bevel=Math.min(28,Math.max(10,Math.min(w,h)*.25));
      texture=profile(w,h,radius,bevel);
      if(cache.size>=24)cache.delete(cache.keys().next().value);
      cache.set(key,texture);
    }
    item.key=key;
    for(const node of [item.filter,item.map]){
      node.setAttribute("width",w);
      node.setAttribute("height",h);
    }
    item.map.setAttribute("href",texture);
    item.displace.setAttribute("scale", String(Math.min(66,Math.max(32,Math.min(w,h)*1.1))));
    element.style.setProperty("--lg-refraction","url(#"+item.filter.id+")");
    element.dataset.lgOptics="";
  }

  const size=new ResizeObserver(entries=>entries.forEach(entry=>nextMap(entry.target)));
  function mount(element) {
    const filter=sv("filter",{id:"lg-optic-"+ ++sequence,x:0,y:0,filterUnits:"userSpaceOnUse",primitiveUnits:"userSpaceOnUse","color-interpolation-filters":"sRGB"});
    const soft=sv("feGaussianBlur",{in:"SourceGraphic",stdDeviation:1.35,result:"soft"});
    const map=sv("feImage",{x:0,y:0,preserveAspectRatio:"none",result:"profile"});
    const displace=sv("feDisplacementMap",{in:"soft",in2:"profile",xChannelSelector:"R",yChannelSelector:"G",scale:"32"});
    filter.append(soft,map,displace);defs.append(filter);
    mounts.set(element,{filter,map,displace,key:""});
    size.observe(element);nextMap(element);
  }

  function update() {
    queued=false;
    for(const [element,item] of mounts) {
      if(element.isConnected&&!access.matches)continue;
      size.unobserve(element);
      item.filter.remove();
      element.removeAttribute("data-lg-optics");
      element.style.removeProperty("--lg-refraction");
      mounts.delete(element);
    }
    if(access.matches)return;
    for(const element of document.querySelectorAll(targets.join(",")))if(!mounts.has(element))mount(element);
  }

  function queue(){
    if(queued)return;
    queued=true;requestAnimationFrame(update);
  }
  if(brush&&root) {
    new MutationObserver(queue).observe(root,{childList:true,subtree:true});
    access.addEventListener("change",queue);
    update();
  }
}

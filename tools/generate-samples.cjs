'use strict';
// Optional: node tools/generate-samples.cjs with sharp installed.
// All bundled artwork is vector geometry or numerically synthesized here.
// This script has no dependency on GIFs, local user media or vendor software.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const hash=buf=>require('node:crypto').createHash('sha256').update(buf).digest('hex');
const root=path.join(__dirname,'..'), save=(name,b)=>fs.writeFileSync(path.join(root,name),b);

async function appIcon(){
  const svg=fs.readFileSync(path.join(root,'ui/mark.svg'));
  const sizes=[16,20,24,32,40,48,64,128,256];
  const icons=await Promise.all(sizes.map(n=>sharp(svg).resize(n,n).png().toBuffer()));
  const table=Buffer.alloc(6+16*sizes.length);
  table.writeUInt16LE(1,2); table.writeUInt16LE(sizes.length,4);
  let offset=table.length;
  sizes.forEach((n,i)=>{
    const base=6+16*i;
    table[base]=table[base+1]=n%256;
    table.writeUInt16LE(1,base+4); table.writeUInt16LE(32,base+6);
    table.writeUInt32LE(icons[i].length,base+8); table.writeUInt32LE(offset,base+12);
    offset+=icons[i].length;
  });
  save('assets/icon.ico',Buffer.concat([table,...icons]));
  save('assets/logo.png',icons.at(-1));
}
const tau=Math.PI*2;
function matrix(){
  const width=63,height=5,frames=167,interval_ms=100;
  const rgb=Buffer.alloc(width*height*frames*3);
  for(let f=0;f<frames;f++)for(let x=0;x<width;x++){
    const t=tau*f/frames,u=tau*x/width;
    const a=2+1.67*Math.sin(2*u-3*t),b=2+1.67*Math.cos(2*u+2*t);
    for(let y=0;y<height;y++){
      const v=Math.exp(-2.15*(y-a)**2),w=Math.exp(-2.15*(y-b)**2);
      const p=((f*height+y)*width+x)*3;
      [255*v+83*w,102*v+207*w,158*v+255*w].forEach((tone,c)=>rgb[p+c]=Math.min(255,Math.round(tone)));
    }
  }
  return {source:'bundled_sample',source_sha256:hash(rgb),width,height,frames,interval_ms,pixels:rgb.toString('base64')};
}
async function screen(){
  const frames=37,interval_ms=40,columns=8,width=240*columns,height=135*Math.ceil(frames/columns);
  const rgb=Buffer.alloc(width*height*3);
  // Three differently inclined elliptical orbits around a softly shaded sphere.
  for(let f=0;f<frames;f++){
    const t=tau*f/frames;
    const orbital=(i)=>{
      const a=t+i*tau/3,u=85*Math.cos(a),v=23*Math.sin(a),c=Math.cos((i-1)*.56),s=Math.sin((i-1)*.56);
      return {x:u*c-v*s,y:u*s+v*c,c,s};
    };
    const paths=[0,1,2].map(orbital);
    for(let y=-67;y<=67;y++)for(let x=-120;x<120;x++){
      const p=3*((Math.floor(f/columns)*135+y+67)*width+(f%columns)*240+x+120);
      const r=Math.hypot(x,y),glow=Math.exp(-r/44);
      let red=7+48*glow,green=8+24*glow,blue=23+80*glow;
      for(const obj of paths){
        const u=x*obj.c+y*obj.s,v=y*obj.c-x*obj.s;
        const gap=Math.abs(Math.hypot(u/85,v/23)-1);
        const ring=45*Math.exp(-gap*32),d=Math.hypot(x-obj.x,y-obj.y);
        const light=Math.min(1,Math.exp((4.5-d)*.32));
        red+=ring+light*240;green+=ring+light*(obj.s>0?116:215);blue+=ring*1.6+light*227;
      }
      const radius=15+1.7*Math.sin(t);
      const phase=(y-x)/(2.82*radius)+.5;
      const fill=Math.max(0,Math.min(1,radius-r));
      [red,green,blue].forEach((v,c)=>{
        const disk=[250-100*phase,159+61*phase,179+75*phase][c];
        rgb[p+c]=Math.max(0,Math.min(255,Math.round(v*(1-fill)+disk*fill)));
      });
    }
  }
  const png=await sharp(rgb,{raw:{width,height,channels:3}}).png().toBuffer();
  save('ui/lcd-sample.png',png);
  return {frames,interval_ms,columns,source_sha256:hash(png)};
}
(async()=>{
  fs.mkdirSync(path.join(root,'assets'),{recursive:true});
  await appIcon();
  const sample=matrix();sample.lcd=await screen();
  save('ui/matrix-sample.json',JSON.stringify(sample)+'\n');
  console.log('Created icons and samples:',sample.source_sha256,sample.lcd.source_sha256);
})().catch(e=>{console.error(e);process.exitCode=1});

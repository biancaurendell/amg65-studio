'use strict';
// Windows usage: node tests/ui/liquid-optics.cjs <exe> [source-ui]
// Source override is limited to static bundled assets. No device write requests.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),
  net=require('node:net'), os=require('node:os'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const [exe,ui]=process.argv.slice(2);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'AMG65-Optics-'));
(async()=>{
 const port=await new Promise(resolve=>{
   const server=net.createServer().listen(0,'127.0.0.1',()=>{const n=server.address().port;server.close(()=>resolve(n));});
 });
 const origin='http://127.0.0.1:'+port;
 const processUnderTest=spawn(exe,['--demo','--headless','--port',String(port)],{windowsHide:true,stdio:'ignore',
   env:{...process.env,HALCYON_HOME:path.join(dir,'home'),HALCYON_NO_OPEN:'1'}});
 let browser;
 try {
   let info;
   for(let i=0;i<75&&!info;i++){
     try{info=await (await fetch(origin+'/api/devices',{headers:{'X-Halcyon':'1'}})).json();}catch{}
     if(!info)await new Promise(r=>setTimeout(r,70));
   }
   assert.equal(info?.demo,true);
   browser=await chromium.launch({headless:true,executablePath:'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
     args:['--disable-background-networking','--disable-sync','--no-first-run']});
   const page=await browser.newPage({viewport:{width:1440,height:940}});
   const errs=[];page.on('pageerror',e=>errs.push(e.message));
   await page.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url()),f=u.pathname==='/'?'index.html':u.pathname.slice(1);
     if(u.origin!==origin||(req.method()!=='GET'&&u.pathname!=='/api/sidebar-mode'))return r.abort();
     if(!ui||!/^[-.\w]+\.(js|css|html)$/.test(f)||!fs.existsSync(path.join(ui,f)))return r.continue();
     return r.fulfill({path:path.join(ui,f),contentType:{js:'text/javascript',css:'text/css',html:'text/html'}[f.split('.').pop()]});
   });
   await page.addInitScript(()=>{window.__amg65NativeCaption=true;window.ipc={postMessage(){}};});
   await page.emulateMedia({colorScheme:'light'});
   await page.goto(origin+'/');
   await page.locator('#surface[data-view-ready=devices]').waitFor();
   await page.locator('#menuToggle').click();
   const nav=page.locator('#navigation');
   await page.waitForFunction(()=>document.querySelector('#studio').dataset.rail==='expanded'&&document.querySelector('#navigation').hasAttribute('data-lg-optics'));
   const style=await nav.evaluate(n=>getComputedStyle(n).backdropFilter);
   assert.match(style,/url\([^)]*lg-optic-/);
   const stripes=await page.addStyleTag({content:'#studio {background:repeating-linear-gradient(90deg,#064edd 0 7px,#fea61b 7px 14px) fixed !important}'});
   const testImages=[];
   for(const tint of ['light','dark']){
     await page.emulateMedia({colorScheme:tint});
     await page.waitForFunction(t=>document.documentElement.dataset.colorMode===t,tint);
     await page.waitForTimeout(140);
     const capture=async name=>{const png=await nav.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});return 'data:image/png;base64,'+png.toString('base64')};
     const lens=await capture(tint+'-lens');
     const scale=await nav.evaluate(n=>{
       const url=n.style.getPropertyValue('--lg-refraction'), id=url.slice(5,-1);
       const primitive=document.getElementById(id).querySelector('feDisplacementMap');
       const scale=primitive.getAttribute('scale');primitive.setAttribute('scale','0');return scale;
     });
     const control=await capture(tint+'-ordinary-blur');
     await nav.evaluate((n,scale)=>{
       const id=n.style.getPropertyValue('--lg-refraction').slice(5,-1);
       document.getElementById(id).querySelector('feDisplacementMap').setAttribute('scale',scale);
     },scale);
     const stats=await page.evaluate(async ([first,second])=>{
       const pixels=async src=>{
         const img=new Image();img.src=src;await img.decode();
         const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
         const g=c.getContext('2d');g.drawImage(img,0,0);
         return {w:c.width,h:c.height,data:g.getImageData(0,0,c.width,c.height).data};
       };
       const [a,b]=await Promise.all([pixels(first),pixels(second)]);
       const average=(from,to)=>{
         let sum=0,n=0;
         for(let y=Math.floor(a.h*.65);y<a.h*.82;y++)for(let x=from;x<to;x++){
           const i=(y*a.w+x)*4;
           for(let k=0;k<3;k++){sum+=Math.abs(a.data[i+k]-b.data[i+k]);n++;}
         }
         return sum/n;
       };
       return {rim:average(4,24),middle:average(70,120)};
     },[lens,control]);
     console.log(tint,stats);
     assert(stats.rim>3,'the rim must visibly displace actual backdrop pixels, not just report a CSS filter');
     assert(stats.rim>stats.middle*2,'lensing should affect the rim far more than the middle');
     testImages.push(lens);
   }
   await stripes.evaluate(e=>e.remove());
   for(const access of [{contrast:'more'}, {contrast:'no-preference',forcedColors:'active'}]){
     await page.emulateMedia(access);
     await page.waitForFunction(()=>!document.querySelector('#navigation').hasAttribute('data-lg-optics'));
     assert.equal(await nav.evaluate(n=>getComputedStyle(n).backdropFilter),'none');
     for(const selector of ['.hub-bar','.dl-hero']){
       const glass=await page.locator(selector).first().evaluate(n=>{
         const s=getComputedStyle(n);
         return {filter:s.backdropFilter, color:s.backgroundColor};
       });
       assert.equal(glass.filter,'none',selector+' should avoid blur');
       assert.match(glass.color,/^rgb\(\d+, \d+, \d+\)$/,selector+' should have an opaque background');
     }
   }
   await page.emulateMedia({contrast:'no-preference',forcedColors:'none'});
   await page.waitForFunction(()=>document.querySelector('#navigation').hasAttribute('data-lg-optics'));
   await page.setViewportSize({width:900,height:561});
   assert.equal(await page.locator('#navSearch').isVisible(),false,'clear the short rail of duplicate search');
   const titleGap=await page.evaluate(()=>{
     const brand=document.querySelector('.hub-id').getBoundingClientRect();
     return document.querySelector('#pageName').getBoundingClientRect().left-brand.right;
   });
   assert(titleGap>=7,'hidden native crumb must leave separation between the brand and title');
   await page.setViewportSize({width:760,height:460});
   for(const colorScheme of ['light','dark']){
     await page.emulateMedia({colorScheme});
     await page.waitForFunction(t=>document.documentElement.dataset.colorMode===t,colorScheme);
     assert.equal(await page.locator('#navSearch').isVisible(),false,'hide duplicate search in short expanded rail');
     assert.equal(await page.locator('#openCommands').isVisible(),true,'top search remains available');
     await page.locator('#wp-open').click();
     const wallpaper=page.locator('#wp-dialog[open]');
     await wallpaper.waitFor();
     const box=await wallpaper.evaluate(n=>{
       n.scrollTop=n.scrollHeight;
       const s=getComputedStyle(n);
       return {top:n.scrollTop, background:s.backgroundColor, transform:s.transform, filter:s.backdropFilter};
     });
     assert(box.top>0,colorScheme+' wallpaper should exercise an overflowing dialog');
     assert.notEqual(box.background,'rgba(0, 0, 0, 0)',colorScheme+' wallpaper viewport must retain its own background');
     assert.equal(box.transform,'none','dialog transform must not capture native controls');
     assert.equal(box.filter,'none','dialog filter must not capture native controls');
     const caption=wallpaper.locator('.native-caption [data-caption=toggle]');
     await caption.waitFor();
     const cap=await caption.evaluate(n=>{
       const s=getComputedStyle(n);
       return {radius:s.borderRadius, background:s.backgroundColor, top:n.getBoundingClientRect().top};
     });
     assert.equal(cap.radius,'0px','native caption is not a rounded settings button');
     assert.equal(cap.background,'rgba(0, 0, 0, 0)','native caption has no idle wallpaper-button fill');
     assert.equal(cap.top,0,'native caption stays at the window edge');
     await page.keyboard.press('Escape');
     await wallpaper.waitFor({state:'hidden'});
   }
   assert.deepEqual(errs,[]);
   console.log('PASS · actual lens pixels in light/dark; accessibility fallback',dir);
 }finally{await browser?.close();processUnderTest.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});

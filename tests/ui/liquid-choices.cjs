'use strict';
// Windows usage: node tests/ui/liquid-choices.cjs <exe> [source-ui]
// Source override is limited to static bundled assets. No device write requests.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),
  net=require('node:net'), os=require('node:os'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const [exe,ui]=process.argv.slice(2);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'AMG65-Choices-'));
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
     if(u.origin!==origin||(req.method()!=='GET'&&!['/api/sidebar-mode'].includes(u.pathname)&&!u.pathname.startsWith('/api/devices/')))return r.abort();
     if(!ui||!/^[-.\w]+\.(js|css|html)$/.test(f)||!fs.existsSync(path.join(ui,f)))return r.continue();
     return r.fulfill({path:path.join(ui,f),contentType:{js:'text/javascript',css:'text/css',html:'text/html'}[f.split('.').pop()]});
   });
   await page.addInitScript(()=>{window.__amg65NativeCaption=true;window.ipc={postMessage:()=>{}}});
   await page.emulateMedia({colorScheme:'light'});
   await page.goto(origin+'/');
   await page.locator('#surface[data-view-ready=devices]').waitFor();
   await page.locator('#menuToggle').click();
   const nav=page.locator('#navigation');
   await page.waitForFunction(()=>document.querySelector('#studio').dataset.rail==='expanded'&&document.querySelector('#navigation').hasAttribute('data-lg-optics'));
   const style=await nav.evaluate(n=>getComputedStyle(n).backdropFilter);
   assert.match(style,/url\([^)]*lg-optic-/);
   for(const mode of ['light','dark']){
     await page.emulateMedia({colorScheme:mode});
     await page.waitForFunction(m=>document.documentElement.dataset.colorMode===m,mode);
     for(const view of ['lighting','keys','macros','display','settings']){
       await page.locator('#pages [data-view="'+view+'"]').click();
       await page.locator('#surface[data-view-ready="'+view+'"]').waitFor();
       const report=await page.evaluate(()=>{
         const visible=e=>e.getBoundingClientRect().width>0, cs=getComputedStyle;
         const all=q=>[...document.querySelectorAll('#surface '+q)].filter(visible);
         const boxes=all('input[type=checkbox],input[type=radio]').map(e=>({
           appearance:cs(e).appearance,radius:parseFloat(cs(e).borderRadius),line:cs(e).backgroundImage
         }));
         const choices=all('select:not([multiple],:disabled)').map(e=>({
           display:cs(e).display,face:cs(e).backgroundColor,arrow:cs(e,'::picker-icon').color
         }));
         return {boxes,choices};
       });
       assert(report.boxes.every(b=>b.appearance==='none'&&b.radius>=6&&b.line.includes('gradient')),JSON.stringify(report));
       assert(report.choices.every(c=>['flex','inline-flex'].includes(c.display)&&/^(rgba|color)\(/.test(c.face)),JSON.stringify(report));
       if(view==='lighting'){
         const effect=page.locator('#surface select[data-effect-picker]');
         assert(await effect.isVisible());
         const box=page.locator('#surface input[name=rainbow]');
         if(await box.isVisible()){
           const old=await box.isChecked();
           await box.focus();await box.press('Space');assert.equal(await box.isChecked(),!old);
           await box.press('Space');assert.equal(await box.isChecked(),old);
         }
         await effect.focus();await effect.press('Space');
         await page.waitForFunction(()=>document.querySelector('#surface select[data-effect-picker]').matches(':open'));
         await page.screenshot({path:path.join(dir,mode+'-chooser.png')});
         await page.keyboard.press('Escape');
         await page.waitForFunction(()=>!document.querySelector('#surface select[data-effect-picker]').matches(':open'));
       }
     }
   }
   for(const [width,height] of [[1440,900],[760,560],[560,395]]){
     await page.setViewportSize({width,height});
     await page.keyboard.press('Control+k');
     await page.locator('#commands[open]').waitFor();
     const layout=await page.evaluate(()=>{
       const d=document.querySelector('#commands'), c=document.querySelector('.native-caption');
       const box=d.getBoundingClientRect(), caption=c.getBoundingClientRect();
       const search=d.querySelector('#search');
       const sr=search.getBoundingClientRect(), hit=document.elementFromPoint(sr.x+sr.width/2,sr.y+sr.height/2);
       const style=getComputedStyle(d);
       return {gap:box.top-caption.bottom,bottom:box.bottom,searchHit:hit===search,lens:d.hasAttribute('data-lg-optics'),
         top:style.top,y:box.y,position:style.position,margin:style.margin,toolbar:getComputedStyle(document.documentElement).getPropertyValue('--bar-height'),innerHeight};
     });
     console.log('palette',width,layout,dir);
     await page.screenshot({path:path.join(dir,'palette-'+width+'.png')});
     assert(layout.gap>=12&&layout.bottom<=height-10&&layout.searchHit&&!layout.lens,JSON.stringify(layout));
     await page.keyboard.press('Escape');
     await page.locator('#commands').waitFor({state:'hidden'});
   }
   await page.emulateMedia({forcedColors:'active'});
   await page.locator('#pages [data-view="display"]').click();
   await page.locator('#surface[data-view-ready=display]').waitFor();
   const native=await page.locator('#ds-boot').evaluate(x=>getComputedStyle(x).appearance);
   assert.notEqual(native,'none');
   assert.deepEqual(errs,[]);
   console.log('PASS · cross-page glass form selectors · keyboard checkbox and picker · high contrast fallback',dir);
 }finally{await browser?.close();processUnderTest.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});

'use strict';
// Windows usage: node tests/ui/liquid-scrollbars.cjs <exe> [source-ui]
// Source override is limited to static bundled assets. No device write requests.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),
  net=require('node:net'), os=require('node:os'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const [exe,ui]=process.argv.slice(2);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'AMG65-Scrollbars-'));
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
     ignoreDefaultArgs:['--hide-scrollbars'],args:['--disable-background-networking','--disable-sync','--no-first-run']});
   const page=await browser.newPage({viewport:{width:1440,height:940}});
   const errs=[];page.on('pageerror',e=>errs.push(e.message));
   await page.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url()),f=u.pathname==='/'?'index.html':u.pathname.slice(1);
     if(u.origin!==origin||(req.method()!=='GET'&&u.pathname!=='/api/sidebar-mode'))return r.abort();
     if(!ui||!/^[-.\w]+\.(js|css|html)$/.test(f)||!fs.existsSync(path.join(ui,f)))return r.continue();
     return r.fulfill({path:path.join(ui,f),contentType:{js:'text/javascript',css:'text/css',html:'text/html'}[f.split('.').pop()]});
   });
   await page.emulateMedia({colorScheme:'light'});
   await page.goto(origin+'/');
   await page.locator('#surface[data-view-ready=devices]').waitFor();
   await page.locator('#menuToggle').click();
   const nav=page.locator('#navigation');
   await page.waitForFunction(()=>document.querySelector('#studio').dataset.rail==='expanded'&&document.querySelector('#navigation').hasAttribute('data-lg-optics'));

   await page.setViewportSize({width:900,height:640});
   await page.locator('#pages [data-view="display"]').click();
   await page.locator('#surface[data-view-ready=display]').waitFor();
   const geometry=()=>page.evaluate(()=>{
     const sc=document.scrollingElement, cs=getComputedStyle;
     return {w:innerWidth-sc.clientWidth, h:sc.clientHeight, height:sc.scrollHeight, y:sc.scrollTop,
       width:cs(sc,'::-webkit-scrollbar').width,
       color:cs(sc,'::-webkit-scrollbar-thumb').backgroundColor,
       round:cs(sc,'::-webkit-scrollbar-thumb').borderTopLeftRadius};
   });
   let baseline;
   for(const mode of ['light','dark']){
     await page.emulateMedia({colorScheme:mode});
     await page.waitForFunction(m=>document.documentElement.dataset.colorMode===m,mode);
     await page.evaluate(()=>window.scrollTo(0,0));
     const start=await geometry();
     assert.equal(start.width,'12px');
     assert(parseFloat(start.round)>6);
     assert(start.h+140<start.height&&start.w===12,JSON.stringify(start));
     if(baseline)assert.notEqual(start.color,baseline);
     baseline=start.color;
     await page.mouse.move(720,480);await page.mouse.wheel(0,380);
     await page.waitForFunction(()=>document.scrollingElement.scrollTop>120);
     await page.evaluate(()=>window.scrollTo(0,0));
     await page.keyboard.press('PageDown');
     await page.waitForFunction(()=>document.scrollingElement.scrollTop>120);
     await page.evaluate(()=>window.scrollTo(0,0));
     const grip=Math.min(95,Math.floor(start.h*start.h/start.height/2));
     await page.mouse.move(895,grip);await page.mouse.down();
     await page.mouse.move(895,grip+110,{steps:12});await page.mouse.up();
     await page.waitForFunction(()=>document.scrollingElement.scrollTop>120);
     console.log(mode,await geometry());
     await page.screenshot({path:path.join(dir,mode+'-thumb.png')});
   }
   await page.emulateMedia({forcedColors:'active'});
   assert.notEqual((await geometry()).width,'12px','high contrast still used the experimental thumb');
   assert.deepEqual(errs,[]);
   console.log('PASS · native window scrollbar thumb, wheel/keyboard/drag and high contrast',dir);
 }finally{await browser?.close();processUnderTest.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});

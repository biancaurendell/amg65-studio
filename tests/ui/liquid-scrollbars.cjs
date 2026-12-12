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
   page.setDefaultTimeout(7000);
   const errs=[];page.on('pageerror',e=>errs.push(e.message));
   await page.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url()),f=u.pathname==='/'?'index.html':u.pathname.slice(1);
     if(u.origin!==origin||(req.method()!=='GET'&&u.pathname!=='/api/sidebar-mode'))return r.abort();
     if(!ui||!/^[-.\w]+\.(js|css|html)$/.test(f)||!fs.existsSync(path.join(ui,f)))return r.continue();
     return r.fulfill({path:path.join(ui,f),contentType:{js:'text/javascript',css:'text/css',html:'text/html'}[f.split('.').pop()]});
   });
   await page.addInitScript(()=>{window.__amg65NativeCaption=true;window.ipc={postMessage(){}}});
   await page.emulateMedia({colorScheme:'light'});
   await page.goto(origin+'/');
   await page.locator('#surface[data-view-ready=devices]').waitFor();
   await page.locator('#menuToggle').click();

   await page.waitForFunction(()=>document.querySelector('#studio').dataset.rail==='expanded'&&document.querySelector('#navigation').hasAttribute('data-lg-optics'));

   await page.setViewportSize({width:900,height:640});
   await page.locator('#pages [data-view="display"]').click();
   await page.locator('#surface[data-view-ready=display]').waitFor();
   const rail=page.locator('#lg-page-scroll');
   const geometry=()=>page.evaluate(()=>{
     const sc=document.scrollingElement, rail=document.querySelector('#lg-page-scroll');
     const pill=rail.firstElementChild, css=getComputedStyle(pill,'::before');
     const rect=pill.getBoundingClientRect(), editor=document.querySelector('#workspace');
     return {rootW:getComputedStyle(sc,'::-webkit-scrollbar').width,bodyW:getComputedStyle(document.body,'::-webkit-scrollbar').width,gutter:innerWidth-sc.clientWidth, extraX:sc.scrollWidth-sc.clientWidth,
       h:sc.clientHeight, height:sc.scrollHeight, y:sc.scrollTop, base:sc.tagName,
       x:rect.x+rect.width/2, top:rect.top, bottom:rect.bottom, width:parseFloat(css.width),
       railHeight:rail.clientHeight, railTop:rail.getBoundingClientRect().y,
       inset:innerWidth-rect.right, thumb:rect.height, opacity:parseFloat(css.opacity),
       visible:rail.checkVisibility({visibilityProperty:true}),
       color:css.backgroundColor, round:css.borderTopLeftRadius,
       rail:getComputedStyle(rail).backgroundColor,
       value:Number(rail.getAttribute('aria-valuenow')),
       nested:getComputedStyle(editor,'::-webkit-scrollbar').width,
       resize:document.elementFromPoint(innerWidth-1,innerHeight/2)?.dataset.edge};
   });
   const reset=async()=>{
     await page.mouse.move(430,300);
     await rail.evaluate(el=>el.blur());
     await page.evaluate(()=>window.scrollTo(0,0));
     await page.waitForFunction(()=>!scrollY && !document.querySelector('#lg-page-scroll').hasAttribute('data-lg-scrolling'));
     await page.waitForTimeout(220);
   };
   await rail.waitFor();
   let baseline;
   for(const mode of ['light','dark']){
     await page.emulateMedia({colorScheme:mode});
     await page.waitForFunction(m=>document.documentElement.dataset.colorMode===m,mode);
     await reset();
     const start=await geometry();
     console.log(mode,'idle',start,dir);
     assert.equal(start.base,'HTML');
     assert.equal(start.gutter,0,'separate viewport stripe');
     assert.equal(start.extraX,0);
     assert.equal(start.resize,'e','drag grip must leave the native resize zone untouched');
     assert.equal(start.inset,4);
     assert.equal(start.nested,'10px');
     assert.equal(start.rail,'rgba(0, 0, 0, 0)');
     assert(start.width<=3 && start.opacity<.4 && parseFloat(start.round)>6);
     assert(start.h+140<start.height&&start.railTop>60&&start.bottom<start.h-45);
     if(baseline)assert.notEqual(start.color,baseline);
     baseline=start.color;
     await page.screenshot({path:path.join(dir,mode+'-idle.png')});
     await page.mouse.move(720,480);await page.mouse.wheel(0,380);
     await page.waitForFunction(()=>document.scrollingElement.scrollTop>120);
     await page.waitForTimeout(220);
     const wheel=await geometry();
     assert(wheel.opacity>.55 && wheel.width>start.width && wheel.value>0 && wheel.top>start.top);
     await page.screenshot({path:path.join(dir,mode+'-scroll.png')});
     await page.evaluate(()=>window.scrollTo(0,0));
     await page.keyboard.press('PageDown');
     await page.waitForFunction(()=>document.scrollingElement.scrollTop>120);
     await page.waitForTimeout(350); // Allow the native PageDown animation to settle.
     await reset();
     const grip=start.top+start.thumb/2;
     await page.mouse.move(start.x,grip);
     await page.waitForTimeout(200);
     const hover=await geometry();
     assert(hover.width>=6&&hover.opacity>.8);
     await page.screenshot({path:path.join(dir,mode+'-hover.png')});
     await page.mouse.down();
     await page.mouse.move(start.x-100,grip+120,{steps:12});
     await page.mouse.up();
     await page.waitForFunction(()=>document.scrollingElement.scrollTop>120);
     assert.equal(await rail.getAttribute('data-dragging'),null);
     await rail.focus();
     await page.keyboard.press('End');
     await page.waitForFunction(()=>Math.abs(document.scrollingElement.scrollHeight-innerHeight-scrollY)<2);
     await page.waitForFunction(()=>document.querySelector('#lg-page-scroll').getAttribute('aria-valuenow')==='100');
     const last=await geometry();
     assert(Math.abs(last.bottom-last.railTop-last.railHeight)<2);
     await page.keyboard.press('Home');
     await page.waitForFunction(()=>scrollY===0);
     await page.mouse.click(start.x,start.bottom+60);
     await page.waitForFunction(()=>scrollY>100);
     assert.equal((await geometry()).extraX,0);
   }
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await rail.evaluate(e=>getComputedStyle(e.firstElementChild,'::before').transitionDuration),'0s');
   await page.evaluate(()=>window.amg65CaptionSync(true));
   assert.equal((await geometry()).inset,0);
   await page.evaluate(()=>window.amg65CaptionSync(false));
   await page.setViewportSize({width:1440,height:940});
   await page.locator('#pages [data-view="devices"]').click();
   await page.locator('#surface[data-view-ready=devices]').waitFor();
   await page.waitForFunction(()=>document.scrollingElement.scrollHeight<=innerHeight+1);
   await rail.waitFor({state:'hidden'});
   await page.setViewportSize({width:900,height:640});
   await page.locator('#pages [data-view="display"]').click();
   await page.locator('#surface[data-view-ready=display]').waitFor();
   await rail.waitFor();
   assert.equal((await geometry()).extraX,0);
   const nested=await page.evaluate(()=>{
     const list=document.querySelector('#commandList');
     const track=getComputedStyle(list,'::-webkit-scrollbar-track');
     const pill=getComputedStyle(list,'::-webkit-scrollbar-thumb');
     return {track:track.backgroundColor, radius:pill.borderRadius, width:getComputedStyle(list,'::-webkit-scrollbar').width};
   });
   assert.deepEqual(nested,{track:'rgba(0, 0, 0, 0)',radius:'999px',width:'10px'});
   await page.emulateMedia({forcedColors:'active'});
   await rail.waitFor({state:'hidden'});
   const native=await geometry();
   assert(native.gutter>0&&native.extraX===0,JSON.stringify(native));
   assert.equal(await page.evaluate(()=>getComputedStyle(document.scrollingElement).scrollbarWidth),'auto');
   await page.emulateMedia({forcedColors:'none'});
   await rail.waitFor();
   assert.equal((await geometry()).gutter,0);
   await page.evaluate(()=>document.documentElement.removeAttribute('data-lg-overlay'));
   assert.equal((await geometry()).gutter,10,'CSS-only fallback missing');
   assert.deepEqual(errs,[]);
   console.log('PASS · glass scrollbar, native resize, wheel, keyboard, drag, viewport, inner lists and high contrast',dir);
 }finally{await browser?.close();processUnderTest.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});

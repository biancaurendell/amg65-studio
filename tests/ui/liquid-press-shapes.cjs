'use strict';
// node tests/ui/liquid-press-shapes.cjs <demo exe> [static ui override]
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),
  net=require('node:net'),os=require('node:os'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const [exe,ui]=process.argv.slice(2);
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'AMG65-PressShape-'));
 const port=await new Promise(resolve=>{
   const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))});
 });
 const origin='http://127.0.0.1:'+port;
 const child=spawn(exe,['--demo','--headless','--port',String(port)],{windowsHide:true,stdio:'ignore',
   env:{...process.env,HALCYON_HOME:path.join(dir,'profile'),HALCYON_NO_OPEN:'1'}});
 let browser;
 try {
   let ok=false;
   for(let i=0;i<70&&!ok;i++){
     try {ok=(await (await fetch(origin+'/api/devices',{headers:{'X-Halcyon':'1'}})).json()).demo===true}catch{}
     if(!ok)await new Promise(r=>setTimeout(r,70));
   }
   assert.equal(ok,true,'isolated demo only');
   browser=await chromium.launch({headless:true,executablePath:process.env.PW_BROWSER||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      args:['--disable-background-networking','--disable-sync','--no-first-run']});
   const ctx=await browser.newContext({viewport:{width:1280,height:850},hasTouch:true});
   const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page),errors=[];
   page.setDefaultTimeout(6000);
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url()),f=u.pathname==='/'?'index.html':u.pathname.slice(1);
     if(u.origin!==origin||(req.method()!=='GET'&&u.pathname!=='/api/sidebar-mode'))return r.abort();
     if(!ui||!/^[-.\w]+\.(js|css|html)$/.test(f)||!fs.existsSync(path.join(ui,f)))return r.continue();
     return r.fulfill({path:path.join(ui,f),contentType:{js:'text/javascript',css:'text/css',html:'text/html'}[f.split('.').pop()]});
   });
   await page.goto(origin+'/');
   const board=page.locator('.dl-home .dl-mat[role=button]').first();
   const waitForScreen=k=>page.locator('#surface[data-view-ready='+k+']').waitFor();
   await waitForScreen('devices');
   const geometry=async loc=>{
     await loc.scrollIntoViewIfNeeded();
     const b=await loc.boundingBox();
     assert(b&&b.width>12&&b.height>8);
     return {x:Math.round(b.x+Math.max(8,b.width*.28)),y:Math.round(b.y+b.height*.55)};
   };
   async function touchHold(loc){
     const q=await geometry(loc);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[q]});
     await page.waitForFunction(({p})=>{const e=document.elementFromPoint(p.x,p.y);return e?.closest('.lg-press')!=null;},{p:q});
   }
   const cancelTouch=async()=>{await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.waitForFunction(()=>!document.querySelector('.lg-press'))};
   const after=loc=>loc.evaluate(e=>{const s=getComputedStyle(e,'::after');return {radius:s.borderTopLeftRadius,clip:s.clipPath,name:s.animationName,content:s.content}});
   for(const mode of ['light','dark']){
     await page.emulateMedia({colorScheme:mode});
     await page.waitForFunction(m=>document.documentElement.dataset.colorMode===m,mode);
     for(const sel of ['[data-configure]','[data-customize-matrix]','.dl-look']){
       const button=page.locator(sel).first();
       await touchHold(button);
       const rim=await after(button);
       assert.equal(rim.radius,'999px',mode+' '+sel);
       assert.match(rim.clip,/round 999px/,mode+' '+sel);
       await cancelTouch();
     }
     await touchHold(board);
     await page.waitForFunction(()=>getComputedStyle(document.querySelector('.dl-home .dl-mat .dl-housing')).filter.includes('drop-shadow'));
     const pulse=await board.evaluate(e=>{
       const s=getComputedStyle(e),housing=e.querySelector('.dl-housing');
       return {wrapper:s.boxShadow,animated:s.animationName,tap:s.webkitTapHighlightColor,edge:getComputedStyle(housing).animationName};
     });
     assert.equal((await after(board)).content,'none');
     assert.equal(pulse.wrapper,'none');assert.equal(pulse.animated,'none');
     assert.equal(pulse.edge,'lg-board-contact');assert.equal(pulse.tap,'rgba(0, 0, 0, 0)');
     await cancelTouch();
     await page.keyboard.press('Tab');
     await board.focus();
     const focus=await board.evaluate(e=>{
       const housing=e.querySelector('.dl-housing'),strip=housing.querySelector('.dl-strip');
       return {wrap:getComputedStyle(e).outlineStyle,housing:getComputedStyle(housing).outlineStyle,case:getComputedStyle(housing,'::before').outlineStyle,display:getComputedStyle(strip).outlineStyle};
     });
     assert.deepEqual(focus,{wrap:'none',housing:'none',case:'solid',display:'solid'});
     console.log(mode, 'pill on three controls, only the board silhouette lit and focused');
   }
   await page.locator('#themeTrigger').click();
   const selected=page.locator('#themeList [role=option][aria-selected=true]').first();
   const before=await after(selected);
   await touchHold(selected);
   assert.deepEqual(await after(selected),before,'selected check mark is not repurposed');
   await cancelTouch();
   await page.keyboard.press('Escape');
   await page.locator('#pages [data-view=keys]').click();
   await waitForScreen('keys');
   const key=page.locator('.km-cap[data-key-index]').first();
   await touchHold(key);
   assert.equal(await key.getAttribute('data-lg-motion-kind'),'key');
   assert.equal((await after(key)).clip,'none','keycap marker is not covered by the pill glow');
   await cancelTouch();
   assert.deepEqual(errors,[]);
   console.log('PASS: real touch, light/dark capsule halos, board focus contours, keycaps, theme check');
 }finally{await browser?.close();child.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});


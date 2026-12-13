'use strict';
// Windows: node tests/ui/demo.cjs <path-to-AMG65-Studio.exe>
// Prereq: Playwright via local dependency or NODE_PATH, plus Edge or PW_BROWSER.
// Launches its OWN demo with a new home; never accepts a URL, real keyboard or existing profile.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const exe = path.resolve(process.argv[2] || path.join(ROOT, 'target', 'release', 'amg65-studio.exe'));
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'AMG65-Studio-review-'));
const home = path.join(folder, 'demo-home');
const id = 'leobog-amg65', ep = '/api/devices/' + id;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const pass = [], failures = [], errors = [], writes = [], blocked = [];
let server, browser, page, base, offline = false;
const check = async (name, fn) => {
  try {await fn(); pass.push(name); console.log('PASS', name);}
  catch(e) {
    failures.push([name,String(e).slice(0,750)]);
    console.log('FAIL', name, String(e).slice(0,480));
    if(page) await page.screenshot({path:path.join(folder,'failure-'+failures.length+'.png')}).catch(()=>{});
  }
};
async function get(p) {
  const r=await fetch(base+p, {headers:{'X-Halcyon':'1'},signal:AbortSignal.timeout(3000)});
  assert(r.ok,p+' HTTP '+r.status);return r.json();
}
async function waitUntil(fn, ms=6000) {
  const end = Date.now()+ms;
  while(Date.now()<end){if(await fn())return;await sleep(100);}
  throw Error('Timed out: '+fn.toString().slice(0,150));
}
async function start() {
  assert(fs.statSync(exe).isFile());
  fs.mkdirSync(path.join(home,'devices'), {recursive:true});
  const other=JSON.parse(fs.readFileSync(path.join(ROOT,'devices',id+'.json'),'utf8'));
  other.id='zz-studio-test'; other.name='Isolated demo fixture'; 
  fs.writeFileSync(path.join(home,'devices',other.id+'.json'), JSON.stringify(other));
  const port=await new Promise((res,rej)=>{
    const s=net.createServer();s.on('error',rej);
    s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>res(p));});
  });
  base='http://127.0.0.1:'+port;
  server=spawn(exe,['--demo','--headless','--port',String(port)],{windowsHide:true,stdio:'ignore',
    env:{...process.env,HALCYON_NO_OPEN:'1',HALCYON_HOME:home,AMG65_HOME:home,AMG65_STUDIO_HOME:home}});
  let info;
  await waitUntil(async()=>{try{info=await get('/api/devices');return true}catch{return false}});
  assert.equal(info.demo,true,'No demo flag; refusing all tests');
  assert(info.devices.some(d=>d.id===id),'Missing AMG65');
  assert(info.devices.some(d=>d.id===other.id),'Isolated test home is not in use');
  assert.equal(server.exitCode,null,'Demo process exited');
  console.log('Demo verified',info.devices.map(d=>d.id+':'+d.connected),folder);
  browser=await chromium.launch({headless:true,chromiumSandbox:true,
    executablePath: process.env.PW_BROWSER || (process.platform==='win32'?String.raw`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`:undefined),
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--no-first-run']});
  page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(4200);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.dismiss());
  await page.addInitScript(()=>{
    window.__copied=[];
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copied.push(text)}}});
  });
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url()),p=u.pathname;
    if(u.origin!==base||server.exitCode!==null){blocked.push(p);return route.abort();}
    if(process.env.STUDIO_HISTORY_ONLY==='1'&&process.env.STUDIO_TEST_DISPLAY_SOURCE==='1'&&p==='/display-settings.js'){
      return route.fulfill({path:path.join(ROOT,'ui','display-settings.js'),contentType:'text/javascript'});
    }
    if(offline && p===ep+'/status')return route.fulfill({json:{ok:true,connection:null,linked:false,busy:false,error:'offline'}});
    if(req.method()!=='GET'){
      if(offline||!p.startsWith('/api/')||req.method()!=='POST'||p.includes('open-user-folder')){
        blocked.push(p);return route.abort();
      }
      assert.equal(req.headers()['x-halcyon'],'1');
      writes.push(p);
    }
    return route.continue();
  });
  await page.goto(base+'/');
  await page.evaluate(()=>document.fonts.ready);
}
const el=selector=>page.locator(selector).first(), click=selector=>el(selector).click();
async function selectAppearance(value){
  await click('#themeTrigger');
  await click('#themeList [data-value="'+value+'"]');
}

async function nav(view){
  if(await el('#surface[data-view-ready="'+view+'"]').isVisible())return;
  if(view==='devices')await click('#homeShortcut');
  else {
    if(!await el('#pages [data-view="'+view+'"]').isVisible())await click('#menuToggle');
    await click('#pages [data-view="'+view+'"]');
  }
  await el('#surface[data-view-ready="'+view+'"]').waitFor({state:'visible'});
  await page.waitForTimeout(140);
}
const shot = async name=>page.screenshot({path:path.join(folder,name+'.png'), animations:'disabled'});
async function post(route,action){
  assert.equal(server.exitCode,null);
  assert.equal((await get('/api/devices')).demo,true);
  const [res]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===ep+'/'+route,{timeout:5000}), action()]);
  const body=await res.json();
  assert(res.ok()&&body.ok===true,route+' rejected '+JSON.stringify(body).slice(0,200));
  return res.request().postDataJSON();
}
const config=async()=> (await get(ep)).config;
const views=['lighting','keys','macros','display','settings','devices','ai'];
async function run(){
  await start();

  if(process.env.STUDIO_POSTER_ONLY==='1'){
    const lab=require('./lab.cjs');
    const focused=(name,fn)=>name.startsWith('home art')?check(name,fn):Promise.resolve();
    await lab('caps',{page,ep,writes,el,nav,shot,get,post,click,selectAppearance,config,check:focused,waitUntil,assert});
    return;
  }
  if(process.env.STUDIO_HISTORY_ONLY==='1'){
    const workspace=require('./workspace.cjs');
    await workspace('media',{page,el,nav,get,writes,waitUntil,check,assert,click,shot,post,ep,selectAppearance});
    await check('upload history thumbnails load both previews without writing',async()=>{
      for(const k of ['matrix','lcd']){
        await post('display',()=>click('#ds-upload-'+k));
        await waitUntil(async()=>{const job=await get(ep+'/display/job');return job.state==='done'&&!job.error&&job.target===k},12000);
      }
      await page.reload();await el('#surface[data-view-ready=display]').waitFor();
      for(const k of ['matrix','lcd'])await el('#ds-recall-'+k).waitFor();
      const before=writes.length;
      await click('#ds-recall-matrix');
      await waitUntil(async()=>await el('#ds-matrix').getAttribute('data-source')==='session');
      await el('#ds-recall-lcd').press('Enter');
      await waitUntil(async()=>await el('#ds-screen').getAttribute('data-source')==='draft'&&
        await el('#ds-upload-lcd').getAttribute('data-ready')==='yes');
      assert(writes.slice(before).every(path=>path===ep+'/media'));
      assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
      await shot('history-recalled');
    });
    return;
  }

  await check('embedded UI matches new source',async()=>{
    const ui=path.join(ROOT,'ui');
    for(const f of fs.readdirSync(ui).filter(f=>/\.(css|js|html|mjs|png|svg|gif|webp)$/i.test(f))){
      const res=await fetch(base+'/'+(f==='index.html'?'':f));assert(res.ok,f+' not embedded');
      assert(Buffer.from(await res.arrayBuffer()).equals(fs.readFileSync(path.join(ui,f))),'Stale UI: '+f);
      const prev=path.resolve(ROOT,'../Halcyon-zh-CN/ui',f);
      if(fs.existsSync(prev))assert(!fs.readFileSync(prev).equals(fs.readFileSync(path.join(ui,f))),'old asset: '+f);
    }
    const fonts=await page.evaluate(async()=>{
      const stacks=[['600 16px Manrope','AMG65'],['600 16px "AMG Studio Han"','\u952e\u76d8']];
      return Promise.all(stacks.map(async args=>(await document.fonts.load(...args)).map(f=>[f.family,f.status])));
    });
    console.log('Font loads',fonts);assert(fonts.every(fs=>fs.some(f=>f[1]==='loaded')));
    assert.equal(await page.locator('#surface').count(),1);
    assert.equal(await page.locator('#gate,#kbKeys,#keysSave,#kbDisplay').count(),0);
  });

  await check('device-first home with working configure and settings',async()=>{
    await el('#surface[data-view-ready="devices"]').waitFor({state:'visible'});
    assert.equal((await get('/api/theme')).theme,'default');
    await page.waitForTimeout(340);
    const metrics=await page.evaluate(()=>{
      const box=q=>document.querySelector(q).getBoundingClientRect();
      const body=box('.dl-home .dl-housing'), lcd=box('.dl-home .dl-lcd-face'), sw=box('.dl-home .dl-mode-switch');
      const cfg=box('[data-configure]');
      const size=q=>parseFloat(getComputedStyle(document.querySelector(q)).fontSize);
      return {hero:[body.width,body.height],center:(body.x+body.width/2)/innerWidth,
        lcd:lcd.width/lcd.height,keys:document.querySelectorAll('.dl-home .dl-key').length,
        action:[cfg.top,cfg.bottom,size('[data-configure]')],switchGap:sw.x-box('.dl-home .dl-strip').right,
        art:document.querySelectorAll('.aemeath-ribbon,.ae-ticket,.dl-knob').length};
    });
    console.log('Home geometry',metrics);
    assert(Math.abs(metrics.center-.5)<.09,'hero is off-centre');
    assert(metrics.hero[0]>580);assert.equal(metrics.keys,67);assert.equal(metrics.art,0);
    assert(metrics.action[2]>=12&&metrics.action[0]>0&&metrics.action[1]<=900,'Configure hidden or tiny');
    assert(metrics.switchGap>=0);assert(Math.abs(metrics.lcd-16/9)<.035);
    await shot('studio-home');
    await click('.dl-home .dl-mat');await el('#surface[data-view-ready="lighting"]').waitFor();
    await click('#homeShortcut');await el('#surface[data-view-ready="devices"]').waitFor();
    await click('[data-configure]');await el('#surface[data-view-ready="lighting"]').waitFor();
    await page.waitForTimeout(250);await shot('studio-lighting');
    await click('#settingsShortcut');await el('#surface[data-view-ready="settings"]').waitFor();
    await click('#homeShortcut');await el('#surface[data-view-ready="devices"]').waitFor();
    await click('[data-layout="list"]');await page.waitForTimeout(180);await shot('studio-list');
    await click('[data-layout="grid"]');await el('.dl-home .dl-mat').waitFor();
    await click('#menuToggle');await el('#studio[data-rail=expanded] #pages [data-view="display"] span').waitFor();
    await page.waitForFunction(()=>document.querySelector('#menuToggle').getAttribute('aria-busy')!=='true');
    await click('#menuToggle');await el('#studio[data-rail=collapsed]').waitFor();
    assert(await el('#pages [data-view="display"] span').isHidden());
    assert(!writes.some(p=>p.startsWith('/api/devices/')));
  });
  const live=stage=>require('./live.cjs')(stage,{page,folder,base,browser,server,get,ep,el,writes,shot,nav,click,selectAppearance,assert,waitUntil,check});
  const workspace=stage=>require('./workspace.cjs')(stage,{page,el,nav,get,writes,waitUntil,check,assert,click,shot,post,ep,selectAppearance});
  await workspace('intro');
  await live('start');
  const lab=stage=>require('./lab.cjs')(stage,{page,ep,writes,el,nav,shot,get,post,click,selectAppearance,config,check,waitUntil,assert});
  await lab('caps');
  await workspace('caps');
  await check('device selection and isolation',async()=>{
    await nav('lighting');
    await el('#devicePicker').selectOption('zz-studio-test');await page.waitForTimeout(300);
    assert.equal(await el('#devicePicker').inputValue(),'zz-studio-test');
    await el('#devicePicker').selectOption(id);
    await waitUntil(async()=>await el('#devicePicker').inputValue()===id);
    await page.waitForTimeout(300);
    assert(!writes.some(p=>p.includes('/devices/')),'device selection wrote hardware config');
  });
  await check('7 views / 3 desktop sizes',async()=>{
    for(const [width,height] of [[1440,900],[1280,800],[900,640]]){
      await page.setViewportSize({width,height});
      for(const v of views){
        await nav(v);
        const metrics=await page.evaluate(()=>({width:document.documentElement.scrollWidth,
          heading:document.querySelector('#surface').innerText.trim().slice(0,35),
          duplicateIds:[...document.querySelectorAll('[id]')].map(e=>e.id).filter((k,i,a)=>a.indexOf(k)!==i)}));
        assert(metrics.heading,v+' blank');assert(metrics.width<=width+2,v+' has horizontal overflow');
        assert.deepEqual(metrics.duplicateIds,[],v+' duplicate IDs');
        if(width===1440||width===900)await shot(v+'-'+width);
      }
    }
  });
  await page.setViewportSize({width:1440,height:900});
  await check('command palette keyboard focus and Escape',async()=>{
    await nav('lighting');await page.keyboard.press('Control+k');
    await el('#commands').waitFor({state:'visible'});
    for(const key of ['Tab','Shift+Tab','Tab']){
      await page.keyboard.press(key);
      assert(await page.evaluate(()=>document.querySelector('#commands').contains(document.activeElement)),'focus escaped');
    }
    await page.keyboard.press('Escape');await el('#commands').waitFor({state:'hidden'});
  });
  await check('language switch',async()=>{
    await el('#lang').selectOption('en');
    await waitUntil(async()=>await el('#lang').inputValue()==='en');
    await page.waitForTimeout(250);
    assert.match(await el('#pages [data-view="lighting"]').getAttribute('aria-label'),/light/i);
    await el('#lang').selectOption('zh-CN');await page.waitForTimeout(250);
  });
  await check('custom appearance menu: dark, keyboard and pointer',async()=>{
    await nav('devices');
    const trigger=el('#themeTrigger'), menu=el('#themeList'), before=writes.length;
    await trigger.focus();await trigger.press('Enter');
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    assert(await menu.isVisible());
    assert.equal(await page.locator('#themeList [role=option]').count(),2);
    const bg=await menu.evaluate(e=>getComputedStyle(e).backgroundColor);
    assert(Math.max(...bg.match(/\d+/g).slice(0,3).map(Number))<85,'picker background unexpectedly light');
    await trigger.press('End');await trigger.press('Enter');
    await waitUntil(async()=>(await get('/api/theme')).theme==='aemeath');
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='aemeath');
    await click('#themeTrigger');await menu.waitFor({state:'visible'});
    assert.equal(await el('#themeList [data-value="aemeath"]').getAttribute('aria-selected'),'true');
    await shot('refined-appearance-open');
    await trigger.press('Home');await trigger.press('Escape');
    assert.equal(await trigger.getAttribute('aria-expanded'),'false');
    assert.equal((await get('/api/theme')).theme,'aemeath');
    await selectAppearance('default');
    await waitUntil(async()=>(await get('/api/theme')).theme==='default');
    assert.deepEqual(writes.slice(before),['/api/theme','/api/theme']);
    await shot('refined-home');
  });

  await check('Aemeath theme local selection, reload and revert',async()=>{
    await page.setViewportSize({width:1280,height:860});
    await nav('lighting');
    const before=writes.length;
    await selectAppearance('aemeath');
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='aemeath');
    await waitUntil(async()=>(await get('/api/theme')).theme==='aemeath');
    await page.reload();await el('#surface[data-view-ready="lighting"]').waitFor({state:'visible'});
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'aemeath');
    await page.waitForTimeout(300);
    await shot('aemeath-1280');
    assert.equal(await page.locator('.aemeath-ribbon,.ae-title,.ae-ticket,[data-aemeath]').count(),0);
    await selectAppearance('default');
    await page.waitForFunction(()=>document.documentElement.dataset.theme!=='aemeath');
    await waitUntil(async()=>(await get('/api/theme')).theme==='default');
    assert.deepEqual(writes.slice(before),['/api/theme','/api/theme']);
    await page.setViewportSize({width:1440,height:900});
  });

  await check('home artwork stays out of lighting and matrix shortcuts',async()=>{
    await page.setViewportSize({width:1440,height:900});
    await nav('lighting');
    const before=writes.length;
    await selectAppearance('aemeath');
    await waitUntil(async()=>(await get('/api/theme')).theme==='aemeath');
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='aemeath');
    assert.equal(await page.locator('.aemeath-ribbon,.ae-ticket,[data-aemeath-feature]:visible').count(),0);
    assert(!(await page.locator('body').innerText()).includes('\u540c\u6b65\u957f\u822a'));
    await page.evaluate(()=>Promise.all(Array.from(document.images).filter(i=>i.clientWidth>0).map(i=>i.decode())));
    const strip=el('canvas.dl-matrix');
    const sample=async c=>c.evaluate(canvas=>{
      const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
      const cells=[];for(let y=0;y<5;y++)for(let x=0;x<63;x++){
        const p=ctx.getImageData(Math.floor((x+.5)*w/63),Math.floor((y+.5)*h/5),1,1).data;
        cells.push(p[0]+p[1]*256+p[2]*65536);
      }
      return cells;
    });
    assert.deepEqual(await strip.evaluate(e=>[e.width,e.height]),[756,60]);
    const first=await sample(strip);assert(new Set(first).size>=2,'blank home matrix');

    for(const from of ['lighting','devices']){
      await nav(from);await click('[data-customize-matrix]');
      await el('#surface[data-view-ready="display"]').waitFor({state:'visible'});
      assert(await el('#ds-matrix').isVisible());
    }
    const signatures=[];
    for(const key of ['prism','twins']){
      await el('#ds-style').selectOption(key);await click('#ds-generate');await page.waitForTimeout(180);
      assert.match(await el('#ds-count').innerText(),/\/\s*64\b/);
      await el('#ds-scrub').fill('15');await page.waitForTimeout(70);
      const current=await sample(el('#ds-matrix'));assert(new Set(current).size>1,key+' empty');
      signatures.push(current);
      await page.evaluate(()=>window.scrollTo(0,0));
      await el('#notification').waitFor({state:'hidden',timeout:7000});
      await shot('workbench-'+key);
    }
    assert.notDeepEqual(signatures[0],signatures[1],'Duplicate pixel designs');
    assert.deepEqual(writes.slice(before),['/api/theme'],'Preview initiated a device write');
  });
  await check('matrix GIF decode, frame correspondence, fit and trim',async()=>{
    await nav('devices');await nav('display');const before=writes.length;
    const source=process.env.STUDIO_MATRIX_GIF;
    const synthetic=Buffer.from('47494638396102000100800000000000f460ad21f904000a0000002c0000000002000100000202440a0021f904000a0000002c00000000020001000002020c0a003b','hex');
    const buffer=source?fs.readFileSync(source):synthetic;
    assert.equal(buffer.subarray(0,3).toString(),'GIF');
    const file={name:'matrix-fixture.gif',mimeType:'image/gif',buffer};
    const load=async action=>{
      const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===ep+'/media'&&new URL(r.url()).searchParams.get('target')==='matrix',{timeout:18000}),action()]);
      const decoded=await r.json();
      assert(r.ok()&&decoded.ok,decoded.error||'media rejected');
      const raw=Buffer.from(decoded.pixels,'base64');
      assert.equal(raw.length,63*5*3*decoded.frames);assert.equal(new Set(Array.from({length:decoded.frames},(_,i)=>raw.subarray(i*945,(i+1)*945).toString('hex'))).size>1,true,'GIF collapsed to still');
      assert(decoded.frames>1&&decoded.frames<=260);
      await waitUntil(async()=>Number(await el('#ds-scrub').getAttribute('max'))===decoded.frames);
      await page.waitForTimeout(180);
      const i=Math.min(5,decoded.frames);
      await el('#ds-scrub').fill('1');await el('#ds-scrub').fill(String(i));
      await page.waitForTimeout(100);
      const rgb=await el('#ds-matrix').evaluate(c=>{
        const g=c.getContext('2d'),out=[];
        for(let row=0;row<5;row++)for(let col=0;col<63;col++){
          out.push(...g.getImageData(Math.floor(c.width*(col+.5)/63),Math.floor(c.height*(row+.5)/5),1,1).data.slice(0,3));
        }
        return out;
      });
      let lit=0;const offset=(i-1)*945;
      for(let j=0;j<945;j+=3){
        const expected=raw.subarray(offset+j,offset+j+3);
        if(!expected.some(x=>x!==0))continue;
        lit++;assert.deepEqual(rgb.slice(j,j+3),[...expected],'pixel changed at '+(j/3));
      }
      assert(lit>0,'No visible pixels in sample');
      return decoded;
    };
    await el('#ds-matrix-fit').selectOption('cover');const initial='cover';
    const a=await load(()=>el('#ds-matrix-input').setInputFiles(file));
    await page.evaluate(()=>window.scrollTo(0,0));await shot('owner-gif-cover');
    const opposite=initial==='cover'?'contain':'cover';
    const b=await load(()=>el('#ds-matrix-fit').selectOption(opposite));
    await page.evaluate(()=>window.scrollTo(0,0));await shot('owner-gif-contain');
    assert.equal(a.frames,b.frames);
    assert.deepEqual(a.delays,b.delays);
    if(a.delays?.length&&a.delays.every(x=>x===a.delays[0])&&a.delays[0]<=300)assert.equal(Number(await el('#ds-speed').inputValue()),Math.round(a.delays[0]/10));
    if(buffer.readUInt16LE(6)*5!==buffer.readUInt16LE(8)*63)assert(a.pixels!==b.pixels,'fit did not recompute pixels');
    console.log('GIF:',buffer.readUInt16LE(6),buffer.readUInt16LE(8),'frames',b.frames,'duration ms',b.duration_ms);
    await el('#ds-in').fill('1');await el('#ds-out').fill(String(b.frames-1));await click('#ds-trim');
    await waitUntil(async()=>Number(await el('#ds-scrub').getAttribute('max'))===b.frames-1);
    await click('#ds-undo');
    await waitUntil(async()=>Number(await el('#ds-scrub').getAttribute('max'))===b.frames);
    assert(writes.slice(before).every(p=>p===ep+'/media'||p==='/api/user-media'),'Import unexpectedly sent device data');
  });
  await check('900px matrix workbench scroll and no clipped navigation',async()=>{
    await page.setViewportSize({width:900,height:640});await nav('display');
    const stats=await page.evaluate(()=>{
      const w=document.scrollingElement;w.scrollTop=0;
      return [w.scrollHeight,w.clientHeight,w.scrollWidth,w.clientWidth];
    });
    assert(stats[0]>stats[1],'Cannot reach lower controls');assert(stats[2]<=stats[3]+2,'Horizontal scrolling needed');
    await el('#ds-clock').scrollIntoViewIfNeeded();
    assert(await page.evaluate(()=>document.scrollingElement.scrollTop>0 && document.querySelector('#ds-clock').getBoundingClientRect().bottom<=innerHeight+1));
    await shot('matrix-bottom-900');
    await page.evaluate(()=>window.scrollTo(0,0));
    await shot('matrix-top-900');
    await selectAppearance('default');await waitUntil(async()=>(await get('/api/theme')).theme==='default');
    await page.setViewportSize({width:1440,height:900});
  });
  if(process.env.STUDIO_MATRIX_PNG)await check('owner PNG: left 63 native columns, no brightness fade',async()=>{
    await nav('devices');await nav('display');const before=writes.length;
    const buffer=fs.readFileSync(process.env.STUDIO_MATRIX_PNG);
    assert.equal(buffer.readUInt32BE(16),1300);assert.equal(buffer.readUInt32BE(20),100);
    const input={name:'strip.png',mimeType:'image/png',buffer};
    // Drafts now survive page changes: detach the previous square GIF before choosing the strip-only fit.
    await click('#ds-clear');const fit=el('#ds-matrix-fit');await fit.selectOption('grid');assert.equal(await fit.inputValue(),'grid');
    const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===ep+'/media'&&new URL(r.url()).searchParams.get('fit')==='grid'&&r.request().postDataBuffer()?.length===buffer.length,{timeout:12000}),el('#ds-matrix-input').setInputFiles(input)]);
    const decoded=await r.json();assert(r.ok()&&decoded.ok,decoded.error||'grid rejected');assert.equal(decoded.frames,1);
    const raw=Buffer.from(decoded.pixels,'base64');assert.equal(raw.length,945);
    const ref=await page.evaluate(async b64=>{
      const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const g=canvas.getContext('2d');g.drawImage(img,0,0);
      const pixels=[];for(let y=0;y<5;y++)for(let x=0;x<63;x++)pixels.push(...g.getImageData(x*20+10,y*20+10,1,1).data.slice(0,3));
      return pixels;
    },buffer.toString('base64'));
    assert.deepEqual([...raw],ref,'Native grid mapping differs from source cell centres');
    await waitUntil(async()=>/\/\s*1\b/.test(await el('#ds-count').innerText()));
    const getLit=async()=>el('#ds-matrix').evaluate(canvas=>{
      const w=canvas.width,h=canvas.height,g=canvas.getContext('2d'),p=[];
      for(let y=0;y<5;y++)for(let x=0;x<63;x++){
        p.push(...g.getImageData(Math.floor((x+.5)*w/63),Math.floor((y+.5)*h/5),1,1).data.slice(0,3));
      }
      return p;
    });
    await page.waitForTimeout(140);const shown=await getLit();
    let lit=0;for(let j=0;j<945;j+=3){
      if(!ref.slice(j,j+3).some(Boolean))continue;
      lit++;assert.deepEqual(shown.slice(j,j+3),ref.slice(j,j+3),'Canvas intensity changed');
    }
    assert(lit>0);await page.waitForTimeout(350);assert.deepEqual(await getLit(),shown,'Still frame changed or faded');
    await page.evaluate(()=>window.scrollTo(0,0));
    await shot('matrix-import-grid');
    assert(writes.slice(before).every(p=>p===ep+'/media'||p==='/api/user-media'));
    console.log('Source centre comparison: 315 matched cells, '+lit+' lit, one still frame.');
  });
  await require('./auto-lighting.cjs')({page,ep,el,click,nav,get,post,waitUntil,check,writes,blocked,config,shot,assert,setOffline:value=>{offline=value}});
  await check('malformed write acknowledgements do not become confirmed lighting',async()=>{
    await nav('lighting');
    const old=(await get(ep+'/display/preview')).lighting;
    const slider=el('[name=brightness]');
    const value=Number(await slider.inputValue())===3?4:3;
    const match='**'+ep+'/lighting';
    for(const bad of [{},{ok:0},{ok:'false'}]){
      const hold=route=>route.request().method()==='POST'?route.fulfill({status:200,json:bad}):route.fallback();
      await page.route(match,hold);
      try{
        const sent=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===ep+'/lighting');
        await slider.evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},String(value));
        await sent;
        await el('[data-retry]').waitFor({state:'visible'});
        assert((await el('[data-failure]').innerText()).trim());
        assert.deepEqual((await get(ep+'/display/preview')).lighting,old,'a missing ack appeared as a successful write');
      }finally{await page.unroute(match,hold);}
    }
    await post('lighting',()=>click('[data-retry]'));
    await waitUntil(async()=>+(await get(ep+'/display/preview')).lighting.settings.brightness===value);
  });
  await check('remap A to F13 then roll back',async()=>{
    const previous=(await config()).keymap;
    await nav('keys');await click('[data-key-index="49"]');
    await el('#km-type').selectOption('key');await el('#km-hid').selectOption('104');await click('#km-stage');
    await shot('keys-edited');
    const q=await post('keymap',()=>click('#km-save'));
    assert.equal(+q.keymap['49'].hid,104);assert.deepEqual((await config()).keymap,q.keymap);
    await click('#km-rollback');
    await post('keymap',()=>click('#km-save'));
    assert.deepEqual((await config()).keymap,previous);
  });
  await check('macro pair edit and save',async()=>{
    await nav('macros');await click('#km-new');await el('#km-name').fill('Studio QA');await click('#km-pair');
    await shot('macros-edited');
    const q=await post('macros',()=>click('#km-save'));
    assert(q.macros.length>0&&q.macros[0].events.length>=2);assert.equal(q.macros[0].name,'Studio QA');
    assert.deepEqual((await config()).macros,q.macros);
  });
  await check('recording releases on navigation',async()=>{
    await nav('macros');await click('#km-rec');await el('#km-capture').focus();
    await page.keyboard.press('a');await page.keyboard.press('Escape');
    assert(await el('#km-capture').isHidden());
    await nav('devices');await page.keyboard.press('Control+k');
    await el('#commands').waitFor({state:'visible'});await page.keyboard.press('Escape');
  });
  await check('matrix generate and simulated upload',async()=>{
    await nav('display');await el('#ds-style').selectOption('flight');await click('#ds-generate');
    assert.equal(await el('#ds-speed').inputValue(),'20');assert.match(await el('#ds-count').innerText(),/63/);
    await shot('display-generated');
    await post('display',()=>click('#ds-upload-matrix'));
    await waitUntil(async()=>{const j=await get(ep+'/display/job');return j.state==='done'&&!j.error&&j.target==='matrix';},12000);
  });
  await check('scrolling text preview, invalid glyph guard and upload',async()=>{
    await nav('display');await el('#ds-text').fill('AMG65');await click('#ds-scroll');
    assert.equal(await el('#ds-speed').inputValue(),'10');assert.match(await el('#ds-count').innerText(),/83/);
    const count=writes.length;
    await el('#ds-text').fill('\u7ee7\u7eed');await click('#ds-scroll');assert.equal(writes.length,count);
    assert.match(await el('#ds-count').innerText(),/83/);assert.match(await el('#ds-result').innerText(),/5|five/i);
    await el('#ds-text').fill('AMG65');await click('#ds-scroll');
    await post('display',()=>click('#ds-write-matrix'));
    await waitUntil(async()=>{const j=await get(ep+'/display/job');return j.state==='done'&&!j.error&&j.target==='matrix';},12000);
    await page.waitForTimeout(350);await shot('scroll-complete');
  });
  await check('LCD import and simulated upload',async()=>{
    await nav('display');
    const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=240;c.height=135;
      const g=c.getContext('2d');g.fillStyle='#0066dd';g.fillRect(0,0,c.width,c.height);g.fillStyle='#fefefe';g.font='bold 34px sans-serif';g.fillText('AMG65',53,80);
      return c.toDataURL().split(',')[1]});
    await el('#ds-lcd-input').setInputFiles({name:'demo.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await post('display',()=>click('#ds-upload-lcd'));
    await waitUntil(async()=>{const j=await get(ep+'/display/job');return j.state==='done'&&!j.error&&j.target==='lcd';},12000);
    await page.waitForTimeout(350);await shot('display-complete');
  });
  await live('end');
  await workspace('media');
  await check('clock sync in demo',async()=>{
    await nav('display');await post('clock',()=>click('#ds-clock'));
  });
  await check('game mode settings write and readback',async()=>{
    await nav('settings');await el('#ds-game_mode').check();await el('#ds-disable_win').check();
    await el('#ds-sleep').selectOption('2');
    const q=await post('settings',()=>click('#ds-save-settings'));
    assert(q.settings.game_mode&&q.settings.disable_win&&+q.settings.sleep===2);
    assert.deepEqual((await config()).settings,q.settings);
    await nav('devices');await nav('settings');assert(await el('#ds-game_mode').isChecked());
  });
  await lab('features');
  await workspace('profiles');
  await check('copy Continue without system clipboard',async()=>{
    await nav('ai');await click('#copyPrompt');
    const got=await page.evaluate(()=>window.__copied);
    assert(got.some(x=>x.includes('\u7ee7\u7eed')),'Continue prompt missing');
    await shot('ai-copied');
  });

  await check('safe empty-state gate, no approval',async()=>{
    const p=await browser.newPage({viewport:{width:1000,height:700},locale:'zh-CN',serviceWorkers:'block'});
    try{
      const forbidden=[];
      await p.route('**/*',route=>{
        const req=route.request(),u=new URL(req.url()),name=u.pathname;
        if(u.origin!==base||req.method()!=='GET'){forbidden.push(name);return route.abort();}
        if(name==='/api/devices')return route.fulfill({json:{devices:[],problems:[],demo:false}});
        if(name==='/api/disclaimer')return route.fulfill({json:{accepted:false}});
        if(name.startsWith('/api/')&&!['/api/language','/api/theme','/api/color-mode','/api/sidebar-mode','/api/wallpaper','/api/keyboard-look'].includes(name)){forbidden.push(name);return route.abort();}
        return route.continue();
      });
      p.setDefaultTimeout(2800);await p.goto(base+'/');
      await p.locator('#consent').waitFor({state:'visible'});
      assert(await p.locator('#accept').isDisabled());
      await p.keyboard.press('Escape');
      await p.waitForTimeout(120);
      assert(await p.locator('#consent').isVisible()||await p.locator('#surface').innerText()==='');
      assert.deepEqual(forbidden,[]);
    }finally{await p.close();}
  });
  await check('no uncaught exceptions, unapproved network or unexpected writes',async()=>{
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    assert.equal(server.exitCode,null);
    assert(!fs.existsSync(path.join(home,'state.json')),'Demo unexpectedly persisted state');
  });
}
(async()=>{
  try{await run();}
  catch(e){console.error(e);failures.push(['launch',String(e)]);}
  finally{
    if(browser)await browser.close().catch(()=>{});
    if(server&&server.exitCode===null)server.kill();
    const report={pass,failures,errors,writes,blocked};
    fs.writeFileSync(path.join(folder,'results.json'),JSON.stringify(report,null,2));
    console.log('Result',pass.length,'passed,',failures.length,'failed; files:',folder);
    process.exitCode=failures.length?1:0;
  }
})();

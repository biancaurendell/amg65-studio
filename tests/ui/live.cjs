'use strict';
// Invoked only by our demo runner. The live-looking page permits GETs only, and its status and receipts are simulated.
module.exports = async function proof(stage,{page,folder,base,browser,server,get,ep,el,writes,shot,nav,click,selectAppearance,assert,waitUntil,check}){

  const footerBounds=async p=>p.evaluate(()=>{
    const $=q=>document.querySelector(q);
    const battery=$('#batteryStatus'),controls=[...document.querySelectorAll('#colorMode [data-mode]')],b=battery.getBoundingClientRect();
    const rect=e=>e.getBoundingClientRect(),hit=e=>{
      const r=rect(e);
      return r.width>3&&r.height>3&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&
        e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    };
    const text=$('#batteryText');
    const overlaps=e=>{const r=rect(e);return r.right>b.x&&r.x<b.right&&r.bottom>b.y&&r.y<b.bottom};
    const under=[...document.querySelectorAll('#themeList:not([hidden]),#pages [data-view],.hub-actions button,#colorMode [data-mode]')].filter(overlaps);
    return {
      body:getComputedStyle(document.body).backgroundColor,top:getComputedStyle($('.hub-bar')).backgroundColor,
      text:text.textContent.trim(),visible:hit(battery),buttons:controls.filter(hit).length,
      right:Math.round(innerWidth-b.right),bottom:Math.round(innerHeight-b.bottom),font:parseFloat(getComputedStyle(text).fontSize),
      hidden:text.clientWidth&&text.scrollWidth>text.clientWidth+1,overlap:under.map(e=>e.id||e.dataset.view||e.dataset.mode),
      width:document.documentElement.scrollWidth
    };
  });
  const footerCheck=async p=>{
    const m=await footerBounds(p);
    assert(m.visible&&m.buttons===3&&m.text&&m.right<100&&m.bottom<60&&m.font>=12&&!m.hidden&&!m.overlap.length&&m.width<=p.viewportSize().width+1,JSON.stringify(m));
    return m;
  };

  const endpoint=ep+'/display/preview';
  const source=target=>el('[data-report='+target+']').getAttribute('data-source');
  const visible=target=>el('[data-report='+target+']').isVisible();
  if(stage==='start'){
  await check('empty session reports no LCD, matrix, lighting or hardware readback',async()=>{
    const p=await get(endpoint);
    assert.equal(p.demo,true);assert.equal(p.readback,false);assert.equal(p.scope,'session');
    for(const k of ['matrix','lcd','boot','lighting'])assert.equal(p[k],null);
    await nav('devices');
    await waitUntil(()=>visible('matrix'));
    for(const k of ['lcd','lighting'])assert(['demo','unknown','bundled_sample'].includes(await source(k)),k);
    assert(!await el('[data-lcd-preview]').isVisible());
    assert((await el('.dl-lcd-face').boundingBox()).width>52,'empty LCD collapsed');
    await nav('display');await el('#ds-report').waitFor();
    for(const k of ['matrix','boot','lcd'])assert(!await el('#ds-last-'+k).isVisible());
    await nav('devices');
  });

  await check('bundled previews: both procedural sources, pause/resume and no keyboard write',async()=>{
    const before=writes.length;
    const supplied=await get('/matrix-sample.json');
    assert.equal(supplied.source,'bundled_sample');assert.equal(supplied.frames,167);
    assert.deepEqual([supplied.width,supplied.height,supplied.interval_ms],[63,5,100]);
    assert.deepEqual([supplied.lcd.frames,supplied.lcd.interval_ms],[37,40]);
    const expected=[...Buffer.from(supplied.pixels,'base64')];assert.equal(expected.length,945*167);
    const matrix=q=>q.evaluate(c=>{
      const a=[],g=c.getContext('2d');
      for(let y=0;y<5;y++)for(let x=0;x<63;x++)a.push(...g.getImageData(x*12+6,y*12+6,1,1).data.slice(0,3));
      return a;
    });
    await page.emulateMedia({reducedMotion:'reduce'});
    try{
      for(const view of ['lighting','devices']){
        await nav(view);
        for(const k of ['matrix','lcd'])await waitUntil(async()=>await source(k)==='bundled_sample');
        for(const locator of ['.dl-matrix[data-report=matrix]','.dl-lcd-face[data-report=lcd]','.dl-housing[data-report=lighting]'])assert.equal(await page.locator(locator).count(),1);
        assert.equal(await page.locator('.dl-channels,.dl-context,[data-refresh-preview]').count(),0);
        assert.doesNotMatch(await el('#surface').innerText(),/local gif|live readback|\u672c\u5730\s*GIF|\u975e\u952e\u76d8\u5b9e\u65f6|\u8bbe\u5907\u4e0d\u56de\u4f20/i);
        assert(!await el('[data-report=matrix]').getAttribute('title'));
        const lcd=el('[data-lcd-reference]'),canvas=el('canvas.dl-matrix');
        await lcd.waitFor();
        assert.deepEqual(await matrix(canvas),expected.slice(0,945));
        const snap=()=>lcd.evaluate(c=>c.toDataURL());
        const initial=await snap();
        await page.waitForTimeout(250);
        assert.equal(await snap(),initial,'Reduced-motion preference did not pause LCD');
        await click('[data-pause]');
        await waitUntil(async()=>await snap()!==initial&&JSON.stringify(await matrix(canvas))!==JSON.stringify(expected.slice(0,945)),4500);
        await click('[data-pause]');
        const frozen=[await snap(),await matrix(canvas)];
        await page.waitForTimeout(300);
        assert.deepEqual([await snap(),await matrix(canvas)],frozen);
      }
    }finally{await page.emulateMedia({reducedMotion:'no-preference'});}
    assert.equal(before,writes.length);
  });

  await check('all three colorways render in both views and persist independently of application appearance',async()=>{
    const before=writes.length;
    await nav('devices');
    await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.colorMode==='light');
    const board=()=>el('.dl-65').getAttribute('data-look');
    assert.equal((await get('/api/keyboard-look')).look,'pink');
    assert.equal(await board(),'pink');
    for(const look of ['arctic','cyber','pink']){
      await nav('devices');
      await click('[data-preview-look='+look+']');
      await waitUntil(async()=>await board()===look);
      assert.equal((await get('/api/keyboard-look')).look,look);
      const caps=await el('.dl-65').evaluate(e=>({
        alpha:getComputedStyle(e.querySelector('[aria-label=Q]'),'::before').backgroundColor,
        escape:getComputedStyle(e.querySelector('[data-kind=escape]'),'::before').backgroundColor,
        housing:getComputedStyle(e.querySelector('.dl-housing'),'::before').backgroundColor,
        count:e.querySelectorAll('.dl-key').length
      }));
      assert.equal(caps.count,67);
      assert.notEqual(caps.alpha,caps.escape);
      assert.equal(caps.housing,{arctic:'rgb(225, 225, 223)',cyber:'rgb(40, 39, 52)',pink:'rgb(239, 213, 224)'}[look]);
      await shot('colorway-'+look);
      await nav('lighting');
      await waitUntil(async()=>await board()===look);
    }
    await nav('devices');
    assert.deepEqual(writes.slice(before),Array(3).fill('/api/keyboard-look'));
  });

  await check('system mode follows browser media, explicit overrides and accent persist independently',async()=>{
    const before=writes.length;
    const mode=async expected=>await page.waitForFunction(value=>document.documentElement.dataset.colorMode===value,expected);
    const selected=async value=>await el('#colorMode [data-mode='+value+']').getAttribute('aria-pressed')==='true';
    const choose=async value=>{
      await click('#colorMode [data-mode='+value+']');
      await waitUntil(async()=>await selected(value)&&(await get('/api/color-mode')).mode===value);
    };
    try{
      assert.equal((await get('/api/color-mode')).mode,'system');
      assert(await selected('system'));
      await page.emulateMedia({colorScheme:'light'});await mode('light');
      await page.emulateMedia({colorScheme:'dark'});await mode('dark');
      await choose('light');await mode('light');
      await selectAppearance('aemeath');await waitUntil(async()=>(await get('/api/theme')).theme==='aemeath');
      await page.reload();await el('#surface[data-view-ready=devices]').waitFor();
      await mode('light');assert(await selected('light'));assert.equal(await el('#theme').inputValue(),'aemeath');
      await page.emulateMedia({colorScheme:'light'});await page.emulateMedia({colorScheme:'dark'});await page.waitForTimeout(200);
      await mode('light');await shot('light-accent');
      await selectAppearance('default');await waitUntil(async()=>(await get('/api/theme')).theme==='default');await mode('light');
      await choose('dark');await page.emulateMedia({colorScheme:'light'});await page.waitForTimeout(160);await mode('dark');
      await choose('system');await mode('light');
      await page.emulateMedia({colorScheme:'dark'});await mode('dark');
      await page.emulateMedia({colorScheme:'light'});await mode('light');
      assert(writes.slice(before).every(p=>['/api/theme','/api/color-mode'].includes(p)));
    }finally{
      if(await el('#theme').inputValue()!=='default')await selectAppearance('default');
      if(!await selected('system'))await choose('system');
    }
  });
  await check('light shell and bottom-right indicator: seven views, two sizes and open menus',async()=>{
    try{
      await page.emulateMedia({colorScheme:'light'});
      await page.waitForFunction(()=>document.documentElement.dataset.colorMode==='light');
      const bright=css=>css.match(/\d+/g).slice(0,3).map(Number).every(n=>n>145);
      for(const [width,height] of [[1440,900],[900,640]]){
        await page.setViewportSize({width,height});
        for(const view of ['devices','lighting','keys','macros','display','settings','ai']){
          await nav(view);await page.waitForTimeout(140);
          const m=await footerCheck(page);
          assert(bright(m.top),view+': dark shell '+m.top);
          assert(!/\d+%/.test(m.text),'Invented demo battery: '+m.text);
          await shot('light-'+view+'-'+width);
          if(view==='devices'||view==='display'){
            await click('#themeTrigger');await el('#themeList').waitFor();await footerCheck(page);
            const bg=await el('#themeList').evaluate(e=>getComputedStyle(e).backgroundColor);
            assert(bright(bg),'Menu did not switch '+bg);
            await shot('light-'+view+'-menu-'+width);
            await page.keyboard.press('Escape');
          }
        }
      }
    }finally{
      await page.emulateMedia({colorScheme:'dark'});await page.setViewportSize({width:1440,height:900});await nav('devices');
    }
  });

  await check('toolbar typography, hit-testing, keyboard and bounds',async()=>{
    const before=writes.length;
    for(const [width,height] of [[1440,900],[900,640]]){
      await page.setViewportSize({width,height});
      for(const theme of ['default','aemeath']){
        await nav('devices');
        if(await el('#theme').inputValue()!==theme)await selectAppearance(theme);
        await waitUntil(async()=>(await get('/api/theme')).theme===theme);
        for(const view of ['devices','lighting','display','settings']){
          await nav(view);
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForTimeout(230);
          const result=await page.evaluate(()=>{
            const size=e=>parseFloat(getComputedStyle(e).fontSize);
            const inView=e=>{const r=e.getBoundingClientRect();return r.width>2&&r.height>2&&r.bottom>0&&r.y<innerHeight&&getComputedStyle(e).visibility!=='hidden'};
            const controls=[...document.querySelectorAll('#themeTrigger,#settingsShortcut,#homeShortcut,#menuToggle,#openCommands,#pages [data-view]')].filter(inView);
            const hidden=controls.filter(e=>{
              const r=e.getBoundingClientRect();
              return r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight||!e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }).map(e=>e.id||e.dataset.view);
            const labels=[...document.querySelectorAll('label,#themeTrigger,#connectionText,[data-configure],#ds-count,#modeBadge,button.primary')].filter(inView).map(size);
            return {body:size(document.body),labels:[Math.min(...labels),Math.max(...labels)],width:document.documentElement.scrollWidth,controls:controls.length,hidden};
          });
          console.log(theme,view,width,JSON.stringify(result));
          assert(result.body>=14&&result.labels[0]>=14&&result.controls>1);
          assert.deepEqual(result.hidden,[]);assert(result.width<=width+1);
          await shot(theme+'-'+view+'-'+width);
          if(view==='devices'||view==='lighting'){
            await click('#themeTrigger');await el('#themeList').waitFor();
            const box=await el('#themeList').boundingBox();
            assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height);
            await el('#themeList [data-value=aemeath]').click({trial:true});
            await shot(theme+'-menu-'+view+'-'+width);
            await page.keyboard.press('Escape');await el('#themeList').waitFor({state:'hidden'});
          }
        }
      }
    }
    await nav('devices');await selectAppearance('default');
    await waitUntil(async()=>(await get('/api/theme')).theme==='default');
    await page.setViewportSize({width:1440,height:900});
    assert(writes.slice(before).every(p=>p==='/api/theme'));
  });
    return;
  }

  await check('session receipts only after finished demo jobs, no physical readback',async()=>{
    const p=await get(endpoint), meta=await get(endpoint+'?meta=1');
    assert.equal(p.readback,false);assert.equal(meta.readback,false);
    assert.equal(p.demo,true);assert.equal(p.job.state,'done');
    assert(!p.job.error);assert.equal(p.job.target,'lcd');
    assert(p.lighting?.settings);assert(p.matrix?.frames>0&&p.lcd?.frames>0);
    assert.equal(Buffer.from(p.matrix.pixels,'base64').length,63*5*3*p.matrix.frames);
    assert.match(p.lcd.preview,/^data:image\/gif;base64,/);
    assert(!meta.matrix.pixels&&!meta.lcd.preview);
    for(const key of ['matrix','lcd','lighting'])assert.equal(meta[key].at_ms,p[key].at_ms);
    const other=await get('/api/devices/zz-studio-test/display/preview');
    assert(!other.matrix&&!other.lcd&&!other.lighting);
    await nav('devices');
    for(const key of ['matrix','lcd','lighting'])await waitUntil(async()=>await source(key)==='demo');
    await waitUntil(async()=>await el('[data-lcd-preview]').evaluate(e=>e.complete&&e.naturalWidth>0));
    const bounds=await el('[data-lcd-preview]').boundingBox();
    assert(bounds&&bounds.width>52&&Math.abs(bounds.width/bounds.height-16/9)<.035,'LCD decoded but collapsed');
    await el('#notification').waitFor({state:'hidden',timeout:7000});
    await page.mouse.move(8,880);
    await shot('receipt-home');
    await nav('display');
    for(const key of ['matrix','lcd'])await el('#ds-last-'+key).waitFor();
    assert(!await el('#ds-last-boot').isVisible());
    const start=writes.length;
    await click('#ds-recall-matrix');
    await waitUntil(async()=>await el('#ds-matrix').getAttribute('data-source')==='session');
    assert(await el('#ds-write-matrix').isEnabled());
    await el('#ds-recall-lcd').focus();
    await el('#ds-recall-lcd').press('Enter');
    await waitUntil(async()=>await el('#ds-screen').getAttribute('data-source')==='draft'&&
      await el('#ds-upload-lcd').getAttribute('data-ready')==='yes');
    assert.equal(+await el('#ds-screen').getAttribute('data-frames'),p.lcd.frames);
    assert(writes.slice(start).every(path=>path===ep+'/media'),'Recalling a receipt sent a hardware write');
    await shot('receipt-display');
  });

  await check('read-only simulated transitions and session provenance, no fake live clock',async()=>{
    const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
    const fixture=await get('/api/devices'), receipt=await get(endpoint);
    const empty={scope:'session',demo:false,readback:false,matrix:null,lcd:null,lighting:null,boot:null};
    const fail=[], badge=p.locator('#modeBadge');
    let state={connection:'wired',linked:true,busy:false,battery:null},calls=0;
    let snapshot={...empty,job:{state:'idle',target:null,progress:0,error:null}};
    try{
      p.on('pageerror',e=>fail.push(e.message));
      await p.addInitScript(()=>{Object.defineProperty(navigator,'getBattery',{value:async()=>{window.__unexpectedPower=true;return {level:.92,charging:true}}})});
      await p.emulateMedia({colorScheme:'dark'});
      await p.route('**/*',route=>{
        const req=route.request(),u=new URL(req.url()),name=u.pathname;
        if(u.origin!==base||req.method()!=='GET'||server.exitCode!==null){fail.push(name);return route.abort()}
        if(name==='/api/devices')return route.fulfill({json:{...fixture,demo:false}});
        if(name==='/api/disclaimer')return route.fulfill({json:{accepted:true}});
        if(name===ep+'/status'){calls++;return route.fulfill({json:{...state}})}
        if(name===endpoint){
          const json=structuredClone(snapshot);
          if(u.searchParams.get('meta')==='1'){
            if(json.matrix)delete json.matrix.pixels;
            if(json.lcd)delete json.lcd.preview;
          }
          return route.fulfill({json});
        }
        return route.continue();
      });
      p.setDefaultTimeout(3600);await p.goto(base+'/');
      await p.locator('#surface[data-view-ready=devices]').waitFor();
      const reported=k=>p.locator('[data-report='+k+']').first().getAttribute('data-source');
      const notice=async kind=>await badge.getAttribute('data-state')===kind;
      const update=async(change,kind,pattern,auto=false)=>{
        const prior=calls;state=change;
        if(!auto)await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
        await waitUntil(async()=>calls>prior&&await notice(kind)&&pattern.test(await badge.innerText()),6300);
        console.log('Mock',kind,await badge.innerText());
      };
      await waitUntil(async()=>await notice('ready')&&/USB/.test(await badge.innerText()));
      assert(!/%/.test(await badge.innerText()));
      await waitUntil(async()=>await reported('matrix')==='bundled_sample');
      await waitUntil(async()=>await reported('lcd')==='bundled_sample');
      assert(!/\d{1,2}:\d{2}/.test(await p.locator('.dl-lcd-face').first().innerText()));
      assert(!await p.locator('[data-lcd-preview]').first().isVisible());
      const shotFolder=folder;const capture=async name=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(450);await p.screenshot({path:require('node:path').join(shotFolder,name+'.png'),animations:'disabled'})};
      await capture('mock-wired-unknown');
      await p.emulateMedia({colorScheme:'light'});await p.waitForFunction(()=>document.documentElement.dataset.colorMode==='light');
      await capture('light-mock-user-reference');await p.emulateMedia({colorScheme:'dark'});
      snapshot={...empty,job:{state:'running',target:'lcd',progress:0.4,error:null}};
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await waitUntil(async()=>/40%/.test(await p.locator('[data-job]').first().innerText()));
      assert(!await p.locator('[data-lcd-preview]').first().isVisible());
      await update({connection:'dongle',linked:true,busy:false,battery:63},'ready',/2\.4/,true);
      await update({connection:'dongle',linked:true,busy:true},'busy',/busy|\u5fd9/i);
      await update({connection:'dongle',linked:false,busy:false},'issue',/receiver|\u63a5\u6536/i);
      await update({connection:null,linked:false,busy:false},'issue',/disconnected|\u672a\u8fde/i);
      assert(!/%/.test(await badge.innerText()));
      await update({connection:'wired',linked:true,busy:false},'ready',/USB/);
      snapshot={...empty,job:{state:'error',target:'lcd',progress:0.7,error:'simulated failure'}};
      const refresh=async()=>{await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await p.waitForTimeout(320)};
      await refresh();await waitUntil(async()=>/simulated failure/.test(await p.locator('[data-job]').first().innerText()));assert(!await p.locator('[data-lcd-preview]').first().isVisible());
      assert.notEqual(await reported('lcd'),'confirmed');
      snapshot={...receipt,demo:false,readback:false};
      await refresh();await waitUntil(async()=>await reported('lcd')==='confirmed');
      await waitUntil(async()=>await reported('matrix')==='confirmed');
      await p.locator('[data-lcd-preview]').first().waitFor();
      await capture('mock-wired-last-write');
      await check('bottom-right charge comes from linked status, not stale state or browser power',async()=>{
        const expectBattery=async regexp=>{
          await waitUntil(async()=>regexp.test(await p.locator('#batteryText').innerText()),2500);
          const m=await footerCheck(p);console.log('Battery:',m.text,m.right,m.bottom,m.font);
        };
        const clear=async regexp=>{await expectBattery(regexp);assert(!/\d+\s*%/.test(await p.locator('#batteryStatus').innerText()))};
        const dongle={connection:'dongle',linked:true,busy:false};
        await p.emulateMedia({colorScheme:'light'});
        await p.waitForFunction(()=>document.documentElement.dataset.colorMode==='light');
        await update({...dongle,battery:63},'ready',/2\.4/);
        await expectBattery(/63\s*%/);
        await p.mouse.move(3,380);await capture('light-mock-dongle-63');
        await p.setViewportSize({width:900,height:640});
        await p.locator('#themeTrigger').click();await p.locator('#themeList').waitFor();
        await expectBattery(/63\s*%/);await capture('light-mock-dongle-63-menu-900');await p.keyboard.press('Escape');
        await update({...dongle,busy:true,battery:63},'busy',/busy|\u5fd9/i);await clear(/busy|\u5fd9/i);
        await update(dongle,'ready',/2\.4/);await clear(/\u672a\u4e0a\u62a5|not reported|unknown/i);
        await capture('light-mock-unknown-900');
        await update({...dongle,battery:63},'ready',/2\.4/);await expectBattery(/63\s*%/);
        await update({connection:null,linked:false,busy:false,battery:63},'issue',/disconnected|\u672a\u8fde/i);
        await clear(/\u672a\u8fde|offline|disconnected/i);
        await update({connection:'wired',linked:true,busy:false},'ready',/USB/);await clear(/\u672a\u4e0a\u62a5|not reported|unknown/i);
        await p.setViewportSize({width:1440,height:900});await capture('light-mock-usb-unreported');
      });
      assert(!await p.evaluate(()=>window.__unexpectedPower));
      await update({connection:null,linked:false,busy:false},'issue',/disconnected|\u672a\u8fde/i);
      await waitUntil(async()=>await reported('lcd')==='disconnected');

      await check('receiver-only screen editor previews but cannot send LCD or matrix',async()=>{
        await update({connection:'dongle',linked:true,busy:false,battery:63},'ready',/2\.4/);
        await p.goto(base+'/#display');await p.locator('#surface[data-view-ready=display]').waitFor();
        await waitUntil(async()=>await notice('ready')&&/2\.4/.test(await badge.innerText()));
        await p.locator('#ds-matrix[data-source=session]').waitFor();
        await p.locator('#ds-screen[data-source=session] img').waitFor();
        // Ineligible buttons are help actions: each press must produce visible,
        // actionable feedback even when the connection note is above the viewport.
        const help=async(id,pattern)=>{
          const b=p.locator('#ds-'+id);
          assert(await b.isEnabled(),id+' silently disabled');
          await p.evaluate(()=>{
            window.__mediaFeedback=[];
            const observer=new MutationObserver(events=>{
              window.__mediaFeedback.push(...events.map(e=>e.target.id));
              if(window.__mediaFeedback.includes('ds-result')&&window.__mediaFeedback.includes('notification'))observer.disconnect();
            });
            for(const id of ['ds-result','notification'])observer.observe(document.getElementById(id),{childList:true});
          });
          await b.click();
          await p.waitForFunction(()=>['ds-result','notification'].every(k=>window.__mediaFeedback.includes(k)));
          await p.locator('#notification').waitFor({state:'visible'});
          for(const selector of ['#ds-result','#notification'])assert.match(await p.locator(selector).innerText(),pattern,id);
          assert.equal(await p.locator('dialog[open]').count(),0);
        };
        for(const kind of ['matrix','lcd']){
          assert.match(await p.locator('#ds-'+kind+'-write-note').innerText(),/USB/i);
          for(const action of kind==='lcd'?['upload']:['upload','write'])await help(action+'-'+kind,/USB/i);
        }
        await capture('display-dongle-write-help');
        await update({connection:'wired',linked:true,busy:false},'ready',/USB/);
        // A session receipt is a preview, not an original file to upload.
        await help('upload-lcd',/import|\u5bfc\u5165/i);
        await p.locator('#ds-upload-matrix').click();
        await p.locator('#ds-title').waitFor();
        await p.locator('dialog[open] button[value=no]').click();
        await p.locator('dialog[open]').waitFor({state:'hidden'});
        assert.deepEqual(fail,[]);
        await p.goto(base+'/#devices');await p.locator('#surface[data-view-ready=devices]').waitFor();
      });
      await check('read-only fixture: cancel full keymap and macro replacement before any POST',async()=>{
        await update({connection:'wired',linked:true,busy:false},'ready',/USB/);
        const cancelGlass=async()=>{
          const modal=p.locator('#glassConfirm[open]');
          await modal.waitFor();
          const text=await modal.locator('#glass-confirm-body').innerText();
          assert(await modal.locator('button[value=no]').evaluate(e=>document.activeElement===e));
          await modal.locator('button[value=no]').click();
          await modal.waitFor({state:'hidden'});
          return text;
        };
        const open=async name=>{
          await p.goto(base+'/#'+name);
          await p.locator('#surface[data-view-ready='+name+']').waitFor();
          await waitUntil(async()=>await notice('ready'));
        };
        await open('keys');await p.locator('[data-key-index="49"]').click();
        await p.locator('#km-f13').click();await p.locator('#km-save').click();
        assert.match(await cancelGlass(),/keymap|\u952e\u4f4d/i);
        assert(await p.locator('#km-save').isEnabled());
        await p.locator('#km-revert').click();
        await open('macros');await p.locator('#km-new').click();await p.locator('#km-pair').click();
        await p.locator('#km-save').click();
        const macroText=await cancelGlass();
        assert.match(macroText,/macro|\u5b8f/i);assert.match(macroText,/keymap|\u952e\u4f4d/i);
        assert(await p.locator('#km-save').isEnabled());assert.deepEqual(fail,[]);
      });
      assert.deepEqual(fail,[]);
    }finally{await p.close()}
  });
};

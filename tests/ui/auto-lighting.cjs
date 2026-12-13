'use strict';
// Invoked by the isolated demo runner only. The test never accepts a URL or touches live devices.
module.exports=async({page,ep,el,click,nav,get,post,waitUntil,check,writes,blocked,config,shot,assert,setOffline})=>{
  assert.equal((await get('/api/devices')).demo,true);
  const pause=ms=>page.waitForTimeout(ms);
  const events=[];
  function record(req){
    const u=new URL(req.url());
    if([ep+'/status',ep+'/lighting',ep+'/perkey'].includes(u.pathname))events.push({path:u.pathname,method:req.method()});
  }
  page.on('request',record);
  const only=async(route,action)=>{
    const i=writes.length,j=events.length;
    const q=await post(route,action);
    await pause(340);
    assert.deepEqual(writes.slice(i),[ep+'/'+route],'one completed action must produce one update');
    const trace=events.slice(j);
    assert(trace.findIndex(e=>e.method==='GET'&&e.path===ep+'/status')>=0&&
      trace.findIndex(e=>e.method==='GET'&&e.path===ep+'/status')<trace.findIndex(e=>e.method==='POST'),'missing preflight before '+route);
    return q;
  };
  const quiet=async action=>{const i=writes.length;await action();await pause(400);assert.equal(writes.length,i,'unintended send')};
  const hex=async value=>{const field=el('input[name=hex]');await field.fill(value);await field.blur()};
  const choose=id=>el('[data-effect-picker]').selectOption(String(id));
  const brightness=()=>el('input[name=brightness]');
  const done=async value=>{await brightness().fill(String(value));await brightness().dispatchEvent('change')};
  const count=async()=>Number((await el('[data-count]').innerText()).split('/')[0]);
  const refresh=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  try{
    await check('opening lighting does not write; choosing a preset sends exactly once',async()=>{
      await quiet(()=>nav('lighting'));
      assert.equal(await page.locator('[data-apply],[data-revert]').count(),0);
      if(await el('[data-effect-picker]').inputValue()==='11')await only('lighting',()=>choose(7));
      const q=await only('lighting',()=>choose(11));
      assert.equal(+q.effect,11);assert(!await el('[data-retry]').isVisible());
    });
    await check('brightness input coalesces to the last committed value',async()=>{
      const q=await only('lighting',()=>brightness().evaluate(e=>{
        for(const v of [2,4,2,3]){e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}
        e.dispatchEvent(new Event('change',{bubbles:true}));
      }));
      assert.equal(+q.effect,11);assert.equal(+q.brightness,3);
      await shot('lighting-auto');
    });
    await check('color, rainbow and direction commits each send the changed preset once',async()=>{
      const q=await only('lighting',()=>hex('#3194ee'));assert.deepEqual(q.color,[49,148,238]);assert(!q.rainbow);
      const rainbow=await only('lighting',()=>click('[name=rainbow]'));assert(rainbow.rainbow);
      const dir=el('select[name=direction]'),other=await dir.evaluate(s=>[...s.options].find(o=>o.value!==s.value).value);
      const d=await only('lighting',()=>dir.selectOption(other));assert.equal(String(d.direction),other);
    });
    await check('static clears rainbow in memory and sends only the chosen RGB over the preset route',async()=>{
      const fixed=(q,rgb)=>{
        assert.equal(q.effect,1);assert.deepEqual(q.color,rgb);
        assert.equal(q.rainbow,false);assert(!Object.hasOwn(q,'colors'));
      };
      fixed(await only('lighting',()=>choose(1)),[49,148,238]);
      assert.equal(await el('[name=rainbow]').count(),0);
      const restored=await only('lighting',()=>choose(11));
      assert.equal(restored.rainbow,false);assert(!await el('[name=rainbow]').isChecked());
      await only('lighting',()=>choose(1));
      const swatches=[
        ['#ff0000',[255,0,0]],['#ff8000',[255,128,0]],['#ffff00',[255,255,0]],
        ['#00ff00',[0,255,0]],['#00ffff',[0,255,255]],['#0000ff',[0,0,255]],
        ['#8000ff',[128,0,255]],['#ff88ce',[255,136,206]],
        ['#ffffff',[255,255,255]],['#000000',[0,0,0]],
      ];
      assert.equal(await page.locator('[data-color]').count(),swatches.length);
      for(const [color,expected] of swatches){
        const selector='[data-color="'+color+'"]';
        assert((await el(selector).getAttribute('aria-label')).endsWith(color.toUpperCase()));
        fixed(await only('lighting',()=>click(selector)),expected);
        assert.equal(await el(selector).getAttribute('aria-pressed'),'true');
      }
      fixed(await only('lighting',()=>hex('#1478cf')),[20,120,207]);
      fixed(await only('lighting',()=>el('input[name=color]').evaluate(e=>{
        e.value='#0077dd';e.dispatchEvent(new Event('input',{bubbles:true}));
        e.value='#ff0000';e.dispatchEvent(new Event('change',{bubbles:true}));
      })),[255,0,0]);
      fixed(await only('lighting',()=>click('[data-reapply]')),[255,0,0]);
      const preview=await el('.dl-light .dl-key[data-led="33"]').evaluate(e=>{
        const led=getComputedStyle(e,'::after');
        return [led.backgroundColor,parseFloat(led.height),getComputedStyle(e,'::before').backgroundColor];
      });
      assert.equal(preview[0],'rgb(153, 0, 0)');assert(preview[1]>=2);assert.notEqual(preview[0],preview[2]);
    });
    await check('brief receiver contention retries status only, keeps the newest color and posts once',async()=>{
      const url='**'+ep+'/status';
      let busy=true,reads=0;
      const hold=route=>{
        if(!busy)return route.fallback();
        reads++;return route.fulfill({json:{linked:true,connection:'dongle',busy:true}});
      };
      await page.route(url,hold);
      try{
        const q=await only('lighting',async()=>{
          await hex('#223344');
          await waitUntil(()=>reads>0&&el('[data-hint]').isVisible());
          assert(await el('[data-reapply]').isDisabled());
          await hex('#1478cf');busy=false;
        });
        assert.equal(q.effect,1);assert.deepEqual(q.color,[20,120,207]);assert.equal(q.rainbow,false);
        assert(!await el('[data-retry]').isVisible());
      }finally{await page.unroute(url,hold)}
    });
    await check('sustained busy times out, does not replay, and allows an explicit retry',async()=>{
      const url='**'+ep+'/status', i=writes.length;
      const hold=route=>route.fulfill({json:{linked:true,connection:'dongle',busy:true}});
      await page.route(url,hold);
      try{
        await hex('#7645bb');
        await el('[data-retry]').waitFor({state:'visible'});
        assert((await el('[data-failure]').innerText()).trim());
        assert.equal(writes.length,i);
      }finally{await page.unroute(url,hold)}
      await refresh();await pause(450);assert.equal(writes.length,i);
      const q=await only('lighting',()=>click('[data-retry]'));assert.deepEqual(q.color,[118,69,187]);
      await only('lighting',()=>choose(11));
    });
    await check('delayed demo acknowledgement serializes edits and retains the latest value',async()=>{
      const match='**'+ep+'/lighting';
      const sent=[];let pending=0,peak=0;
      const hold=async r=>{
        if(r.request().method()!=='POST')return r.fallback();
        pending++;peak=Math.max(peak,pending);
        sent.push(r.request().postDataJSON().brightness);
        try{if(sent.length===1)await pause(700);await r.fallback()}finally{pending--}
      };
      const i=writes.length;
      await page.route(match,hold);
      try{
        await done(2);await waitUntil(()=>sent.length===1);assert(await brightness().isEnabled());
        await done(4);await waitUntil(()=>writes.length===i+2);await pause(440);
        assert.equal(peak,1);assert.deepEqual(sent.map(Number),[2,4]);
        const state=await get(ep+'/display/preview');assert.equal(+state.lighting.settings.brightness,4);
      }finally{await page.unroute(match,hold)}
    });
    await check('entering paint and changing the brush are local; one key press writes one color',async()=>{
      await quiet(async()=>{await click('[data-effect="128"]');await click('[data-brush=draw]');await hex('#b24719')});
      assert(!await el('[data-reapply]').isVisible());
      const q=await only('perkey',()=>click('[data-led="33"]'));
      assert.deepEqual(q.colors['33'],[178,71,25]);assert.deepEqual((await config()).perkey['33'],q.colors['33']);
    });
    await check('a held pointer generates no intermediate POST and one completed drag updates the row',async()=>{
      await quiet(()=>hex('#218fa5'));
      const boxes=await Promise.all([33,34,35].map(i=>el('[data-led="'+i+'"]').boundingBox()));
      const move=b=>page.mouse.move(b.x+b.width/2,b.y+b.height/2);
      const q=await only('perkey',async()=>{
        const before=writes.length;await move(boxes[0]);await page.mouse.down();
        try{await move(boxes[1]);await pause(410);assert.equal(before,writes.length);await move(boxes[2])}
        finally{await page.mouse.up()}
      });
      for(const key of [33,34,35])assert.deepEqual(q.colors[key],[33,143,165]);
    });

    await check('fill, erase, local picker, clear and undo each preserve correct send boundaries',async()=>{
      const fill=await only('perkey',()=>click('[data-fill]'));assert.equal(Object.keys(fill.colors).length,67);assert.equal(await count(),67);
      await quiet(()=>click('[data-brush=erase]'));
      const erase=await only('perkey',()=>click('[data-led="33"]'));assert(!erase.colors['33']);assert.equal(await count(),66);
      await only('perkey',()=>click('[data-undo]'));assert.equal(await count(),67);
      await quiet(async()=>{await hex('#aa0022');await click('[data-brush=pick]');await click('[data-led="33"]')});
      assert.equal((await el('input[name=color]').inputValue()).toLowerCase(),'#218fa5');
      const clear=await only('perkey',()=>click('[data-clear]'));assert.deepEqual(clear.colors,{});assert.equal(await count(),0);
      const undo=await only('perkey',()=>click('[data-undo]'));assert.equal(Object.keys(undo.colors).length,67);assert.equal(await count(),67);
    });
    await check('restoring a preset after paint sends only the previous mode',async()=>{
      const q=await only('lighting',()=>click('[data-tab=preset]'));assert.equal(+q.effect,11);
    });
    await check('offline preflight refuses POST, no stale flush after reconnect; explicit retry succeeds once',async()=>{
      const unexpected=blocked.length,baseCount=writes.length;
      const prior=+(await brightness().inputValue()),value=prior===2?3:2;
      try{
        setOffline(true);await done(value);
        await el('[data-retry]').waitFor({state:'visible'});
        assert((await el('[data-failure]').innerText()).trim());
        assert.equal(writes.length,baseCount);assert.equal(blocked.length,unexpected);
        await shot('lighting-offline');
      }finally{setOffline(false)}
      await refresh();await pause(670);assert.equal(writes.length,baseCount);
      const retry=await only('lighting',()=>click('[data-retry]'));
      assert.equal(+retry.brightness,value);assert(!await el('[data-retry]').isVisible());
    });
    await check('navigation cancels an unsent lighting change without silent replay',async()=>{
      const prior=+(await brightness().inputValue()),value=prior===2?4:2;
      const before=writes.length;
      await brightness().evaluate((e,v)=>{
        e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
        document.querySelector('#homeShortcut').click();
      },String(value));
      await el('#surface[data-view-ready="devices"]').waitFor();await pause(450);
      await nav('lighting');await pause(500);
      assert.equal(writes.length,before);
      const receipt=await get(ep+'/display/preview');assert.equal(+receipt.lighting.settings.brightness,prior);
    });
  }finally{setOffline(false);page.off('request',record)}
};

'use strict';
// Called only by demo.cjs after isolation and demo-mode checks.
module.exports=async function lab(stage,{page,ep,writes,el,nav,shot,get,post,click,selectAppearance,config,check,waitUntil,assert}){
  if(stage==='caps'){

  await require('./visual.cjs')({page,el,nav,get,writes,waitUntil,check,assert});
  const glass=[24,25,27,28,39,40,41,42,43,44,55,56,57,58,59,71,72,73,74,85];
  const definition=require('../../devices/leobog-amg65.json');
  const keys=definition.layout.keys.filter(k=>![13,14].includes(k.key_index));
  assert.equal(keys.length,67);
  const useMode=async m=>{
    await page.emulateMedia({colorScheme:m,reducedMotion:'reduce'});
    await page.waitForFunction(v=>document.documentElement.dataset.colorMode===v,m);
    await page.waitForTimeout(300);
  };
  const capShot=async locator=>locator.screenshot({animations:'disabled',timeout:4200});
  const luminance=async image=>page.evaluate(async input=>{
    const im=new Image();im.src='data:image/png;base64,'+input;await im.decode();
    const canvas=document.createElement('canvas');canvas.width=im.width;canvas.height=im.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(im,0,0);
    const rgba=ctx.getImageData(0,0,im.width,im.height).data;
    let sum=0;for(let i=0;i<rgba.length;i+=4)sum+=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];
    return Math.round(sum/(im.width*im.height));
  },image.toString('base64'));
  const media=()=>page.evaluate(()=>['.dl-matrix','[data-lcd-reference]'].map(q=>document.querySelector(q).toDataURL()));
  await check('same glass positions and hardware labels on Home, Lighting and Remap, without writes',async()=>{
    const count=writes.length;
    try{
      await nav('devices');await selectAppearance('aemeath');
      await waitUntil(async()=>(await get('/api/theme')).theme==='aemeath');
      assert.equal((await get('/api/keyboard-look')).look,'pink');
      for(const view of ['lighting','devices','keys']){
        await useMode('light');await nav(view);
        const km=view==='keys',selector=km?'.km-cap':'.dl-key';
        if(!km)await el('[data-lcd-reference]').waitFor();
        await page.mouse.move(2,220);await page.evaluate(()=>document.fonts.ready);
        const list=await page.locator(selector).evaluateAll(es=>es.map(e=>({
          id:Number(e.dataset.keyIndex??e.dataset.led),cap:e.dataset.capMaterial,
          label:(e.querySelector('.km-legend')?.textContent??e.getAttribute('aria-label')??e.title.split(' ')[0]).trim()
        })));
        const glassIDs=list.filter(k=>k.cap==='glass').map(k=>k.id).sort((a,b)=>a-b);
        assert.deepEqual(glassIDs,glass,view+' glass drift');
        assert.equal(new Set(list.map(k=>k.id)).size,list.length);
        for(const key of keys)assert.equal(list.find(k=>k.id===key.key_index)?.label,key.label,view+' key '+key.key_index);
        assert.equal(list.find(k=>k.id===49).label,'A');
        const face=el(km?'.km-cap[data-key-index="34"]':'.dl-key[data-led="34"]');
        const relief=await page.locator(selector).evaluateAll(items=>items.map(e=>{
          const step=getComputedStyle(e,'::before'),base=getComputedStyle(e);
          const r=e.getBoundingClientRect();
          const clickable=e.matches('button')&&!e.disabled&&r.top>=68&&r.bottom<=innerHeight-48;
          return {id:e.dataset.keyIndex||e.dataset.led,face:step.content!=='none'&&step.pointerEvents==='none'&&
            step.backgroundImage!=='none'&&step.boxShadow!=='none'&&base.backgroundImage!=='none'&&
            parseFloat(step.bottom)>parseFloat(step.top)&&parseFloat(step.left)>0,
            hit:!clickable||e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
        }));
        assert.deepEqual(relief.filter(k=>!k.face||!k.hit),[],view+' face or hit target');
        const light=await luminance(await capShot(face));
        const pixels=km?null:await media();
        await shot('keycap-'+view+'-light');
        await useMode('dark');
        const dark=await luminance(await capShot(face));
        console.log('Keycap W rendered luma',view,light,dark);
        assert(dark<light,view+' does not darken');
        if(!km)assert(JSON.stringify(await media())===JSON.stringify(pixels),'A media canvas changed with color scheme');
        await shot('keycap-'+view+'-dark');
      }
      assert.deepEqual(writes.slice(count),['/api/theme']);
    }finally{
      if(await el('#theme').inputValue()==='aemeath')await selectAppearance('default');
      await waitUntil(async()=>(await get('/api/theme')).theme==='default');
      await page.emulateMedia({colorScheme:'dark',reducedMotion:'no-preference'});
    }
  });
  await check('visible selection, draft, cancelled clear and discard retain index 49',async()=>{
    await nav('keys');
    const prior=(await config()).keymap,count=writes.length;
    const A=el('.km-cap[data-key-index="49"]'),other=el('.km-cap[data-key-index="39"]');
    const sample=async()=>{await page.mouse.move(2,260);await page.waitForTimeout(140);return capShot(A)};
    await other.click();const normal=await sample();
    await A.click();assert.equal(await A.getAttribute('aria-pressed'),'true');
    const selected=await sample();assert(!selected.equals(normal),'invisible selection');
    await click('#km-f13');assert(await A.evaluate(e=>e.classList.contains('changed')));
    await other.click();const draft=await sample();assert(!normal.equals(draft),'invisible changed state');
    await shot('keycap-draft');
    await click('#km-clear');await el('#glassConfirm[open]').waitFor();await click('#glassConfirm button[value=no]');assert(await A.evaluate(e=>e.classList.contains('changed')),'cancel lost pending edits');
    await click('#km-revert');assert(await el('#km-save').isDisabled());
    assert(!await A.evaluate(e=>e.classList.contains('changed')));
    assert.deepEqual((await config()).keymap,prior);assert.equal(writes.length,count);
  });

  await check('home art is opt-in, decoded, within bounds and clear of the board and controls',async()=>{
    const before=writes.length;
    const poster=el('[data-aemeath-feature]');
    try{
      await nav('devices');
      assert.equal(await el('#theme').inputValue(),'default');assert(!await poster.isVisible());
      await selectAppearance('aemeath');await poster.waitFor();
      await waitUntil(async()=>(await get('/api/theme')).theme==='aemeath');
      await el('[data-aemeath-feature] img[data-aemeath-poster]').waitFor();
      assert.equal(await page.locator('.ae-cover-fluff').count(),0);
      assert.equal(await el('[data-aemeath-poster]').getAttribute('src'),'./orbits.svg');
      const heading=el('[data-aemeath-feature] img[data-aemeath-title]');
      await heading.waitFor();
      assert.equal(await heading.getAttribute('src'),'./wordmark.svg');assert(!/\u98de\u884c\u96ea\u7ed2|Flying Snowfluff/i.test(await poster.innerText()));
      const stale=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin+'/')).map(e=>new URL(e.name).pathname).filter(p=>/\/(?:aemeath-title\.png|aemeath-mark\.svg|aemeath-poster\.webp|fallen-petals-title\.png)$/.test(p)));
      assert.deepEqual(stale,[],'legacy artwork request');
      for(const [width,height] of [[1440,900],[900,640]]){
        await page.setViewportSize({width,height});
        for(const scheme of ['dark','light']){
          await useMode(scheme);await page.mouse.move(3,90);await page.evaluate(()=>document.fonts.ready);
          assert(await el('[data-aemeath-feature] img[data-aemeath-poster]').isVisible());
          assert(await heading.isVisible());
          const metrics=await poster.evaluate(async node=>{
            const images=[...node.querySelectorAll('img')];if(node.matches('img'))images.push(node);
            await Promise.all(images.map(img=>img.decode()));
            const r=node.getBoundingClientRect(),board=document.querySelector('.dl-housing').getBoundingClientRect();
            const overlaps=(a,b)=>a.x<b.right-1&&b.x<a.right-1&&a.y<b.bottom-1&&b.y<a.bottom-1;
            const hit=q=>{
              const e=document.querySelector(q),b=e.getBoundingClientRect();
              return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
            };
            return {images:images.map(img=>[img.naturalWidth,img.naturalHeight]),left:r.x,right:r.right,width:r.width,height:r.height,
              touchesBoard:overlaps(r,board),configured:hit('[data-configure]'),matrix:hit('[data-customize-matrix]'),
              horizontal:document.documentElement.scrollWidth,boardWidth:board.width};
          });
          console.log('Feature',width,scheme,metrics);
          assert(metrics.images.length===2&&metrics.images.every(([x,y])=>x*y>0));
          assert(metrics.width>0&&metrics.height>0&&metrics.left>=0&&metrics.right<=width+1&&metrics.horizontal<=width+1);
          assert(!metrics.touchesBoard&&metrics.boardWidth>width*.35);
          await el('[data-configure]').click({trial:true});await el('[data-customize-matrix]').click({trial:true});
          await page.evaluate(()=>window.scrollTo(0,0));await shot('poster-'+width+'-'+scheme);
        }
      }
      await nav('lighting');assert(!await poster.isVisible());
      await nav('devices');await poster.waitFor();
      await selectAppearance('default');await poster.waitFor({state:'hidden'});
      assert.deepEqual(writes.slice(before),['/api/theme','/api/theme']);
    }finally{
      if(await el('#theme').inputValue()!=='default')await selectAppearance('default');
      await waitUntil(async()=>(await get('/api/theme')).theme==='default');
      await page.setViewportSize({width:1440,height:900});await page.emulateMedia({colorScheme:'dark',reducedMotion:'no-preference'});
      await nav('devices');
    }
  });
    return;
  }

  await check('macro editor rejects an unpaired press and discards invalid drafts',async()=>{
    await nav('macros');const before=writes.length;
    await click('#km-new');assert(await el('#km-save').isDisabled());
    await click('#km-one');assert(await el('#km-save').isDisabled());
    assert((await el('#km-issue').innerText()).length>0);
    await click('#km-revert');assert(await el('#km-save').isDisabled());
    assert.equal(before,writes.length);
  });
  await check('duplicate macro with added delay, save, rollback and compare local model',async()=>{
    const orig=(await config()).macros;assert(orig.length>0);
    await nav('macros');await click('#km-clone');await el('#km-name').fill('Studio duplicate QA');await click('#km-wait');
    const q=await post('macros',()=>click('#km-save'));
    assert.equal(q.macros.length,orig.length+1);
    assert.equal(q.macros.at(-1).name,'Studio duplicate QA');
    assert.deepEqual(q.macros.at(-1).events.at(-1),['delay',100]);
    assert.notEqual(q.macros.at(-1).id,orig[0].id);
    const before=writes.length;
    await click('#km-rollback');assert.equal(writes.length,before);
    await post('macros',()=>click('#km-save'));
    assert.deepEqual((await config()).macros,orig);
  });
  await check('settings: game-mode locks, reset and all sleep options',async()=>{
    const orig=(await config()).settings;
    await nav('settings');
    const before=writes.length;
    await el('#ds-game_mode').uncheck();
    for(const k of ['disable_win','disable_alt_tab','disable_alt_f4'])assert(await el('#ds-'+k).isDisabled());
    await el('#ds-game_mode').check();
    for(const k of ['disable_win','disable_alt_tab','disable_alt_f4'])assert(await el('#ds-'+k).isEnabled());
    assert.deepEqual(await el('#ds-sleep').evaluate(s=>[...s.options].map(o=>o.value)),['0','1','2','3']);
    await el('#ds-sleep').selectOption('3');await click('#ds-reset');
    assert.equal(await el('#ds-sleep').inputValue(),String(orig.sleep));
    assert.equal(before,writes.length);
    for(const value of ['0','1','3',String(orig.sleep)]){
      await el('#ds-sleep').selectOption(value);
      const q=await post('settings',()=>click('#ds-save-settings'));assert.equal(+q.settings.sleep,+value);
      assert.deepEqual((await config()).settings,q.settings);
    }
    assert.deepEqual((await config()).settings,orig);
  });
  await check('separate startup-animation job and receipt leave screen slots untouched',async()=>{
    const preview=ep+'/display/preview',before=await get(preview);
    await nav('display');await el('#ds-style').selectOption('flight');await click('#ds-generate');
    await el('#ds-boot').check();
    const q=await post('display',()=>click('#ds-write-matrix'));assert.equal(q.boot,true);
    await waitUntil(async()=>{const s=await get(preview);return s.job.state==='done'&&!!s.boot&&!s.job.error},12000);
    const now=await get(preview);
    assert.equal(now.boot.frames,63);assert.equal(Buffer.from(now.boot.pixels,'base64').length,945*63);
    assert.deepEqual(now.matrix,before.matrix);assert.deepEqual(now.lcd,before.lcd);
    await el('#ds-last-boot').waitFor();await shot('startup-demo-receipt');
    const n=writes.length;
    if(!await el('#ds-load-boot').isVisible())await click('#ds-more > summary');
    const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===ep+'/originals/boot'),click('#ds-load-boot')]);
    assert.equal((await response.json()).ok,false,'Unexpected vendor files in isolated home');
    await page.waitForTimeout(180);assert(!await el('#ds-restore-boot').isVisible());assert.equal(n,writes.length);
    assert.deepEqual((await get(preview)).matrix,before.matrix);
  });
};

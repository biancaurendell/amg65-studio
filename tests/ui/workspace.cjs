'use strict';
module.exports=async(stage,{page,el,nav,get,writes,waitUntil,check,assert,click,shot,post,ep,selectAppearance})=>{
  if(stage==='intro'){
    await check('workbench defaults to both sample animations; local draft and undo survive a page switch',async()=>{
      const n=writes.length;
      try{
        await nav('display');
        await el('#ds-matrix[data-source=bundled_sample]').waitFor();
        await el('#ds-screen[data-source=bundled_sample] canvas').waitFor();
        assert.equal(await el('#ds-style').inputValue(),'sample');
        assert.equal(await el('#ds-scrub').getAttribute('max'),'167');assert.equal(await el('#ds-speed').inputValue(),'10');
        assert.deepEqual(await el('#ds-screen').evaluate(e=>[e.dataset.frames,e.dataset.intervalMs]),['37','40']);
        assert(await el('#ds-upload-lcd').isEnabled());
        await click('#ds-upload-lcd');
        assert.match(await el('#ds-result').innerText(),/import|\u5bfc\u5165/i);
        assert(await el('#notification').isVisible());
        assert.equal(writes.length,n,'Sample LCD preview was sent without a file');
        await page.evaluate(()=>window.scrollTo(0,0));
        await shot('editor-original-matrix');
        await el('#ds-screen').scrollIntoViewIfNeeded();await shot('editor-original-lcd');
        await click('#ds-clear');assert.equal(await el('#ds-scrub').getAttribute('max'),'1');
        await nav('settings');await nav('display');await el('#ds-matrix[data-source=draft]').waitFor();
        assert.equal(await el('#ds-scrub').getAttribute('max'),'1');
        await click('#ds-undo');assert.equal(await el('#ds-scrub').getAttribute('max'),'167');
        assert.equal(await el('#ds-speed').inputValue(),'10');assert.equal(writes.length,n);
      }finally{await nav('devices');await page.reload();await el('#surface[data-view-ready=devices]').waitFor()}
    });
    await check('one hamburger click pins the sidebar, the next collapses; no separate menu',async()=>{
      const start=writes.length;
      const rail=mode=>page.waitForFunction(v=>document.querySelector('#studio').dataset.rail===v,mode);
      const set=async value=>{
        await click('#menuToggle');
        await rail(value);
        await waitUntil(async()=>(await get('/api/sidebar-mode')).mode===value);
      };
      try{
        await rail('collapsed');
        assert.equal(await page.locator('#sidebarActions,#sidebarMode,#menuShade').count(),0);
        await set('expanded');
        await el('#pages a span').waitFor();
        await page.reload();await rail('expanded');await el('#surface[data-view-ready=devices]').waitFor();
        assert.equal(await el('#menuToggle').getAttribute('aria-expanded'),'true');
        await page.setViewportSize({width:900,height:685});
        const selected=await el('#devicePicker').inputValue();
        for(const view of ['lighting','keys','macros','display','ai','settings','devices']){
          await nav(view);await rail('expanded');
          assert(await el('.hub-device #discover').isVisible(),view+' rescan hidden');
          assert(await el('#chooser #devicePicker').isVisible(),view+' device hidden');
          assert.equal(await el('#devicePicker').inputValue(),selected);
          assert(await el('#connectionText').isVisible());
          assert.equal(await el('#connectionText').innerText(),await el('#modeBadge').innerText());
          if(view==='lighting')await shot('sidebar-one-click-expanded');
        }
        await nav('lighting');
        await set('collapsed');
        assert(await el('#pages [data-view=display] span').isHidden());
        await page.setViewportSize({width:760,height:685});
        assert(await el('#activeDevice #devicePicker').isVisible());
        assert(await el('#modeBadge').isVisible());
        assert.equal(await el('#devicePicker').inputValue(),selected);
        await page.reload();await rail('collapsed');await el('#surface[data-view-ready=lighting]').waitFor();
        assert.equal(await el('#menuToggle').getAttribute('aria-expanded'),'false');
        assert.deepEqual(writes.slice(start),Array(2).fill('/api/sidebar-mode'));
      }finally{
        await page.setViewportSize({width:1440,height:900});
        if((await get('/api/sidebar-mode')).mode==='expanded')await set('collapsed');
        await nav('devices');
      }
    });
    return;
  }
  if(stage==='media'){
    await check('LCD preview, import history and playlist share one card at three widths',async()=>{
      await nav('display');
      try{
        for(const width of [1440,900,760]){
          await page.setViewportSize({width,height:800});
          await el('#ds-lcd-card').scrollIntoViewIfNeeded();
          const m=await el('#ds-lcd-card').evaluate(card=>{
            const preview=card.querySelector('#ds-screen');
            const b=preview.getBoundingClientRect(), outer=card.getBoundingClientRect();
            return {ids:['ds-import-lcd','ds-saved-lcd','ds-upload-lcd','ds-lcd-editor'].every(id=>card.querySelector('#'+id)),
              ratio:b.width/b.height,panelHeight:outer.height,screenWidth:b.width,pageWidth:document.documentElement.scrollWidth};
          });
          assert(m.ids&&m.screenWidth>=126&&Math.abs(m.ratio-16/9)<.035,JSON.stringify(m));
          assert(m.pageWidth<=width+1);
          assert(m.panelHeight<480);
          assert(await el('#ds-lcd-editor').isHidden());
          await click('#ds-manage-lcd');assert(await el('#ds-lcd-editor').isVisible());assert(await el('#ds-screen').isVisible());
          await click('#ds-manage-lcd');assert(await el('#ds-lcd-editor').isHidden());
          if(width===900)await shot('unified-lcd-900');
        }
      }finally{await page.setViewportSize({width:1440,height:900})}
    });
    await check('LCD and matrix imports become independent presets; reload, select and remove never send to hardware',async()=>{
      await nav('display');
      const start=writes.length;
      const library='/api/user-media', picker=k=>el('#ds-saved-'+k), picked=k=>picker(k).locator('[aria-pressed=true]');
      const preview=async kind=>page.evaluate(async k=>{
        if(k==='lcd'){
          const img=document.querySelector('#ds-screen img');
          if(!img)return null;
          await img.decode();
          return img.src;
        }
        const c=document.querySelector('#ds-matrix');
        return [...c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data].join(',');
      },kind);
      const pickFile=async(kind,top,color)=>{
        const name='qa-'+kind+(top?'-top':'-lower');
        const b64=await page.evaluate(([k,c])=>{
          const a=document.createElement('canvas');
          [a.width,a.height]=k==='lcd'?[240,135]:[63,5];
          const g=a.getContext('2d');g.fillStyle=c;g.fillRect(0,0,a.width,a.height);
          return a.toDataURL().split(',')[1];
        },[kind,color]);
        const file={name:name+'.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')};
        const count=writes.length;
        if(top){
          const [dialog]=await Promise.all([page.waitForEvent('filechooser'),click('#ds-import-'+kind)]);
          await dialog.setFiles(file);
        }else await el('#ds-'+kind+'-input').setInputFiles(file);
        await waitUntil(async()=>await picked(kind).isVisible()&&
          (await el('#ds-'+kind+'-saved-status').innerText()).includes(name));
        const id=await picked(kind).getAttribute('data-media-id');
        assert(id&&writes.slice(count).includes(library),name+' was not saved');
        assert.equal(await el(kind==='lcd'?'#ds-upload-lcd':'#ds-write-matrix').getAttribute('data-ready'),'yes');
        const image=await preview(kind);
        assert(image,name+' has no preview');
        return {kind,name,id,image};
      };
      await click('#ds-manage-lcd');await el('#ds-append').uncheck();await click('#ds-manage-lcd');
      const strip=await pickFile('matrix',true,'#e65879'), small=await pickFile('lcd',true,'#476edd');
      const altStrip=await pickFile('matrix',false,'#11adec'), altSmall=await pickFile('lcd',false,'#ec6240');
      assert.notEqual(strip.image,altStrip.image);assert.notEqual(small.image,altSmall.image);
      await page.reload();await el('#surface[data-view-ready=display]').waitFor();
      const exists=(k,id)=>picker(k).locator('button[data-media-id="'+id+'"]').count().then(n=>n===1);
      for(const {kind,id} of [strip,small,altStrip,altSmall]){
        await waitUntil(()=>exists(kind,id));
        assert(!await exists(kind==='lcd'?'matrix':'lcd',id),'Preset leaked into the other screen');
      }
      const select=async({kind,id,name,image})=>{
        await picker(kind).locator('button[data-media-id="'+id+'"]').click();
        await waitUntil(async()=>await picked(kind).isVisible()&&
          (await el('#ds-'+kind+'-saved-status').innerText()).includes(name));
        assert.equal(await picked(kind).getAttribute('data-media-id'),id);
        assert.equal(await preview(kind),image,kind+' did not restore the imported picture');
        assert.equal(await el(kind==='lcd'?'#ds-upload-lcd':'#ds-write-matrix').getAttribute('data-ready'),'yes');
      };
      await select(small);await select(strip);await select(altSmall);
      assert.equal(await preview('matrix'),strip.image);
      await select(altStrip);assert.equal(await preview('lcd'),altSmall.image);
      await page.evaluate(()=>window.scrollTo(0,0));await shot('display-local-presets');
      const ids=async()=> (await get(library)).items.map(i=>i.id).sort();
      const before=await ids();
      // A broken file cannot replace a usable playlist or add a phantom preset.
      await el('#ds-lcd-input').setInputFiles({name:'broken.gif',mimeType:'image/gif',buffer:Buffer.from('not a GIF')});
      await waitUntil(async()=>await picked('lcd').isEnabled()&&await el('#ds-result').getAttribute('data-error')==='true');
      assert.equal(await preview('lcd'),altSmall.image);assert.deepEqual(await ids(),before);
      for(const choice of ['no','yes']){
        await click('#ds-remove-lcd');await el('#ds-remove-dialog[open]').waitFor();
        await click('#ds-remove-dialog button[value='+choice+']');
        await waitUntil(async()=>!await el('#ds-remove-dialog').isVisible()&&
          (choice==='yes'?!await exists('lcd',altSmall.id):await picked('lcd').isEnabled()));
        assert.deepEqual(await ids(),choice==='no'?before:before.filter(id=>id!==altSmall.id));
      }
      assert(await exists('matrix',altStrip.id)&&await exists('lcd',small.id));
      assert(!await exists('lcd',altSmall.id));
      assert(writes.slice(start).every(path=>path===ep+'/media'||path===library),'Media management sent a device write');
    });
    return;
  }

  if(stage==='caps'){
    await check('Aemeath vector caps map correctly on 67 keys; physical 16:5 grid and square A at four sizes',async()=>{
      const source=()=>page.evaluate(()=>[...document.querySelectorAll('.km-board .km-cap,.dl-key')].map(e=>{
        const svg=e.querySelector('.amg-cap-art.signature'), shown=svg&&getComputedStyle(svg).display!=='none';
        const box=shown?svg.getBoundingClientRect():null;
        return {
          index:+(e.dataset.keyIndex??e.dataset.led), material:e.dataset.capMaterial,
          motif:shown?e.dataset.capMotif:'', raster:getComputedStyle(e,'::before').backgroundImage.includes('url('),
          short:!!box&&(box.width<10||box.height<10),
        };
      }));
      const before=writes.length;
      try{
        await nav('devices');assert.equal((await source()).filter(k=>k.motif).length,0);
        await selectAppearance('aemeath');await waitUntil(async()=>(await get('/api/theme')).theme==='aemeath');
        await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
        let model;
        for(const width of [1440,900,1280,760]){
          await page.setViewportSize({width,height:width===1440?900:width===1280?800:640});
          for(const view of [1440,900].includes(width)?['devices','lighting','keys']:['keys']){
            await nav(view);await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(240);
            const keys=(await source()).sort((a,b)=>a.index-b.index);
            assert.equal(keys.length,67,view+' caps');assert.equal(new Set(keys.map(k=>k.index)).size,67);
            assert(keys.every(k=>!k.raster&&!k.short),view+' has raster art or undersized markings');
            assert.equal(keys.filter(k=>k.material==='glass'&&!k.motif).length,20);
            for(const [index,motif] of [[0,'nova'],[48,'trail'],[60,'rings'],[64,'trail'],[75,'trail'],[76,'trail'],[83,'skyline'],[89,'south'],[92,'rings'],[105,'nova']]){
              assert.equal(keys.find(k=>k.index===index)?.motif,motif);
            }
            if(!model)model=keys;else assert.deepEqual(keys,model,view+' signature mapping changed');
            if(view==='keys'){
              const g=await page.evaluate(async()=>{
  const box=e=>e.getBoundingClientRect(), board=box(document.querySelector('.km-board'));
  const key=box(document.querySelector('.km-cap[data-key-index="49"]'));
  const clips=[...document.querySelectorAll('.km-board .km-legend')].filter(e=>{
    const parent=box(e.closest('.km-cap')),r=box(e);
    return r.right>parent.right+0.5||r.left<parent.left-0.5||r.bottom>parent.bottom+0.5||e.scrollWidth>e.clientWidth+1
  }).map(e=>e.textContent);
  return {boardRatio:board.width/board.height,oneUnit:key.width/key.height,clips,width:document.documentElement.scrollWidth};
});
              console.log('Physical mapping',width,g);
              assert(Math.abs(g.boardRatio-3.2)<.01&&Math.abs(g.oneUnit-1)<.01);
              assert.deepEqual(g.clips,[]);assert(g.width<=width+1);
            }
            await shot('vector-dark-'+view+'-'+width);
          }
        }
        await page.setViewportSize({width:900,height:760});
        await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
        await waitUntil(()=>page.evaluate(()=>document.documentElement.dataset.colorMode==='light'));
        await shot('vector-light-keys-900');
        assert.deepEqual(writes.slice(before),['/api/theme']);
      }finally{
        await page.setViewportSize({width:1440,height:900});
        if(await el('#theme').inputValue()!=='default')await selectAppearance('default');
        await waitUntil(async()=>(await get('/api/theme')).theme==='default');
        await page.emulateMedia({colorScheme:'dark',reducedMotion:'no-preference'});await nav('devices');
      }
    });
    return;
  }

  await check('lighting profiles stay local until explicit use; stock palette matches 67 LEDs and 20 glass locations',async()=>{
    const n=writes.length;
    await nav('lighting');
    const picker=el('[data-profile-picker]'),field=el('[name=profileName]');
    await waitUntil(()=>el('[data-profile-save]').isEnabled());
    assert.equal(await picker.inputValue(),'-1');assert.equal(writes.length,n);
    await click('[data-profile-save]');await field.fill('Aemeath');await field.press('Enter');
    assert(await field.isVisible());assert.equal(writes.length,n);
    await field.fill('Local QA');
    const saved=await post('lighting-profiles',()=>field.press('Enter'));
    assert.equal(saved.profiles.length,1);
    await click('[data-profile-rename]');await field.fill('Local QA 2');await post('lighting-profiles',()=>field.press('Enter'));
    await waitUntil(async()=>(await get(ep+'/lighting-profiles')).profiles[0].name==='Local QA 2');
    await click('[data-profile-delete]');await el('#glassConfirm[open]').waitFor();await click('#glassConfirm button[value=no]');assert.equal((await get(ep+'/lighting-profiles')).profiles.length,1);
    await nav('devices');await nav('lighting');
    await waitUntil(async()=>await picker.locator('option').count()===2);
    await picker.selectOption('0');await picker.selectOption('-1');await page.waitForTimeout(350);
    assert.deepEqual(writes.slice(n),[ep+'/lighting-profiles',ep+'/lighting-profiles']);
    const result=await post('perkey',()=>click('[data-profile-apply]'));
    const entries=Object.entries(result.colors);assert.equal(entries.length,67);
    const teal=entries.filter(([,rgb])=>String(rgb)==='64,181,175').map(([led])=>+led).sort((a,b)=>a-b);
    assert.deepEqual(teal,[24,25,27,28,39,40,41,42,43,44,55,56,57,58,59,71,72,73,74,85]);
    await page.waitForTimeout(420);assert.deepEqual(writes.slice(n+2),[ep+'/perkey']);
    await shot('builtin-lighting-profile');
  });
};

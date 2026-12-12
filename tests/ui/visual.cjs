'use strict';
// Source fingerprints, rendered pixels, layout and hit targets. Only the isolated runner calls this.
module.exports=async({page,el,nav,get,writes,waitUntil,check,assert})=>{
  const sha=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  const local=name=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..','..','ui',name));
  await check('original vector artwork and both procedural source fingerprints',async()=>{
    const ref=await get('/matrix-sample.json');
    assert.equal(sha(local('wordmark.svg')),'5ad3c620c39d6bbb361c0e5fd5ba31a6fff4a716b20c5c948b149c35eb37ac65');
    assert.equal(sha(local('orbits.svg')),'8ac70031334c3ddc2099560afb9325ab7152b8af5f937a9b893c0c2f41edd55a');
    assert.equal(ref.source_sha256,'7ea86857dccc7a22b73945b945e369c1a4009f42f363e35e5959c3de4f6fda2d');
    assert.equal(sha(Buffer.from(ref.pixels,'base64')),ref.source_sha256);
    const png=local('lcd-sample.png');
    assert.equal(sha(png),ref.lcd.source_sha256);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1920,675]);
    assert.equal(ref.lcd.frames*ref.lcd.interval_ms,1480);
  });
  await check('LCD and matrix render every packed frame on independent clocks through loop boundaries',async()=>{
    const before=writes.length;
    try{
      await nav('settings');await page.emulateMedia({reducedMotion:'reduce'});await nav('devices');
      await el('[data-lcd-reference]').waitFor();
      await waitUntil(async()=>await el('.dl-matrix').getAttribute('data-source')==='bundled_sample');
      const ref=await get('/matrix-sample.json');
      const stats=await page.evaluate(async ref=>{
        const atlas=new Image();atlas.src='/lcd-sample.png';await atlas.decode();
        const target=document.querySelector('[data-lcd-reference]').getContext('2d');
        const matrix=document.querySelector('.dl-matrix').getContext('2d');
        const packed=atob(ref.pixels), c=document.createElement('canvas');
        c.width=240;c.height=135;const ctx=c.getContext('2d',{willReadFrequently:true});
        const btn=document.querySelector('[data-pause]');
        const misses=[],sampledLCD=new Set(),sampledMatrix=new Set();
        const keep=window.requestAnimationFrame,stop=window.cancelAnimationFrame;
        // The demo page is paused. Advance only its local renderer, without changing the host clock.
        let frame=null,started=false;
        try{
          window.requestAnimationFrame=fn=>{frame=fn;return -1};
          window.cancelAnimationFrame=()=>{};
          btn.click();started=true;frame(0);
          const times=new Set();
          for(let j=0;j<=37;j++)times.add(j*40+2);
          for(let j=0;j<=167;j++)times.add(j*100+2);
          for(const t of [...times].sort((a,b)=>a-b)){
            frame(t);
            const i=Math.floor(t/40)%37,m=Math.floor(t/100)%167;
            if(t<=1482){
              sampledLCD.add(i);ctx.clearRect(0,0,240,135);
              ctx.drawImage(atlas,(i%ref.lcd.columns)*240,Math.floor(i/ref.lcd.columns)*135,240,135,0,0,240,135);
              const a=ctx.getImageData(0,0,240,135).data,b=target.getImageData(0,0,240,135).data;
              if(a.some((v,n)=>v!==b[n]))misses.push('LCD '+i+' @'+t);
            }
            sampledMatrix.add(m);
            const data=matrix.getImageData(0,0,756,60).data;
            for(let j=0;j<315;j++){
              const index=4*((Math.floor(j/63)*12+6)*756+(j%63)*12+6), start=m*945+j*3;
              if([0,1,2].some(k=>packed.charCodeAt(start+k)!==data[index+k])){misses.push('matrix '+m+' @'+t);break}
            }
          }
        }finally{
          if(started)btn.click();window.requestAnimationFrame=keep;window.cancelAnimationFrame=stop;
        }
        return {lcd:sampledLCD.size,matrix:sampledMatrix.size,misses:misses.slice(0,6)};
      },ref);
      console.log('Rendered atlas timing',stats);
      assert.deepEqual(stats,{lcd:37,matrix:167,misses:[]});assert.equal(writes.length,before);
    }finally{await page.emulateMedia({reducedMotion:'no-preference'});await nav('devices')}
  });
};

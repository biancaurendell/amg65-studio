'use strict';
// node tests/ui/command-matrix.cjs <path-to-amg65-studio.exe>  (Node 20+, no browser)
// Exercises the compiled HTTP routes and demo receipts, not physical HID acknowledgements.
// The demo transport deliberately bypasses hardware connection restrictions: don't send
// display writes to the dongle fixture or infer anything about wireless uploads here.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {randomUUID, createHash} = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'AMG65-command-matrix-'));
const home = path.join(folder, 'demo');
const wired = 'leobog-amg65', dongle = 'demo-' + randomUUID();
const devices = '/api/devices', device = id => devices + '/' + id;
const report = {mode: 'isolated demo only', pass: [], failures: [], requests: []};
let server, base, launchError;
const deadline = Date.now() + 45000;

function alive() {
  if (launchError) throw launchError;
  assert(Date.now() < deadline, 'Overall time limit reached');
  assert(server && server.exitCode === null && server.signalCode === null, 'Demo exited');
}
async function request(route, data, expected = 200) {
  alive();
  const write = data !== undefined;
  if (write) {
    // Recheck the random fixture and demo flag before every POST, including invalid cases.
    await verifyDemo();
    alive();
  }
  const raw = Buffer.isBuffer(data);
  const res = await fetch(base + route, {
    method: write ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(2800),
    headers: {'X-Halcyon': '1', 'Content-Type': raw ? 'application/octet-stream' : 'application/json'},
    body: raw ? data : JSON.stringify(data)
  });
  const result = await res.json();
  assert(result && typeof result === 'object' && !Array.isArray(result), route + ': invalid response shape');
  if (write) report.requests.push({route, status: res.status, ok: result.ok, error: result.error});
  assert.equal(res.status, expected, route + ': ' + (result.error || 'unexpected HTTP status'));
  if (write) {
    assert.equal(result.ok, expected === 200, route + ': missing or incorrect ACK');
    if (expected !== 200) assert(typeof result.error === 'string' && result.error.trim(), route + ': missing reason');
    else assert(result.error == null, route + ': error on a positive ACK');
  }
  return result;
}
async function verifyDemo() {
  const info = await request(devices);
  assert.equal(info.demo, true, 'Refusing a non-demo server');
  for (const id of [wired, dongle]) assert(info.devices.some(d => d.id === id), 'Demo fixture missing: ' + id);
  assert.equal(path.resolve(info.user_folder), path.join(home, 'devices'), 'Wrong application home');
}
async function start() {
  assert(process.argv.length === 3 && !/^\w+:\/\//.test(process.argv[2]), 'Supply one local Studio executable, not a URL');
  const exe = path.resolve(process.argv[2]);
  assert(fs.statSync(exe).isFile(), 'Executable is not a file');
  report.sha256 = createHash('sha256').update(fs.readFileSync(exe)).digest('hex');
  const def = JSON.parse(fs.readFileSync(path.join(__dirname, '../../devices', wired + '.json'), 'utf8'));
  def.id = dongle;
  def.name = 'Isolated receiver fixture';
  def.connections = def.connections.filter(c => c.type === 'dongle');
  assert.equal(def.connections.length, 1);
  fs.mkdirSync(path.join(home, 'devices'), {recursive:true});
  fs.writeFileSync(path.join(home, 'devices', dongle + '.json'), JSON.stringify(def));
  const port = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port;
      probe.close(() => resolve(port));
    });
  });
  base = 'http://127.0.0.1:' + port;
  server = spawn(exe, ['--demo','--headless','--port',String(port)], {
    windowsHide:true, stdio:'ignore', cwd:home,
    env:{...process.env, HALCYON_NO_OPEN:'1', HALCYON_HOME:home, AMG65_HOME:home, AMG65_STUDIO_HOME:home}
  });
  server.on('error', e => {launchError = e;});
  const until = Date.now() + 7500;
  for (;;) {
    alive();
    try { await verifyDemo(); return; }
    catch (err) {
      if (err.cause?.code !== 'ECONNREFUSED' || Date.now() >= until) throw err;
      await delay(70);
    }
  }
}
async function check(name, fn) {
  try {
    await fn();
    report.pass.push(name);
    console.log('PASS', name);
  } catch (err) {
    report.failures.push({name, error:String(err.stack || err).slice(0,1100)});
    console.error('FAIL', name, String(err).slice(0,400));
  }
}
const preview = ep => request(ep + '/display/preview');
const config = async ep => (await request(ep)).config;

async function commands(id, kind) {
  const ep = device(id);
  const post = (name, body) => request(ep + '/' + name, body);
  const status = await request(ep + '/status');
  assert.equal(status.connection, kind);
  assert.equal(status.linked, true);
  const initial = await preview(ep);
  assert.equal(initial.demo, true);
  assert.equal(initial.readback, false);
  assert.equal(initial.source, 'simulation');
  for (const k of ['lcd','boot','matrix','lighting']) assert.equal(initial[k], null, 'Not a fresh demo');
  await check(kind + ': static RGB', async()=>{
    const light = {effect:1,color:[230,80,143],brightness:4,speed:2,direction:0,rainbow:false};
    await post('lighting', light);
    assert.deepEqual((await preview(ep)).lighting.settings, light);
  });
  await check(kind + ': every built-in effect accepts its supported controls', async()=>{
    const definition=(await request(ep)).definition;
    const modes=definition.lighting.effects.filter(e=>!e.perkey);
    assert.equal(modes.length,20);
    for(const entry of modes){
      const canRainbow=entry.controls?.includes('rainbow')||false;
      const requested={effect:entry.id,color:[245,187,200],brightness:3,speed:2,direction:0,rainbow:true};
      await post('lighting',requested);
      const applied={...requested,rainbow:canRainbow};
      assert.deepEqual((await preview(ep)).lighting.settings,applied,'wrong receipt for effect '+entry.id);
      assert.deepEqual((await request(ep)).lighting,applied,'wrong local state for effect '+entry.id);
    }
  });
  await check(kind + ': individual keys', async()=>{
    const colors = {'0':[180,30,3], '17':[4,210,244]};
    const body = {colors,brightness:3};
    await post('perkey', body);
    assert.deepEqual((await preview(ep)).lighting.settings, body);
    assert.deepEqual((await config(ep)).perkey, colors);
  });
  await check(kind + ': preset > per-key > solid round-trip', async()=>{
    const rainbow = {effect:7, color:[208,64,132], rainbow:true, speed:3, brightness:5, direction:0};
    await post('lighting',rainbow);
    const before = await request(ep);
    assert.deepEqual(before.lighting,rainbow,'Demo lost its latest acknowledged preset');
    const perkey = before.definition.lighting.effects.find(e=>e.perkey).id;
    await request(ep + '/lighting',{effect:perkey},400);
    assert.deepEqual((await request(ep)).lighting,rainbow,'Rejected preset changed lighting');
    const colors = {'17':[216,130,88]};
    await post('perkey',{colors,brightness:2});
    const active = await request(ep);
    assert.equal(active.lighting.effect,perkey);
    assert.equal(active.lighting.brightness,2);
    assert.equal(active.lighting.rainbow,false);
    assert.deepEqual(active.config.perkey,colors);
    const solid = {...rainbow,effect:1,color:[11,175,197]};
    await post('lighting',solid); // stale rainbow flag from a multicolour preset
    const saved = await request(ep);
    assert.deepEqual(saved.lighting,{...solid,rainbow:false});
    assert.deepEqual((await preview(ep)).lighting.settings,saved.lighting);
    assert.deepEqual(saved.config.perkey,colors,'Switching modes lost the per-key draft');
  });
  const keymap = {'49':{type:'key',hid:104,mods:0}};
  await check(kind + ': A to F13', async()=>{
    await post('keymap',{keymap});
    assert.deepEqual((await config(ep)).keymap, keymap);
  });
  await check(kind + ': macro upload and binding', async()=>{
    const macros = [{id:'tap',name:'Tap C',events:[['down',6],['delay',40],['up',6]]}];
    await post('macros',{macros});
    const map = {...keymap, '48':{type:'macro',macro:'tap',mode:1,count:1}};
    await post('keymap',{keymap:map});
    macros[0].events[1][1] = 55;
    await post('macros',{macros});
    const state = await config(ep);
    assert.deepEqual(state.macros, macros);
    assert.deepEqual(state.keymap, map);
  });
  await check(kind + ': settings, Fn swap on and off', async()=>{
    for (const fn_switch of [true,false]) {
      const settings = {game_mode:true,disable_win:true,disable_alt_tab:false,disable_alt_f4:false,fn_switch,sleep:2};
      await post('settings',{settings});
      assert.deepEqual((await config(ep)).settings, settings);
    }
  });
  await check(kind + ': sync clock', ()=>post('clock',{slot:1}));
  for (const [name,bad] of [
    ['lighting',{effect:999}], ['perkey',{colors:{0:[1,2,256]}}],
    ['keymap',{keymap:{49:{type:'invalid'}}}], ['macros',{macros:[{id:'bad',events:[['invalid',6]]}]}],
    ['settings',{settings:[]}], ['clock',{slot:-1}]
  ]) await check(kind + ': reject invalid ' + name, async()=>{
    const before = await config(ep);
    await request(ep + '/' + name, bad, 400);
    assert.deepEqual(await config(ep), before, 'Invalid command changed saved state');
  });
}

async function completed(ep, body, target) {
  const old = await preview(ep);
  await request(ep + '/display', body); // Enqueue acknowledgement is not job completion.
  const until = Date.now() + 5000;
  let last = 0;
  for (;;) {
    const job = await request(ep + '/display/job');
    assert(Number.isFinite(job.progress) && job.progress >= last && job.progress <= 1, 'Broken job progress');
    last = job.progress;
    if (job.state === 'done') {
      assert.equal(job.error, null);
      assert.equal(job.progress, 1);
      break;
    }
    assert.equal(job.state, 'running', job.error || 'Unexpected job state');
    assert(Date.now() < until, 'Upload timed out');
    await delay(55);
  }
  const result = await preview(ep);
  assert.equal(result.job.target, target);
  assert.equal(result.job.state, 'done');
  assert(result[target]?.at_ms > (old[target]?.at_ms || 0), 'No new ' + target + ' receipt');
  for (const other of ['matrix','boot','lcd','lighting']) {
    if (other !== target) assert.deepEqual(result[other], old[other], 'Unrelated receipt changed: ' + other);
  }
  return result[target];
}
async function displays() {
  const ep = device(wired);
  const pixels = Buffer.from(Array.from({length:63*5*3*2}, (_,i)=>i%256));
  const frames = await request(ep + '/frames', {pixels:pixels.toString('base64'),delays:[50,70]});
  assert.equal(frames.frames, 2);
  assert.deepEqual(Buffer.from(frames.pixels,'base64'), pixels);
  for (const boot of [false,true]) {
    const key = boot ? 'boot' : 'matrix', brightness = boot ? 50 : 100;
    await check('wired: ' + key + ' job, receipt and pixel bytes', async()=>{
      const receipt = await completed(ep, {token:frames.token,speed:92,brightness,boot}, key);
      assert.equal(receipt.frames, 2);
      assert.equal(receipt.interval_ms, 100);
      assert.equal(receipt.brightness, brightness);
      const factor = Math.floor(brightness * 255 / 100);
      assert.deepEqual(Buffer.from(receipt.pixels,'base64'), pixels.map(n=>Math.floor(n * factor / 255)));
    });
  }
  await check('wired: LCD GIF conversion, job and thumbnail', async()=>{
    const gif = Buffer.from('47494638396101000100800000ff00aa00000021f904000a0000002c00000000010001000002024401003b','hex');
    const media = await request(ep + '/media?target=lcd&fit=contain',gif);
    assert.equal(media.frames,1);
    const receipt = await completed(ep, {token:media.token,slot:1}, 'lcd');
    assert.equal(receipt.frames,1);
    assert.equal(receipt.slot,1);
    assert.match(receipt.preview, /^data:image\/gif;base64,/);
    const previewBytes = Buffer.from(receipt.preview.split(',')[1],'base64');
    assert.equal(previewBytes.readUInt16LE(6),240);
    assert.equal(previewBytes.readUInt16LE(8),135);
  });
  for (const [label,route,data] of [
    ['short RGB data','frames',{pixels:'AAAA'}], ['bad LCD image','media?target=lcd',Buffer.from('broken')],
    ['expired token','display',{token:'not-cached'}], ['bad boot brightness','display',{token:frames.token,boot:true,brightness:101}]
  ]) await check('wired: reject ' + label, async()=>{
    const before = await preview(ep);
    await request(ep + '/' + route,data,400);
    assert.deepEqual(await preview(ep),before,'Rejected request changed job or receipts');
  });
}
(async()=>{
  try {
    await start();
    await commands(wired, 'wired');
    await commands(dongle, 'dongle');
    await displays();
    assert.equal(fs.existsSync(path.join(home,'state.json')), false, 'Demo wrote persistent state');
  } catch (err) {
    report.failures.push({name:'fixture or setup',error:String(err.stack || err)});
    console.error(err);
  } finally {
    if (server && server.exitCode === null && server.signalCode === null) server.kill();
    const file = path.join(folder,'results.json');
    fs.writeFileSync(file, JSON.stringify(report,null,2));
    console.log(report.pass.length, 'passed,', report.failures.length, 'failed;', file);
    process.exitCode = report.failures.length ? 1 : 0;
  }
})();

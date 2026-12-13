// node tests/ui/liquid-global-motion.cjs path/to/amg65-studio.exe [ui-directory]
// Without the optional directory all assets come from the compiled binary.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const {spawn} = require("node:child_process");
const {chromium} = require("playwright");
const [, , executable, ui] = process.argv;
const reportOnly = process.env.LIQUID_INVENTORY_ONLY === "1";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function test() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "Studio-liquid-global-"));
  const port = await new Promise(resolve => {
    const server = net.createServer().listen(0, "127.0.0.1", () => {
      const {port} = server.address();
      server.close(() => resolve(port));
    });
  });
  const base = "http://127.0.0.1:" + port;
  const server = spawn(path.resolve(executable), ["--demo", "--headless", "--port", String(port)], {
    windowsHide:true, stdio:"ignore",
    env:{...process.env, HALCYON_HOME:path.join(dir,"settings"), HALCYON_NO_OPEN:"1"},
  });
  let browser;
  try {
    let demo = false;
    for (let step=0; step<90 && !demo; step++) {
      try {
        const r = await fetch(base + "/api/devices", {headers:{"X-Halcyon":"1"}});
        demo = (await r.json()).demo === true;
      } catch { await delay(80) }
    }
    assert(demo, "Only a verified local demo is allowed");
    browser = await chromium.launch({
      headless:true,
      executablePath:process.env.PW_BROWSER || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
      args:["--disable-background-networking","--disable-sync","--no-first-run"],
    });
    const page = await browser.newPage({viewport:{width:1380,height:900},reducedMotion:"no-preference"});
    page.setDefaultTimeout(8500);
    if (ui) await page.route(base + "/**", route => {
      let file = new URL(route.request().url()).pathname.slice(1) || "index.html";
      if (!/^[a-z0-9_-]+\.(html|js|css)$/i.test(file)) return route.continue();
      return route.fulfill({path:path.join(ui,file)});
    });
    const errors = [], missing = [], groups = {}, counts = {};
    page.on("pageerror", e => errors.push(e.message));
    const ready = view => page.locator('#surface[data-view-ready="' + view + '"]').waitFor();
    const link = view => page.locator('#pages a[data-view="' + view + '"]');
    const $ = s => page.locator(s).first();
    const nav = async view => {
      await link(view).click();
      await ready(view);
    };
    const settle = () => page.waitForFunction(() => !document.querySelector(".lg-press,.lg-release,[data-lg-motion-kind]"), null, {timeout:3000});
    const controls = "button,a[href],summary,[role=button],[role=tab],[role=option],[role=menuitem],select,input:is([type=checkbox],[type=radio],[type=file],[type=color],[type=range],[type=button],[type=submit],[type=reset])";
    const audit = async (name, root="#workspace", quiet=false) => {
      await settle();
      const data = await $(root).evaluate((scope,{controls,quiet}) => {
        const visible = e => e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
          e.offsetWidth && e.offsetHeight && !e.closest(".native-caption,[inert]");
        const enabled = e => !e.matches(":disabled,[aria-disabled=true]");
        const slots = Array.from(scope.querySelectorAll(controls)).filter(visible);
        const count = {}, errors = new Set(), inventory = {};
        let tested = 0, labels = 0, excluded = 0;
        const tag = e => e.id ? "#" + e.id : e.classList[0] ? "." + e.classList[0] :
          e.getAttribute("role") || (e.localName === "input" ? e.type : e.localName);
        // Probe the real delegated motion listeners. Stop the probe before any
        // painting/recording handler at the target. Do not dispatch click.
        const stop = e => e.stopImmediatePropagation();
        const send = (el,type) => {
          const r = el.getBoundingClientRect();
          el.dispatchEvent(new PointerEvent(type, {bubbles:true, cancelable:true, isPrimary:true,
            pointerType:"mouse",pointerId:61,button:0,buttons:type==="pointerdown" ? 1 : 0,
            clientX:r.x+r.width/2,clientY:r.y+r.height/2}));
        };
        const probe = (el, target=el, expect=enabled(el)&&!quiet) => {
          const id = tag(el)+(el===target ? "" : " via label");
          const before = getComputedStyle(el).position;
          send(target,"pointerdown");
          const kind = el.dataset.lgMotionKind;
          const down = el.classList.contains("lg-press") && !el.classList.contains("lg-release");
          const style = getComputedStyle(el);
          const housing = el.matches(".dl-mat") ? el.querySelector(".dl-housing") : null;
          // The keyboard wrapper is only a hit target. Read press feedback
          // off the body of the keyboard, not the stable rectangular wrapper.
          const downAnimation = housing ? getComputedStyle(housing).animationName : style.animationName;
          if (before!=="static" && style.position!==before) errors.add(id+" position "+before+" => "+style.position);
          if (el.matches(".dl-key,.km-cap,.dl-mat") && style.backdropFilter!=="none")
            errors.add(id+" backdrop over physical art");
          send(target,"pointerup");
          const up = el.classList.contains("lg-release");
          if (!expect) {
            excluded++;
            if (kind || down || up) errors.add(id+" unexpected press");
            return;
          }
          if (el!==target) labels++;
          else {
            tested++;
            inventory[id] = (inventory[id] || 0)+1;
            count[kind || "none"] = (count[kind || "none"] || 0)+1;
          }
          if (kind==="range") {
            if (style.scale!=="none" || style.transform!=="none") errors.add(id+" moving range track");
          } else if (housing) {
            if (style.animationName!=="none" || style.scale!=="none" || style.transform!=="none")
              errors.add(id+" moving keyboard wrapper");
            if (downAnimation!=="lg-board-contact" || getComputedStyle(housing).animationName!=="lg-board-release")
              errors.add(id+" missing silhouette press/release feedback");
          } else if (!downAnimation.includes("lg-") || !style.animationName.includes("lg-") ||
                     downAnimation===style.animationName) errors.add(id+" missing press/release animations");
          if (!down || !up) errors.add(id+" down="+down+" up="+up);
          if (!["spring","contained","key","toggle","field","range"].includes(kind)) errors.add(id+" "+kind);
          const expected = el.matches(".dl-key,.km-cap,.dl-dot") ? "key" :
            el.matches("input[type=checkbox],input[type=radio]") ? "toggle" :
            el.matches("input[type=range]") ? "range" :
            el.matches("select,input[type=file],input[type=color],.dl-mat") ? "field" : "";
          if (expected && kind!==expected) errors.add(id+" should use "+expected);
        };
        document.addEventListener("pointerdown",stop,true);
        document.addEventListener("pointerup",stop,true);
        try {
          for (const el of slots) probe(el);
          for (const label of scope.querySelectorAll("label")) {
            if (visible(label) && label.control?.matches(controls) && visible(label.control) &&
                enabled(label.control) && !label.closest("[inert]")) probe(label.control,label);
          }
          for (const el of scope.querySelectorAll("textarea,input[type=text],input[type=number],input[type=search]"))
            if (visible(el)) probe(el,el,false);
        } finally {
          document.removeEventListener("pointerdown",stop,true);
          document.removeEventListener("pointerup",stop,true);
        }
        if (scope.matches("dialog[open]")) {
          if (getComputedStyle(scope).transform!=="none" || getComputedStyle(scope).scale!=="none")
            errors.add("modal transforms its contents");
          if (!quiet && !getComputedStyle(scope,"::before").animationName.includes("lg-"))
            errors.add("missing presentation on dialog skin");
        }
        return {count,inventory,tested,labels,excluded,errors:[...errors]};
      },{controls,quiet});
      groups[name] = data.inventory;
      for (const k of ["tested","labels","excluded"]) counts[k]=(counts[k]||0)+data[k];
      console.log(name, data.tested, "controls,", data.labels, "labels,", data.excluded, "excluded", JSON.stringify(data.count));
      if (reportOnly) console.log("inventory",JSON.stringify(data.inventory));
      missing.push(...data.errors.map(e=>name+": "+e));
      await settle();
    };
    await page.goto(base + "/");
    await ready("devices");
    await page.evaluate(() => document.fonts.ready);
    const fixture = { name:"mock.png", mimeType:"image/png",buffer:Buffer.from(await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width=240; c.height=135;
      const ctx=c.getContext("2d");
      ctx.fillStyle="#f395c2"; ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle="#1b9af3"; ctx.fillRect(0,0,105,c.height);
      return c.toDataURL("image/png").split(",")[1];
    }), "base64") };
    await $("#menuToggle").click();
    await page.waitForSelector("#studio[data-rail=expanded]");
    await $("#themeTrigger").click();
    await audit("appearance","#themeList");
    await page.keyboard.press("Escape");
    await $("#openCommands").click();
    await audit("commands","#commands");
    await page.keyboard.press("Escape");
    await $("#wp-open").click();
    await $("#wp-file").setInputFiles(fixture);
    await page.waitForSelector("#wp-enabled:checked");
    await audit("wallpaper","#wp-dialog");
    await $("#wp-cancel").click();
    await page.evaluate(() => document.querySelector("#consent").showModal());
    await audit("consent-preview","#consent");
    await page.evaluate(() => document.querySelector("#consent").close());
    await $("[data-device-info]").click();
    await audit("devices+shell","#studio");
    await nav("lighting");
    await $("[data-profile-save]").click();
    await $("[data-rename]").click();
    await audit("lighting+profiles");
    await $("[data-tab=paint]").click();
    await audit("paint");
    await nav("keys");
    await $("#km-type").selectOption("key");
    await audit("keys");
    await nav("macros");
    await $("#km-new").click();
    await $("#km-pair").click();
    await audit("macros");
    await $("#km-delete").click();
    await $("#glassConfirm[open]").waitFor();
    await audit("cancel-confirmation","#glassConfirm");
    await $("#glassConfirm [value=no]").click();
    await $("#glassConfirm").waitFor({state:"hidden"});
    assert.equal(await page.locator(".km-step").count(),2,"cancelling should preserve draft steps");
    await nav("display");
    await $("#ds-manage-lcd").click();
    await $("#ds-manage-matrix").click();
    if (!await $("#ds-more").evaluate(el=>el.open)) await $("#ds-more summary").click();
    await $("#ds-lcd-input").setInputFiles(fixture);
    await $("#ds-saved-lcd button").waitFor();
    await $("#ds-matrix-input").setInputFiles(fixture);
    await $("#ds-saved-matrix button").waitFor();
    await audit("display+history");
    await $("#ds-remove-lcd").click();
    await audit("remove-dialog","#ds-remove-dialog");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#ds-remove-dialog",{state:"hidden"});
    await nav("ai");
    await audit("ai");
    await nav("settings");
    await $("#ds-game_mode").check();
    await audit("settings+shell","#studio");
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForSelector(".lg-lens",{state:"detached"});
    await audit("reduced","#studio",true);
    await page.emulateMedia({reducedMotion:"no-preference"});
    console.log("inventory",counts);
    if (missing.length) console.log("misses",missing.length,missing.slice(0,25));
    if (reportOnly) return;
    assert.deepEqual(missing,[]);
    assert.equal(groups["paint"][".dl-key"],67);
    assert.equal(groups["keys"][".km-cap"],67);
    assert.equal(groups["appearance"]["#themeChoice0"],1);
    assert.equal(groups["commands"][".command-link"],7);
    assert.equal(groups["display+history"]["#ds-manage-lcd"],1);
    assert.deepEqual(errors,[]);
    // These are real browser inputs, including controls whose click handler
    // replaces its own DOM node. The inventory probes above never activate them.
    const at = async (s, fx=.5, fy=.5) => {
      const el=$(s);
      await el.scrollIntoViewIfNeeded();
      const r=await el.boundingBox();
      await page.mouse.move(r.x + r.width*fx,r.y + r.height*fy);
      return r;
    };
    const isHeld = (s,kind) => page.waitForFunction(([s,kind]) => {
      const e=document.querySelector(s);
      return e?.dataset.lgMotionKind===kind && !e.classList.contains("lg-release");
    }, [s,kind], {timeout:1500});
    const noScroll = async (name,fn) => {
      await settle();
      await page.evaluate(() => {
        const nodes=[document.documentElement,...document.querySelectorAll("#pages,#navigation,#workspace,dialog[open],#commandList,.ds-saved-list")];
        let frame, frames=0, maxX=0, maxY=0;
        const read=el=>[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight];
        const baseline=nodes.map(read);
        const tick=()=>{
          frames++;
          nodes.forEach((el,i)=>{
            if (!el.isConnected || !el.clientWidth) return;
            const [x,y]=read(el);
            maxX=Math.max(maxX,x-baseline[i][0]);
            maxY=Math.max(maxY,y-baseline[i][1]);
          });
          frame=requestAnimationFrame(tick);
        };
        tick();
        window.motionResult=()=>{
          cancelAnimationFrame(frame);
          return {frames,maxX,maxY};
        };
      });
      await fn();
      await settle();
      const m=await page.evaluate(()=>window.motionResult());
      assert(m.frames>1 && m.maxX===0 && m.maxY===0, name+" scroll grew "+JSON.stringify(m));
      console.log(name,"frames",m.frames,"no extra scroll");
    };
    await noScroll("physical checkbox label", async()=>{
      await at("label:has(#ds-game_mode)",.28);
      await page.mouse.down();
      await isHeld("#ds-game_mode","toggle");
      await page.mouse.up();
      assert.equal(await $("#ds-game_mode").isChecked(),false);
      assert(await $("#ds-game_mode").evaluate(e=>e.classList.contains("lg-release")));
    });
    await noScroll("native select", async()=>{
      const b = await at("#ds-sleep");
      await page.mouse.down();
      await page.mouse.up();
      await page.keyboard.press("Escape");
      assert.deepEqual(await $("#ds-sleep").boundingBox(),b);
    });
    await nav("display");
    await noScroll("slider", async()=>{
      const b=await at("#ds-bright",.4);
      await page.mouse.down();
      await isHeld("#ds-bright","range");
      await page.mouse.move(b.x+.64*b.width,b.y+b.height/2,{steps:5});
      assert.deepEqual(await $("#ds-bright").boundingBox(),b);
      await page.mouse.up();
      const old=Number(await $("#ds-bright").inputValue());
      await page.keyboard.down("ArrowRight");
      await isHeld("#ds-bright","range");
      await page.keyboard.up("ArrowRight");
      assert.equal(Number(await $("#ds-bright").inputValue()),old+1);
      await page.waitForFunction(()=>{
        const e=document.querySelector("#ds-bright");
        const want=(e.valueAsNumber-Number(e.min))/(Number(e.max)-Number(e.min))*100;
        return Math.abs(parseFloat(e.style.getPropertyValue("--lg-range-fill"))-want)<.1;
      });
    });
    await nav("keys");
    const key=".km-cap[data-key-index]";
    await noScroll("key travel", async()=>{
      const b=await at(key);
      await page.mouse.down();
      await isHeld(key,"key");
      await page.waitForFunction(([s,h])=>document.querySelector(s).getBoundingClientRect().height < h*.97,[key,b.height],{timeout:1500});
      const held=await $(key).boundingBox();
      assert(held.height/b.height>.9,"physical keys should not squash like toolbar buttons");
      await page.mouse.up();
      assert.equal(await $(key).getAttribute("aria-pressed"),"true");
      assert(await $(key).evaluate(e=>e.classList.contains("lg-release")), "recreated cap should rebound");
    });
    const second=page.locator(key).nth(1);
    await second.press("Enter");
    assert.equal(await second.getAttribute("aria-pressed"),"true");
    assert(await second.evaluate(e=>e.classList.contains("lg-release")),"Enter replaced key needs release");
    await settle();
    await second.press("Space");
    assert(await second.evaluate(e=>e.classList.contains("lg-release")),"Space replaced key needs release");
    await settle();
    await nav("ai");
    await noScroll("rapid prompt changes", async()=>{
      const choices=page.locator(".prompt-choices button");
      const boxes=await choices.evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
      for (const i of [2,0,3,1,2,0]) {
        const b=boxes[i];
        await page.mouse.click(b.x+b.width*.64,b.y+b.height/2);
        await delay(48);
      }
      assert.equal(await choices.first().getAttribute("aria-pressed"),"true");
      await choices.nth(1).press("Enter");
      assert.equal(await choices.nth(1).getAttribute("aria-pressed"),"true");
      await choices.nth(2).press("Space");
      assert.equal(await choices.nth(2).getAttribute("aria-pressed"),"true");
    });
    await page.keyboard.press("Control+k");
    await $("#commands[open]").waitFor();
    assert.equal(await $("#commands").evaluate(el=>getComputedStyle(el).transform),"none");
    await noScroll("command sheet",async()=>{
      await at("#commandList button",.7);
      await page.mouse.down();
      await isHeld("#commandList button","contained");
      await page.mouse.move(1,1);
      await page.mouse.up();
    });
    await page.keyboard.press("Escape");
    await page.setViewportSize({width:800,height:680});
    if(await $("#studio").getAttribute("data-rail")==="expanded") await $("#menuToggle").click();
    await settle();
    const links=await page.locator("#pages a").evaluateAll(es=>es.map(e=>e.getBoundingClientRect().toJSON()));
    for(const i of [0,5,1,2,6]) {
      const b=links[i];
      await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
      await delay(55);
    }
    await ready("settings");
    await settle();
    await page.waitForFunction(()=>{
      const lens=document.querySelector(".lg-lens"), current=document.querySelector("#pages [aria-current]");
      return lens && current && Math.abs(lens.getBoundingClientRect().y-current.getBoundingClientRect().y)<1;
    });
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),0);
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.waitForSelector(".lg-lens",{state:"detached"});
    await $("#ds-game_mode").press("Space");
    assert.equal(await page.locator(".lg-press,.lg-release").count(),0);
    assert.deepEqual(errors,[]);
    console.log("PASS: 7 views; real and synthetic input, labels, dialogs, keycaps, range, rapid retargeting, reduced motion.");
  } finally {
    await browser?.close();
    server.kill();
  }
}
test().catch(e => {console.error(e);process.exitCode=1});

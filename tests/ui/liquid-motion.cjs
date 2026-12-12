// node tests/ui/liquid-motion.cjs path/to/amg65-studio.exe [ui-directory]
// Without the optional directory all assets come from the compiled binary.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const {spawn} = require("node:child_process");
const {chromium} = require("playwright");
const [, , executable, ui] = process.argv;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function test() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "Studio-liquid-motion-"));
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
    for (let step=0; step<65 && !demo; step++) {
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
    const page = await browser.newPage({viewport:{width:1330,height:850},reducedMotion:"no-preference"});
    page.setDefaultTimeout(5500);
    if (ui) await page.route(base + "/**", route => {
      let file = new URL(route.request().url()).pathname.slice(1) || "index.html";
      if (!/^[a-z0-9_-]+\.(html|js|css)$/i.test(file)) return route.continue();
      return route.fulfill({path:path.join(ui,file)});
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const ready = view => page.locator('#surface[data-view-ready="' + view + '"]').waitFor();
    const link = view => page.locator('#pages a[data-view="' + view + '"]');
    const lens = page.locator(".lg-lens");
    const trigger = page.locator("#themeTrigger");
    const sample = (selector, duration=520) => page.evaluate(({selector,duration}) => {
      const el = document.querySelector(selector);
      const values = [], start = performance.now();
      return new Promise(resolve => {
        function frame() {
          const r = el.getBoundingClientRect();
          values.push([r.width/el.offsetWidth, r.height/el.offsetHeight, r.y]);
          if (performance.now() - start < duration) requestAnimationFrame(frame);
          else resolve(values);
        }
        requestAnimationFrame(frame);
      });
    }, {selector,duration});
    const aligned = async () => {
      await page.waitForFunction(() => {
        const lens = document.querySelector(".lg-lens"), a = document.querySelector("#pages [aria-current]");
        if (!lens || !a || lens.getAnimations().length || a.classList.contains("lg-press")) return false;
        const x = lens.getBoundingClientRect(), y = a.getBoundingClientRect();
        return ["x","y","height","width"].every(k => Math.abs(x[k] - y[k]) < 1);
      }, null, {timeout:2500});
    };
    await page.goto(base + "/");
    await ready("devices");
    await aligned();
    const t = await trigger.boundingBox();
    await page.mouse.move(t.x+3,t.y+t.height/2);
    await page.mouse.down();
    await page.waitForFunction(() => {const b = document.querySelector("#themeTrigger");return b.getBoundingClientRect().height < .91 * b.offsetHeight}, null, {timeout:2500});
    const hold = await trigger.boundingBox();
    assert(hold.height/t.height<.91 && hold.width/t.width<.96,"hold should compress");
    await page.mouse.up();
    const [rebound, pop] = await Promise.all([sample("#themeTrigger"),sample("#themeList")]);
    const max = values => Math.max(...values.map(v => v[1]));
    assert(max(rebound)>1.045,"visible button overshoot");
    assert(max(pop)>1.01,"visible popover spring");
    await page.keyboard.press("Escape");
    await page.locator("#themeList").waitFor({state:"hidden"});
    const start = await lens.boundingBox();
    await link("display").click();
    const travel = await sample(".lg-lens");
    await ready("display");
    await aligned();
    const end = await lens.boundingBox();
    assert(max(travel)>1.13,"visible lens stretch");
    assert(travel.some(v=>v[2]>start.y+4 && v[2]<end.y-4),"moved through intermediate position");
    assert(travel.some(v=>v[2]>end.y+1),"braking after overshoot");
    console.log("height ratios: hold, rebound, popover, lens", [hold.height/t.height,max(rebound),max(pop),max(travel)].map(x=>x.toFixed(3)));
    await page.locator("#menuToggle").click();
    await page.waitForSelector('#studio[data-rail=expanded]');
    await aligned();
    await link("lighting").click();
    await link("ai").click();
    await link("keys").press("Enter");
    await ready("keys");
    await aligned();
    assert.equal(await lens.count(),1);
    assert.equal(await page.locator(".lg-press:is(.km-cap,.dl-key,.dl-matrix,.dl-lcd,#surface)").count(),0);
    // Real edge clicks, not locator.click(): waiting for each element to
    // settle would miss the retargeting and the brief overflow at peak scale.
    const stressRail = async (width,height,rail,quiet=false) => {
      await page.setViewportSize({width,height});
      if (await page.locator("#studio").getAttribute("data-rail") !== rail) {
        await page.locator("#menuToggle").click();
        await page.waitForSelector('#studio[data-rail="' + rail + '"]');
      }
      if (!quiet) await aligned();
      const first = await link("devices").boundingBox(), last = await link("settings").boundingBox();
      await page.evaluate(() => {
        const pages = document.querySelector("#pages"), dock = document.querySelector("#navigation");
        const stats = {frames:0, clicks:0, maxX:0, maxY:0, maxScale:1};
        const count = () => stats.clicks++;
        pages.addEventListener("click",count);
        let id;
        const frame = () => {
          stats.frames++;
          for (const el of [pages,dock,document.documentElement]) {
            stats.maxX = Math.max(stats.maxX,el.scrollWidth - el.clientWidth);
            // Long editor pages may scroll; these two navigation lists fit.
            if (el !== document.documentElement) stats.maxY = Math.max(stats.maxY,el.scrollHeight - el.clientHeight);
          }
          for (const a of pages.querySelectorAll("a.lg-release")) {
            stats.maxScale = Math.max(stats.maxScale,a.getBoundingClientRect().height/a.offsetHeight);
          }
          id = requestAnimationFrame(frame);
        };
        frame();
        window.stopRailSample = () => {
          cancelAnimationFrame(id);
          pages.removeEventListener("click",count);
          return stats;
        };
      });
      for (const box of [last,first,last,first,last,first]) {
        const left = box === last;
        await page.mouse.click(box.x + (left ? 12 : box.width-12), box.y + (left ? 6 : box.height-6));
        await delay(67);
      }
      await ready("devices");
      if (!quiet) await aligned();
      // Also sample the width transition itself before ResizeObserver runs.
      const menu = await page.locator("#menuToggle").boundingBox();
      const other = rail==="expanded" ? "collapsed" : "expanded";
      for (const target of [other,rail,other,rail]) {
        await page.mouse.click(menu.x+menu.width/2,menu.y+menu.height/2);
        await page.waitForSelector('#studio[data-rail="' + target + '"]');
        await delay(55);
      }
      if (!quiet) await aligned();
      const s = await page.evaluate(() => window.stopRailSample());
      const report = [width+"x"+height,rail,quiet?"reduced":"motion",JSON.stringify(s)].join(" ");
      assert(s.frames>2 && s.clicks===6 && s.maxX===0 && s.maxY===0,report);
      assert(quiet ? s.maxScale===1 : s.maxScale>1.025,report);
      console.log("stable rail",report);
    };
    for (const rail of ["expanded","collapsed"]) {
      await stressRail(1280,760,rail);
      await stressRail(1440,900,rail);
    }
    // Short windows genuinely need a scrolling list. Its highlight must
    // follow focused links through the scroll, and the editor can still scroll.
    await page.setViewportSize({width:780,height:480});
    await page.locator("#menuToggle").click();
    await page.waitForSelector('#studio[data-rail=expanded]');
    await link("settings").focus();
    await page.keyboard.press("Enter");
    await ready("settings");
    await aligned();
    assert(await page.locator("#pages").evaluate(p=>p.scrollTop>0 && p.scrollHeight>p.clientHeight));
    await link("display").press("Enter");
    await ready("display");
    await aligned();
    assert(await page.evaluate(()=>{ window.scrollTo(0,200); return scrollY>0 }),"editor can scroll");
    await link("devices").press("Enter");
    await ready("devices");
    await aligned();
    assert.equal(await page.locator("#pages").evaluate(p => p.scrollTop),0);
    await page.setViewportSize({width:780,height:660});
    await aligned();
    await page.emulateMedia({reducedMotion:"reduce"});
    await lens.waitFor({state:"detached"});
    await stressRail(1280,760,"expanded",true);
    await trigger.press("Enter");
    await page.locator("#themeList").waitFor();
    assert.equal(await page.locator(".lg-press").count(),0);
    assert.equal(await page.locator("#themeList").evaluate(el=>el.getAnimations().length),0);
    await page.keyboard.press("Escape");
    await link("settings").click();
    await ready("settings");
    assert.equal(await lens.count(),0);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await aligned();
    assert.deepEqual(errors,[]);
    console.log("PASS · real Edge frame samples · fast redirects · keyboard · narrow · reduced motion");
  } finally {
    await browser?.close();
    server.kill();
  }
}
test().catch(e => {console.error(e);process.exitCode=1});

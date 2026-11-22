/**
 * Records demo footage of the running app, one clip per scene.
 *
 *   npm i -D puppeteer-core          (once; or point NODE_PATH at an install)
 *   npm run dev                      (in another terminal)
 *   node video/record.cjs landscape  -> video/footage/landscape/<scene>.webm  (full UI, 1920x1080)
 *   node video/record.cjs portrait   -> video/footage/portrait/<scene>.webm   (3D canvas only, 1080x960)
 *   node video/record.cjs landscape shot  -> just saves screenshots of each scene end (quick check)
 *
 * Uses a local demo account on the dev server only.
 */
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const orientation = process.argv[2] === 'portrait' ? 'portrait' : 'landscape';
const shotsOnly = process.argv[3] === 'shot';
const only = process.argv[4]?.split(',');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.join(__dirname, 'footage', orientation);
const DEMO = { email: 'demo-video@example.test', password: 'Demo-video-local-only-1!', username: 'Demo' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const portrait = orientation === 'portrait';
const VIEWPORT = portrait ? { width: 540, height: 960, deviceScaleFactor: 2 } : { width: 1920, height: 1080, deviceScaleFactor: 1 };

let page;

/* ---------------- page helpers ---------------- */

async function cursorTo(el) {
  if (portrait) return; // canvas-only crop: cursor would be off-frame
  await page.evaluate(el => {
    const r = el.getBoundingClientRect();
    const c = document.getElementById('__demo_cursor');
    c.style.left = `${r.left + r.width / 2}px`;
    c.style.top = `${r.top + r.height / 2}px`;
  }, el);
  await sleep(450);
  await page.evaluate(() => { const c = document.getElementById('__demo_cursor'); c.style.transform = 'scale(0.75)'; setTimeout(() => { c.style.transform = ''; }, 160); });
}

async function byText(selector, text, { exact = false } = {}) {
  for (let tries = 0; tries < 40; tries++) {
    const handle = await page.evaluateHandle((selector, text, exact) =>
      [...document.querySelectorAll(selector)].find(e => e.offsetParent !== null && (exact ? e.textContent.trim() === text : e.textContent.includes(text))), selector, text, exact);
    const el = handle.asElement();
    if (el) return el;
    await sleep(250);
  }
  throw new Error(`Not found: ${selector} "${text}"`);
}

/** Click like a person: scroll into view (landscape only), move the cursor, click. */
async function click(el) {
  if (!portrait) await page.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), el), await sleep(350);
  await cursorTo(el);
  // Radix triggers listen for mousedown, so send the full sequence.
  await page.evaluate(el => {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, { bubbles: true, button: 0, pointerType: 'mouse' }));
    el.click();
  }, el);
}

const tab = async name => click(await byText('[role=tab]', name, { exact: true }));
const button = async label => click(await byText('button', label, { exact: true }));
async function pick(tabName, model, times = 1) {
  await tab(tabName);
  await sleep(500);
  for (let i = 0; i < times; i++) { await click(await byText('[role=button] h4', model)); await sleep(times > 1 ? 450 : 0); }
}

async function typeSearch(text) {
  const input = await page.$('[aria-label="Search components"]');
  await click(input);
  await page.evaluate(el => { el.focus(); }, input);
  for (const ch of text) { await page.keyboard.type(ch); await sleep(90); }
}

async function setSort(value) {
  const sel = await page.$('[role=tabpanel][data-state=active] select');
  await cursorTo(sel);
  await page.evaluate((el, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(el, value); el.dispatchEvent(new Event('change', { bubbles: true }));
  }, sel, value);
}

async function scrollList(px) {
  await page.evaluate(px => {
    const list = document.querySelector('[role=tabpanel][data-state=active] .overflow-y-auto');
    list?.scrollBy({ top: px, behavior: 'smooth' });
  }, px);
}

/** Click a point in the 3D canvas given as a fraction of its size. */
async function clickCanvas(fx, fy) {
  const box = await (await page.$('canvas')).boundingBox();
  const x = box.x + box.width * fx, y = box.y + box.height * fy;
  if (!portrait) {
    await page.evaluate((x, y) => { const c = document.getElementById('__demo_cursor'); c.style.left = `${x}px`; c.style.top = `${y}px`; }, x, y);
    await sleep(450);
  }
  await page.mouse.move(x, y);
  await sleep(150);
  await page.mouse.click(x, y);
}

async function freshBuilder() {
  await page.goto(`${BASE}/builder`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('canvas', { timeout: 60000 });
  await page.waitForSelector('[role=button] h4', { timeout: 60000 });
  await page.addStyleTag({ content: `
    #__demo_cursor{position:fixed;z-index:99999;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;
      background:rgba(52,211,153,.35);border:2px solid #34d399;box-shadow:0 0 18px #34d399;pointer-events:none;
      left:50%;top:50%;transition:left .45s cubic-bezier(.4,0,.2,1),top .45s cubic-bezier(.4,0,.2,1),transform .15s}
    ${portrait ? '#__demo_cursor{display:none}' : ''}
    nextjs-portal{display:none!important}` });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = '__demo_cursor'; document.body.appendChild(d); });
  await sleep(1500);
}

const DREAM_BUILD = [
  ['case', 'O11 Dynamic EVO RGB White'], ['psu', 'Edge 1300 White'], ['Board', 'B850 Aorus Elite WiFi7 Ice'],
  ['cpu', 'Ryzen 7 9800X3D'], ['cooler', 'Galahad II Trinity 360 White'], ['ram', 'Dominator Titanium', 2],
  ['storage', '9100 Pro 2TB'], ['gpu', 'RTX 5070 Ti Gaming Trio White'],
];
async function loadDreamBuild(pause = 0) {
  for (const [t, m, n] of DREAM_BUILD) { await pick(t, m, n ?? 1); await sleep(pause); }
}

/* ---------------- scenes ---------------- */

const SCENES = {
  async hero() {
    await freshBuilder(); await loadDreamBuild(); await button('Power OFF'); await button('Rainbow');
    await button('3/4'); await sleep(2500);
    return async () => {
      for (const v of ['Front', 'Side', '3/4']) { await button(v); await sleep(3200); }
    };
  },
  async catalog() {
    if (portrait) return null;
    await freshBuilder();
    return async () => {
      await tab('cpu'); await sleep(1200);
      await scrollList(700); await sleep(1500); await scrollList(900); await sleep(1500); await scrollList(-1600); await sleep(800);
      await setSort('price-desc'); await sleep(1800);
      await typeSearch('X3D'); await sleep(2200);
      await tab('gpu'); await sleep(1500); await scrollList(800); await sleep(1500);
    };
  },
  async price() {
    if (portrait) return null;
    await freshBuilder(); await loadDreamBuild(); await page.evaluate(() => window.scrollTo(0, 0));
    return async () => {
      await tab('ram'); await sleep(900);
      await click(await byText('[role=tabpanel][data-state=active] button', 'Price history')); await sleep(3800);
      await tab('gpu'); await sleep(700);
      await click(await byText('[role=tabpanel][data-state=active] button', 'Price history')); await sleep(3500);
      await tab('cpu'); await sleep(600);
      await setSort('msrp-gap'); await sleep(2500);
    };
  },
  async build() {
    await freshBuilder();
    return async () => { await loadDreamBuild(1500); await sleep(1800); };
  },
  async variants() {
    await freshBuilder(); await loadDreamBuild(); await button('Power OFF'); await sleep(1200);
    return async () => {
      for (const c of ['North (Walnut)', 'Lancool 217', 'Pure Base 501', 'O11 Dynamic EVO RGB White']) { await pick('case', c); await sleep(2200); }
      await tab('ram'); await sleep(400); await click(await byText('button', 'Clear All')); await pick('ram', 'Trident Z5 Royal Neo', 2); await sleep(2000);
      await pick('cooler', 'NH-D15 G2'); await sleep(2400);
      await pick('cooler', 'Kraken Elite 360'); await sleep(2400);
    };
  },
  async compat() {
    if (portrait) return null;
    await freshBuilder(); await loadDreamBuild();
    return async () => {
      const showCompat = () => page.evaluate(() => [...document.querySelectorAll('aside h3')].find(h => /compatible|incomplete/i.test(h.textContent))?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      await pick('case', 'MasterBox Q300L'); await showCompat(); await sleep(3000);
      await pick('gpu', 'RTX 5090 Founders'); await pick('psu', 'RM850e'); await showCompat(); await sleep(3200);
      await pick('psu', 'HX1500i'); await pick('case', 'O11 Dynamic EVO RGB White'); await showCompat(); await sleep(2200);
      await page.evaluate(() => document.querySelector('aside')?.scrollTo({ top: 0, behavior: 'smooth' })); await sleep(1500);
      await page.evaluate(() => [...document.querySelectorAll('aside p')].find(p => p.textContent.includes('At launch MSRP'))?.scrollIntoView({ block: 'center', behavior: 'smooth' })); await sleep(2500);
    };
  },
  async power() {
    await freshBuilder(); await loadDreamBuild(); await sleep(800);
    return async () => {
      await button('Power OFF'); await sleep(2200);
      await button('Rainbow'); await sleep(2600);
      await button('Ocean'); await sleep(1800); await button('Fire'); await sleep(1800); await button('Sakura'); await sleep(1500);
      await button('Front'); await sleep(2200); await button('Top'); await sleep(2200); await button('3/4'); await sleep(1500);
    };
  },
  async inspect() {
    await freshBuilder(); await loadDreamBuild(); await button('Power OFF'); await button('Matrix'); await sleep(2500);
    return async () => {
      await clickCanvas(portrait ? 0.46 : 0.47, portrait ? 0.55 : 0.6); await sleep(3500);
      await button('Focus'); await sleep(3000);
      await button('3/4'); await sleep(1200);
    };
  },
  async explode() {
    await freshBuilder(); await loadDreamBuild(); await sleep(800);
    return async () => {
      await button('Exploded view'); await sleep(3200); await button('Collapse view'); await sleep(2000);
      await button('Guided build'); await sleep(2000);
      for (let i = 0; i < 4; i++) { await button('Next step'); await sleep(1900); }
      await button('Exit guided build'); await sleep(1200);
    };
  },
};

/* ---------------- main ---------------- */

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: true, defaultViewport: VIEWPORT,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--hide-scrollbars', `--window-size=${VIEWPORT.width},${VIEWPORT.height}`],
  });
  page = await browser.newPage();
  // Sign in with the local demo account (registers it on first run).
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await page.evaluate(async ({ email, password, username }) => {
    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let r = await post('/api/auth/login', { email, password });
    if (r.status !== 200) { await post('/api/auth/register', { email, password, username }); r = await post('/api/auth/login', { email, password }); }
    const body = await r.json(); const d = body.data ?? body;
    localStorage.setItem('token', d.token); localStorage.setItem('user', JSON.stringify(d.user));
  }, DEMO);

  for (const [name, setup] of Object.entries(SCENES)) {
    if (only && !only.includes(name)) continue;
    const play = await setup();
    if (!play) continue;
    const file = path.join(OUT, `${name}.webm`);
    console.log(`recording ${orientation}/${name}`);
    let recorder;
    if (!shotsOnly) {
      const crop = portrait ? await (await page.$('canvas')).boundingBox() : undefined;
      recorder = await page.screencast({ path: file, ...(crop && { crop: { x: Math.round(crop.x), y: Math.round(crop.y), width: Math.round(crop.width), height: Math.round(crop.height) } }) });
    }
    await play();
    if (recorder) await recorder.stop();
    else await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

import { chromium } from 'playwright';
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { inspect } from './inpage.js';
import { hook, census, extract } from './scene3d.js';
import { grab, grabMotion } from './grab.js';
import { watch, builtWith, motionOf, styleOf } from './deep.js';
import { allowed, isPublic, LOCAL, ONLINE, PROXY } from './guard.js';

const WIDTH = 1200, TILE = 1500, MAX_H = ONLINE ? 10000 : 14000, SCALE = ONLINE ? 1 : 1.5;
let browser;
const launch = async () => {
  /* Online every capture gets its own browser: one left over from an earlier visit may be half closed */
  if (!ONLINE && browser?.isConnected()) return browser;
  const proxy = process.env.HTTPS_PROXY;
  const args = ['--enable-unsafe-swiftshader', ...(ONLINE ? ['--disable-dev-shm-usage', '--renderer-process-limit=2', '--js-flags=--max-old-space-size=192', '--disk-cache-size=1', '--mute-audio'] : [])];
  /* On Vercel: a small Chromium made for serverless functions */
  if (process.env.VERCEL) {
    const small = (await import('@sparticuz/chromium')).default;
    return browser = await chromium.launch({ executablePath: await small.executablePath(), headless: true, args: [...args, '--no-sandbox', '--no-zygote', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking'], ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) });
  }
  const start = sandbox => chromium.launch({ args, chromiumSandbox: sandbox, ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) });
  /* Use Chromium's own sandbox where the machine allows it */
  return browser = ONLINE ? await start(true).catch(() => { console.log('Chromium sandbox is not available here.'); return start(false); }) : await start(false);
};
export class Friendly extends Error {}

/* Adverts and visitor counters. Online they are skipped: news sites load dozens, and the free server runs out of memory */
const ADS = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.com|google-analytics\.com|googletagmanager\.com|googletagservices\.com|imasdk\.googleapis\.com|amazon-adsystem\.com|taboola\.com|outbrain\.com|criteo\.(com|net)|pubmatic\.com|rubiconproject\.com|adnxs\.com|openx\.net|smartadserver\.com|scorecardresearch\.com|chartbeat\.(com|net)|hotjar\.com|clarity\.ms|connect\.facebook\.net|moatads\.com|3lift\.com|casalemedia\.com|media\.net|izooto\.com|colombiaonline\.com|vdo\.ai|teads\.tv|mgid\.com|adsafeprotected\.com)$/;
const skip = r => { if (!ONLINE) return false; if (r.resourceType() === 'media') return true; try { return ADS.test(new URL(r.url()).hostname); } catch { return false; } };

class Heavy extends Error { }
class Moved extends Error { constructor(to) { super('moved'); this.to = to; } }
export async function capture(url, dir, say = () => {}) {
  /* A heavy 3D scene can jam the browser at any step, not only while it is copied. So all the 3D work shares one
     deadline. When it runs out, a fresh browser opens the page again with 3D drawing switched off. */
  const go = async (to, follow) => {
    const run = { start: Date.now(), quiet: false };
    const talk = (...a) => { if (!run.quiet) say(...a); };
    const jam = new Promise((_, no) => { run.jam = () => no(new Heavy()); });
    const work = once(to, dir, talk, follow, run);
    try { return await Promise.race([work, jam]); }
    catch (e) {
      if (!(e instanceof Heavy)) throw e;
      run.quiet = true; work.catch(() => {});
      console.log(`3D too heavy after ${Math.round((Date.now() - run.start) / 1000)} s, opening the page again without it.`);
      say('The 3D scene is too heavy, so carrying on with the page');
      await shut(run.browser);
      const data = await once(to, dir, say, false, { flat: true, model: run.model, painted: run.painted, meshes: run.meshes });
      return data;
    } finally { clearTimeout(run.timer); }
  };
  try { return await go(url, true); }
  catch (e) { if (e instanceof Moved) return go(e.to, false); throw e; } // an empty first page that sends visitors on
}

async function once(url, dir, say, follow, run = {}) {
  const b = await launch(); await polite();
  const ctx = await b.newContext({ viewport: { width: WIDTH, height: 860 }, deviceScaleFactor: SCALE, reducedMotion: 'reduce', serviceWorkers: 'block', bypassCSP: true, acceptDownloads: false }).catch(async e => { await shut(b); throw e; });
  try {
    /* Every request the page makes is checked too, not only the first address */
    let settled = false, page, wanted = null;
    await ctx.route('**/*', async r => {
      const q = r.request();
      /* Once the work starts the page must stay put: no refreshing itself or moving to another address */
      if (settled && q.isNavigationRequest() && q.frame() === page?.mainFrame()) { wanted = q.url(); return r.abort('aborted').catch(() => {}); }
      if (skip(q)) return r.abort('blockedbyclient').catch(() => {});
      return (await allowed(q.url())) ? r.continue().catch(() => {}) : r.abort().catch(() => {});
    });
    /* Live connections go through the same address check as everything else */
    await ctx.routeWebSocket('**/*', async ws => { if (await allowed(ws.url().replace(/^ws/, 'http'))) ws.connectToServer(); else ws.close(); });
    run.browser = b;
    /* 3D still "works" for the page's own code, so nothing in it breaks; it just draws nothing */
    if (run.flat) await ctx.addInitScript(() => { for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (G) for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (G.prototype[k]) G.prototype[k] = () => { }; });
    await ctx.addInitScript(hook); await ctx.addInitScript(watch);
    await ctx.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, o) { this.__td = type; return get.call(this, type, /webgl/.test(type) ? { ...o, preserveDrawingBuffer: true } : o); };
    });
    page = await ctx.newPage();
    /* Backstop for computers where names couldn't be looked up: check where the browser really connected */
    /* If even the main page arrives from a private address, the whole connection runs through a VPN, proxy or
       antivirus on this computer, so addresses can't be judged. Only a page that arrives directly can be caught straying. */
    let strayed = null, direct = null, main = null;
    if (!LOCAL && !PROXY) page.on('response', async r => {
      const a = (await r.serverAddr().catch(() => null))?.ipAddress?.replace(/^\[|\]$/g, ''); if (!a) return;
      if (r.request() === main) { direct = isPublic(a); if (!direct && ONLINE) strayed ??= a; if (!direct) console.log(`The page came through ${a}, probably a VPN, proxy or antivirus, so the address check is skipped for ${new URL(url).hostname}.`); return; }
      if (!isPublic(a) && direct !== false) strayed ??= `${new URL(r.url()).hostname} (${a})`;
    });
    page.on('request', r => { if (!main && r.isNavigationRequest() && r.frame() === page.mainFrame()) main = r; });
    const stop = () => { if (strayed && (ONLINE || direct === true)) { console.log(`Stopped: the page loaded something from ${strayed}`); throw new Friendly('That site sent the browser to a private address, so it was stopped.'); } };
    page.on('dialog', d => d.dismiss().catch(() => {}));
    /* The site's own errors, shown in the black window when something gets stuck */
    const trouble = [], note = t => { if (trouble.length < 12 && !trouble.includes(t)) trouble.push(t); };
    page.on('pageerror', e => note('Script error: ' + String(e.message).split('\n')[0].slice(0, 160)));
    page.on('console', m => { if (m.type() === 'error') note('Console: ' + m.text().split('\n')[0].slice(0, 160)); });
    page.on('requestfailed', q => note(`Failed to load ${q.url().slice(0, 110)} (${q.failure()?.errorText || 'error'})`));
    page.on('response', q => { if (q.status() >= 400) note(`${q.status()} for ${q.url().slice(0, 120)}`); });
    page.on('websocket', w => { w.on('close', () => note('Live connection closed: ' + w.url().slice(0, 100))); });
    const report = () => { if (trouble.length) console.log(`\nWhat ${new URL(url).hostname} reported while loading:\n  - ` + trouble.join('\n  - ') + '\n'); };
    /* Download activity, so we can tell a loading screen from a finished scene */
    /* Stylesheets, kept as text: the page itself isn't allowed to read ones from other addresses */
    const sheets = {}; let sheetSize = 0; page.on('response', async q => { if (q.request().resourceType() !== 'stylesheet' || sheetSize > 3e6) return; const t = await q.text().catch(() => ''); if (t && sheetSize + t.length < 4e6) { sheets[q.url()] = t; sheetSize += t.length; } });
    const asked = []; page.on('request', q => { if (q.url().startsWith('https://fonts.googleapis.com/css') && asked.length < 5) asked.push(q.url()); });
    const net = { open: new Map(), last: Date.now() };
    page.on('request', q => { net.open.set(q, Date.now()); net.last = Date.now(); });
    for (const ev of ['requestfinished', 'requestfailed']) page.on(ev, q => { net.open.delete(q); net.last = Date.now(); });
    let landed = null; page.on('response', q => { if (q.request().isNavigationRequest() && q.request().frame() === page.mainFrame() && !(q.status() >= 300 && q.status() < 400)) landed = q; });
    say('Opening the site');
    let res;
    const visit = u => page.goto(u, { waitUntil: 'domcontentloaded', timeout: 30000 });
    /* A few older sites answer only on http */
    try { res = await visit(url).catch(e => { if (/^https:/.test(url) && /ERR_(CONNECTION_REFUSED|SSL|CONNECTION_RESET)/.test(e.message)) return visit(url.replace(/^https:/, 'http:')); throw e; }); }
    catch (e) { if (/Download is starting/i.test(e.message)) throw new Friendly('That link is a file, not a web page.'); throw new Friendly(/Timeout/.test(e.message) ? 'That site took too long to answer.' : 'I couldn’t open that address. Check the link and try again.'); }
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    stop();
    /* Some sites open one page and then jump to another (a language or mobile version). Follow until it stops moving. */
    let title = '';
    for (let i = 0; ; i++) {
      try { await page.waitForLoadState('domcontentloaded', { timeout: 15000 }); await page.waitForTimeout(400); title = await page.title(); await page.evaluate(() => document.body?.childElementCount); settled = true; await page.evaluate(() => 0); break; }
      catch (e) { settled = false; if (i >= 4 || !/context was destroyed|navigat|Timeout/i.test(e.message)) throw e; await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); }
    }
    res = landed || res; stop();
    if (/just a moment|attention required|access denied|are you a robot|verify you are human/i.test(title) || [401, 403, 429, 503].includes(res?.status())) throw new Friendly('That site doesn’t allow automated visits, so it can’t be taken apart here.');
    if (res && res.status() >= 400) throw new Friendly(`That page answered with an error (${res.status()}).`);

    /* A page that scrolls inside a box instead of the window: let the box grow so the whole page shows */
    await page.evaluate(() => {
      if (document.documentElement.scrollHeight > innerHeight + 200) return;
      const box = [...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 200 && e.clientHeight > innerHeight * .5 && e.clientWidth > innerWidth * .5; }).sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
      if (!box) return;
      for (let e = box; e && e !== document.documentElement; e = e.parentElement) { e.style.setProperty('height', 'auto', 'important'); e.style.setProperty('max-height', 'none', 'important'); e.style.setProperty('overflow', 'visible', 'important'); if (getComputedStyle(e).position === 'fixed') e.style.setProperty('position', 'relative', 'important'); }
      document.documentElement.style.setProperty('height', 'auto', 'important'); document.documentElement.style.setProperty('overflow', 'visible', 'important');
    }).catch(() => {});
    /* A first look at the page, for the waiting screen */
    const first = await page.screenshot({ type: 'jpeg', quality: 55, scale: 'css', timeout: 5000 }).catch(() => null);
    say('Scrolling to the end so everything loads', first && { shot: first.toString('base64') });
    await page.evaluate(async max => { const wait = ms => new Promise(r => setTimeout(r, ms));
      /* The page can grow while it loads, so its length is read again at every step */
      for (let y = 0; y < Math.min(max, document.documentElement.scrollHeight); y += 450) { scrollTo(0, y); await wait(140); }
      const t0 = Date.now(); while (Date.now() - t0 < 5000 && [...document.images].some(i => !i.complete && i.getBoundingClientRect().top + scrollY < max)) await wait(200);
      /* Scripts that swap in the real pictures may have started late, so pass over the page once more, quickly */
      document.querySelectorAll('img[loading=lazy]').forEach(i => { i.loading = 'eager'; });
      for (let y = 0; y < Math.min(max, document.documentElement.scrollHeight); y += 700) { scrollTo(0, y); await wait(60); }
      const t1 = Date.now(); while (Date.now() - t1 < 3000 && [...document.images].some(i => !i.complete && i.getBoundingClientRect().top + scrollY < max)) await wait(200);
      scrollTo(0, 0); await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3000))]); await new Promise(r => setTimeout(r, 700)); }, MAX_H);
    await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;scroll-behavior:auto!important;caret-color:transparent!important}' }).then(t => t.evaluate(e => { e.id = 'td-calm'; })).catch(() => {});
    /* Pop-ups, cookie bars and chat bubbles float over the page. Hide them; nothing is clicked or accepted. */
    await page.evaluate(() => { for (const e of document.body.querySelectorAll('*')) { const s = getComputedStyle(e); if (s.position !== 'fixed' && s.position !== 'sticky') continue; const r = e.getBoundingClientRect(), id = (e.id + ' ' + (e.className?.baseVal ?? e.className)).toLowerCase(); const top = r.top < 60 && r.height < 200 && r.width > innerWidth * .5; if (e.querySelector('canvas') || e.localName === 'canvas') continue;
      /* A menu fixed down one side is part of the page: keep it, but pin it to the top */
      if (s.position === 'fixed' && r.height > innerHeight * .7 && r.width > 110 && r.width < innerWidth * .4 && (r.left < 5 || r.right > innerWidth - 5) && e.querySelectorAll('a').length > 3) { e.style.cssText += `;position:absolute!important;top:0!important;bottom:auto!important;height:${r.height}px!important;width:${r.width}px!important`; continue; } if (/cookie|consent|gdpr|modal|popup|intercom|chat/.test(id) || (s.position === 'fixed' && !top)) e.style.setProperty('display', 'none', 'important'); } });

    /* 3D sites keep loading after the page says it's done. Wait until objects stop appearing. */
    const big3d = () => page.evaluate(() => [...document.querySelectorAll('canvas')].some(c => /webgl|webgpu/.test(c.__td || '') && c.getBoundingClientRect().width * c.getBoundingClientRect().height > innerWidth * innerHeight * .25)).catch(() => false);
    let flatOnly = false, c3 = await page.evaluate(census).catch(() => null);
    if (run.flat) c3 = null;
    else if (c3?.scenes || await big3d()) {
      run.timer = setTimeout(run.jam, Math.max(5000, (ONLINE ? 85000 : 260000) - (Date.now() - run.start)));
      /* A loading screen can sit still while the real world downloads or is being unpacked. So "finished" needs:
         no new objects, no file still downloading, and a page that answers quickly. A scene with only a few objects
         is probably still a loading screen, so it has to stay quiet for longer. */
      say('Waiting for the 3D scene to finish loading');
      const t0 = Date.now(), LIMIT = ONLINE ? 50000 : 100000; let calm = 0, last = -1;
      while (Date.now() - t0 < LIMIT) {
        await page.waitForTimeout(1000);
        const q0 = Date.now(); c3 = await page.evaluate(census).catch(() => c3); const lag = Date.now() - q0;
        const n = c3 ? c3.meshes * 1e6 + c3.verts : 0, now = Date.now();
        const open = [...net.open.values()].filter(t => now - t < 45000).length; // ignore connections that never end
        calm = n === last && !open && now - net.last > 1500 && lag < 600 ? calm + 1 : 0; last = n;
        const few = !c3?.scenes ? 5 : c3.meshes <= 12 ? 12 : 4, s = Math.round((now - t0) / 1000);
        say(`Loading the 3D scene: ${s} s, ${c3?.meshes || 0} objects so far`);
        /* Nothing but painted flat sheets for a while: there is no scene to wait for, so stop the drawing here and now */
        if (s >= 6 && c3?.meshes && !c3.solid && !open) { flatOnly = true; break; }
        if (calm >= few) break;
      }
    }
    if (c3?.scenes) console.log(`3D scene: ${c3.meshes} objects after waiting.`), report();
    if (flatOnly) {
      await Promise.race([page.evaluate(() => { window.requestAnimationFrame = () => 0; for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (G) for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (G.prototype[k]) G.prototype[k] = () => { }; }).catch(() => {}), new Promise(r => setTimeout(r, 20000))]);
      run.painted = true; c3 = null;
    }
    say('Finding the parts');
    /* From here on the page must not change: the parts are measured once, then photographed several times.
       Animations jump to their end, pictures appear at once, and the page's own scripts are switched off.
       (A 3D scene still needs its scripts until it has been copied.) */
    const cdp = await ctx.newCDPSession(page).catch(() => null);
    const still = () => cdp?.send('Emulation.setScriptExecutionDisabled', { value: true }).catch(() => {});
    await page.evaluate(async () => {
      for (const a of document.getAnimations()) try { a.effect?.getComputedTiming().endTime === Infinity ? a.pause() : a.finish(); } catch { }
      for (const i of document.images) i.decoding = 'sync';
      await Promise.race([Promise.allSettled([...document.images].filter(i => i.complete && i.naturalWidth).map(i => i.decode())), new Promise(r => setTimeout(r, 5000))]);
    }).catch(() => {});
    if (!c3?.meshes) await still();
    const data = await page.evaluate(inspect, { maxH: MAX_H, maxParts: 260 });
    if (!data.parts.length && follow) { for (let i = 0; i < 8 && !wanted; i++) await page.waitForTimeout(500); if (wanted) throw new Moved(wanted); }
    if (!data.parts.length) throw new Friendly('I couldn’t find any parts on that page. It may need a sign-in.');

    const backdrop = () => { data.painted = true; for (const p of data.parts) if (p.name === '3D scene') p.name = 'Live background'; };
    if (run.painted) backdrop();
    await mkdir(dir, { recursive: true });
    /* Copy the real 3D scene, if the site made one with Three.js */
    if (c3?.meshes) {
      say('Copying the 3D scene');
      run.meshes = c3.meshes;
      /* Stop the site's own redrawing first: without a graphics card it leaves no time for anything else. */
      const model = await (async () => {
        await page.evaluate(() => { window.requestAnimationFrame = () => 0; if (window.__tdQuiet) return; window.__tdQuiet = 1; for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (G) for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (G.prototype[k]) G.prototype[k] = () => { }; });
        return page.evaluate(extract, { maxVerts: ONLINE ? 350000 : 700000, maxTex: ONLINE ? 12 : 24, texSize: ONLINE ? 512 : 768 });
      })().catch(e => { console.log('Could not copy the 3D scene:', e.message.split('\n')[0]); return null; });
      /* Many sites only use 3D code to paint a moving background on a flat sheet. That has nothing to take apart. */
      const sheet = p => /shader/i.test(p.material) && p.tex < 0 && (p.shape === 'Plane' || p.tris <= 2);
      if (model && model.pieces.every(sheet)) { run.painted = true; backdrop(); await page.evaluate(() => { delete window.__tdBin; }); }
      else if (model) {
        const parts64 = [];
        for (let i = 0; i < model.b64; i += 4e6) parts64.push(await page.evaluate(([a, b]) => window.__tdBin.slice(a, b), [i, i + 4e6]));
        await page.evaluate(() => { delete window.__tdBin; });
        await writeFile(path.join(dir, 'scene.bin'), Buffer.from(parts64.join(''), 'base64'));
        delete model.b64;
        await writeFile(path.join(dir, 'scene.json'), JSON.stringify(model));
        data.model = { objects: model.pieces.length, verts: model.verts, skipped: model.skipped }; run.model = data.model; // kept even if the page has to be opened again
        /* The objects are safe now. If the rest still jams, don't wait for the full deadline */
        if (ONLINE && run.timer) { clearTimeout(run.timer); run.timer = setTimeout(run.jam, 12000); }
      }
    }
    /* 3D and animated canvases redraw forever, and without a graphics card a screenshot can wait for ever.
       Freeze each one as a still picture, then stop the page's drawing loop. */
    await page.evaluate(() => {
      for (const c of document.querySelectorAll('canvas')) {
        const r = c.getBoundingClientRect(); if (r.width < 40 || r.height < 40) continue;
        let src; try { src = c.toDataURL('image/webp', .92); } catch { continue; }
        /* The picture takes the canvas's exact place: same box, same position rules, same layer */
        const img = document.createElement('img'), cs = getComputedStyle(c); img.src = src;
        for (const p of ['position', 'top', 'left', 'right', 'bottom', 'margin', 'z-index', 'transform', 'transform-origin', 'float', 'grid-area', 'flex', 'align-self', 'justify-self', 'border-radius', 'vertical-align']) img.style.setProperty(p, cs.getPropertyValue(p));
        img.style.display = cs.display === 'inline' ? 'inline-block' : cs.display;
        img.style.width = r.width + 'px'; img.style.height = r.height + 'px'; img.style.objectFit = 'fill'; img.style.boxSizing = 'border-box';
        for (const a of c.attributes) if (a.name.startsWith('data-td')) img.setAttribute(a.name, a.value);
        c.before(img); c.style.setProperty('display', 'none', 'important');
      }
      window.requestAnimationFrame = () => 0;
      for (let i = setTimeout(() => { }, 0); i > 0; i--) { clearTimeout(i); clearInterval(i); } // nothing may move between photos
      document.querySelectorAll('video').forEach(v => v.pause());
    }).catch(() => {});
    await still();
    await page.waitForTimeout(300);
    stop();
    /* The code of every part, read while nothing moves */
    data.grab = await Promise.race([page.evaluate(grab).catch(e => { console.log('Copying the code:', e.message.split('\n')[0]); return null; }), new Promise(r => setTimeout(r, 25000, null))]);
    /* Very tall pages are photographed at normal size: at 1.5x they pass the browser's picture limit */
    const sharp = data.height <= 6000;
    /* In tiles, because one giant picture of a long page needs a lot of memory */
    const tiles = Math.ceil(data.height / TILE);
    data.over = data.parts.some(p => p.over); data.under = data.parts.some(p => p.under);
    let shot = 0; const shots = 3 + !!data.over + !!data.under;
    const shoot = async (name, hide) => {
      say(`Photographing layer ${++shot} of ${shots}`);
      await page.evaluate(css => {
        let t = document.getElementById('td-hide'); if (!t) { t = document.createElement('style'); t.id = 'td-hide'; document.documentElement.append(t); }
        t.textContent = css; void document.documentElement.offsetHeight;
      }, hide.map(s => `${s},${s} *{visibility:hidden!important}`).join(''));
      for (let i = 0; i < tiles; i++) await page.screenshot({ path: path.join(dir, `${name}-${i}.jpg`), type: 'jpeg', quality: 86, fullPage: true, clip: { x: 0, y: i * TILE, width: WIDTH, height: Math.min(TILE, data.height - i * TILE) }, animations: 'disabled', scale: sharp ? 'device' : 'css', timeout: 60000 });
    };
    await shoot('0', ['[data-td="1"]', '[data-td="2"]', '[data-td-over]']);
    if (data.over) await shoot('over', ['[data-td="1"]', '[data-td="2"]']);
    if (data.under) await shoot('under', ['[data-td="1"]:not([data-td-under])', '[data-td="2"]', '[data-td-over]']);
    await shoot('1', ['[data-td="2"]']);
    await shoot('2', []);
    clearTimeout(run.timer);
    if (run.flat) { if (run.painted) backdrop(); else if (run.model) data.model = run.model; else data.heavy = run.meshes || 1; }
    stop();
    /* The photos are done, so now the page can be read more deeply. If any of this fails, the capture is still good. */
    say('Reading how it moves and what it is built with');
    const soon = (job, ms) => Promise.race([job.catch(e => { console.log('Reading deeper:', e.message.split('\n')[0]); return null; }), new Promise(r => setTimeout(r, ms, null))]);
    await soon(page.emulateMedia({ reducedMotion: 'no-preference' }), 3000);
    await soon(page.evaluate(() => { document.getElementById('td-calm')?.remove(); }), 3000);
    const moves = await soon(page.evaluate(motionOf, sheets), 14000);
    for (const [i, m] of Object.entries(moves || {})) if (data.parts[i]) data.parts[i].motion = m;
    const extra = data.grab && await soon(page.evaluate(grabMotion), 11000); if (extra) Object.assign(data.grab, extra);
    data.fonts = Object.keys(sheets).concat(asked).filter(u => /^https:\/\/fonts\.googleapis\.com\/css/.test(u)).filter((u, i, a) => a.indexOf(u) === i).slice(0, 5);
    data.built = await soon(page.evaluate(builtWith, landed ? await landed.allHeaders().catch(() => ({})) : {}), 6000);
    data.style = await soon(page.evaluate(styleOf, data.height), 8000);
    Object.assign(data, { url, tile: TILE, tiles, scale: sharp ? SCALE : 1, cut: data.full > MAX_H + 40, made: Date.now() });
    await writeFile(path.join(dir, 'site.json'), JSON.stringify(data));
    return data;
  } finally { if (!ONLINE) await ctx.close().catch(() => {}); if (ONLINE) await shut(b); }
}
/* Drawing 3D without a graphics card can take the whole processor, and then the visitor's connection starves and drops.
   So online the browser gets the lowest priority. Every thread is set, and whatever it starts later inherits it. */
const polite = async () => {
  if (!ONLINE) return;
  for (const pid of (await readdir('/proc').catch(() => [])).filter(p => /^\d+$/.test(p))) {
    const name = await readFile(`/proc/${pid}/comm`, 'utf8').catch(() => ''); if (!/chrom|headless/i.test(name)) continue;
    for (const thread of await readdir(`/proc/${pid}/task`).catch(() => [])) try { os.setPriority(+thread, 19); } catch { }
  }
};
/* Browsers this program started that are running right now (Linux only) */
const running = async () => {
  const found = [];
  for (const pid of (await readdir('/proc').catch(() => [])).filter(p => /^\d+$/.test(p))) {
    const stat = await readFile(`/proc/${pid}/stat`, 'utf8').catch(() => ''), [, name, rest] = stat.match(/\((.*)\) (.*)/s) || [];
    if (!/chrom|headless/i.test(name || '')) continue;
    const [, parent, group] = rest.split(' ').map(Number); if (parent === process.pid) found.push(group === +pid ? -pid : +pid);
  }
  return found;
};
/* Each browser is closed once, however many times it is asked for */
const closing = new WeakMap();
const shut = b => {
  if (b === browser) browser = null; if (!b) return Promise.resolve();
  if (!closing.has(b)) closing.set(b, (async () => {
    const old = ONLINE ? await running() : []; // noted now, so a browser started later is never touched
    const closed = await Promise.race([b.close().then(() => true, () => true), new Promise(r => setTimeout(r, 6000, false))]);
    /* A jammed browser ignores being closed and keeps the processor busy, so end it */
    if (!closed) for (const pid of old) try { process.kill(pid, 'SIGKILL'); console.log('Ended a jammed browser.'); } catch { }
  })());
  return closing.get(b);
};
export const closeBrowser = () => shut(browser);

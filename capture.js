import { chromium } from 'playwright';
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { inspect } from './inpage.js';
import { hook, census, extract } from './scene3d.js';
import { grab, grabMotion } from './grab.js';
import { watch, builtWith, motionOf, styleOf } from './deep.js';
import { clock, canvases, visit, plan, tidy, keep, giveBack, join, soften, film, shootFilm, endFilm, settleIn } from './live.js';
import { listen, record, stroll, gather, place } from './motion.js';
import { allowed, isPublic, LOCAL, ONLINE, PROXY } from './guard.js';

const WIDTH = 1200, TILE = 1500, MAX_H = ONLINE ? 10000 : 14000, SCALE = ONLINE ? 1 : 1.5, VIEW = 860;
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
      const data = await once(to, dir, say, false, { flat: true, start: run.start, model: run.model, painted: run.painted, meshes: run.meshes, live: run.live });
      return data;
    } finally { clearTimeout(run.timer); }
  };
  try { return await go(url, true); }
  catch (e) { if (e instanceof Moved) return go(e.to, false); throw e; } // an empty first page that sends visitors on
}

async function once(url, dir, say, follow, run = {}) {
  const b = await launch(); await polite();
  const ctx = await b.newContext({ viewport: { width: WIDTH, height: VIEW }, deviceScaleFactor: SCALE, reducedMotion: 'reduce', serviceWorkers: 'block', bypassCSP: true, acceptDownloads: false }).catch(async e => { await shut(b); throw e; });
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
    if (run.flat) await ctx.addInitScript(() => { window.__tdFlat = true; });
    await ctx.addInitScript(clock); await ctx.addInitScript(hook); await ctx.addInitScript(watch); await ctx.addInitScript(listen);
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
      run.timer = setTimeout(run.jam, Math.max(5000, (ONLINE ? 140000 : 330000) - (Date.now() - run.start)));
      /* A loading screen can sit still while the real world downloads or is being unpacked. So "finished" needs:
         no new objects, no file still downloading, and a page that answers quickly. A scene with only a few objects
         is probably still a loading screen, so it has to stay quiet for longer. */
      say('Waiting for the 3D scene to finish loading');
      const t0 = Date.now(), LIMIT = ONLINE ? 45000 : 100000; let calm = 0, last = -1;
      while (Date.now() - t0 < LIMIT) {
        await page.waitForTimeout(1000);
        const q0 = Date.now(), stuck = setTimeout(run.jam, ONLINE ? 45000 : 120000); c3 = await page.evaluate(census).catch(() => c3); clearTimeout(stuck); const lag = Date.now() - q0 - await page.evaluate(() => window.__tdClock?.cost || 0).catch(() => 0); // one slow picture is not a page still loading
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
    if (flatOnly) { run.painted = true; c3 = null; }
    await mkdir(dir, { recursive: true });
    if (!run.flat) await portrait(page, dir, say, run).catch(e => { console.log('Photographing the live drawings:', e.message.split('\n')[0]); });
    /* Copy the real 3D scene, if the site made one with Three.js. The page's own drawing is already on hold. */
    if (c3?.meshes) {
      say('Copying the 3D scene');
      run.meshes = c3.meshes; let model = null;
      try { model = await page.evaluate(extract, { maxVerts: ONLINE ? 350000 : 700000, maxTex: ONLINE ? 12 : 24, texSize: ONLINE ? 512 : 768 }); } catch (e) { console.log('Could not copy the 3D scene:', e.message.split('\n')[0]); }
      /* Many sites only use 3D code to paint a moving background on a flat sheet. That has nothing to take apart. */
      const sheet = p => /shader/i.test(p.material) && p.tex < 0 && (p.shape === 'Plane' || p.tris <= 2);
      if (model && model.pieces.every(sheet)) { run.painted = true; await page.evaluate(() => { delete window.__tdBin; }); }
      else if (model) {
        const parts64 = [];
        for (let i = 0; i < model.b64; i += 4e6) parts64.push(await page.evaluate(([a, b]) => window.__tdBin.slice(a, b), [i, i + 4e6]));
        await page.evaluate(() => { delete window.__tdBin; });
        await writeFile(path.join(dir, 'scene.bin'), Buffer.from(parts64.join(''), 'base64'));
        delete model.b64;
        await writeFile(path.join(dir, 'scene.json'), JSON.stringify(model));
        run.model = { objects: model.pieces.length, verts: model.verts, skipped: model.skipped }; // kept even if the page has to be opened again
      }
    }
    say('Finding the parts');
    /* From here on the page must not change: the parts are measured once, then photographed several times.
       Animations jump to their end, pictures appear at once, and the page's own scripts are switched off. */
    const cdp = await ctx.newCDPSession(page).catch(() => null);
    const still = () => cdp?.send('Emulation.setScriptExecutionDisabled', { value: true }).catch(() => {});
    await page.evaluate(async () => {
      for (const a of document.getAnimations()) try { a.effect?.getComputedTiming().endTime === Infinity ? a.pause() : a.finish(); } catch { }
      for (const i of document.images) i.decoding = 'sync';
      await Promise.race([Promise.allSettled([...document.images].filter(i => i.complete && i.naturalWidth).map(i => i.decode())), new Promise(r => setTimeout(r, 5000))]);
    }).catch(() => {});
    /* Live drawings would go on for ever, and without a graphics card a screenshot can wait for ever. Put their pictures in their place. */
    const drawn = await page.evaluate(() => document.querySelectorAll('canvas').length).catch(() => 0);
    if (drawn) {
      await page.evaluate(visit, { y: 0, settle: run.flat ? 0 : 900, draw: false }).catch(() => {});
      await dress(page, run).catch(e => console.log('Placing the pictures:', e.message.split('\n')[0]));
    }
    if (process.env.VERCEL_ENV === 'preview' || process.env.DBG) console.log(await page.evaluate(() => { const out = []; (function go(e, d) { if (d > 6 || out.length > 90) return; for (const k of e.children) { if (/^(script|style|link|noscript|template)$/.test(k.localName)) continue; const r = k.getBoundingClientRect(), s = getComputedStyle(k); out.push('.'.repeat(d) + k.localName + '#' + k.id + '.' + String(k.className?.baseVal ?? k.className).slice(0, 30) + ' ' + [r.x, r.y, r.width, r.height].map(Math.round) + ' ' + s.position + ' ' + s.display + ' ' + s.visibility + ' o' + s.opacity); if (!/^(h\d|p|a|button|ul|svg)$/.test(k.localName)) go(k, d + 1); } })(document.body, 0); return out.join('\n'); }));
    await still();
    const data = await page.evaluate(inspect, { maxH: MAX_H, maxParts: 260 });
    if (!data.parts.length && follow) { for (let i = 0; i < 8 && !wanted; i++) await page.waitForTimeout(500); if (wanted) throw new Moved(wanted); }
    if (!data.parts.length) throw new Friendly('I couldn’t find any parts on that page. It may need a sign-in.');

    if (run.painted) data.painted = true;
    if (run.model) data.model = run.model;
    if (run.live?.clips.length) data.clips = run.live.clips.filter(c => c.y < data.height - 60);
    /* Nothing may move between photos */
    await page.evaluate(() => {
      window.requestAnimationFrame = () => 0;
      for (let i = setTimeout(() => { }, 0); i > 0; i--) { clearTimeout(i); clearInterval(i); }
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
    if (run.flat && !run.painted && !run.model) data.heavy = run.meshes || 1;
    stop();
    /* The photos are done, so now the page can be read more deeply. If any of this fails, the capture is still good. */
    say('Reading how it moves and what it is built with');
    const soon = (job, ms) => Promise.race([job.catch(e => { console.log('Reading deeper:', e.message.split('\n')[0]); return null; }), new Promise(r => setTimeout(r, ms, null))]);
    await soon(page.emulateMedia({ reducedMotion: 'no-preference' }), 3000);
    await soon(page.evaluate(() => { document.getElementById('td-calm')?.remove(); }), 3000);
    const moves = await soon(page.evaluate(motionOf, sheets), 14000);
    for (const [i, m] of Object.entries(moves || {})) if (data.parts[i]) data.parts[i].motion = m;
    /* What scripts move, from a second visit with motion switched on */
    const more = await scripted(ctx, page, url, { maxH: Math.max(data.height, run.live?.reach || 0), late: Date.now() - (run.start || Date.now()), say }).catch(e => { console.log('Watching the scripts:', e.message.split('\n')[0]); return null; });
    if (more) console.log(`Scripts move ${Object.keys(more).length} parts.`);
    for (const [i, m] of Object.entries(more || {})) if (data.parts[i]) { const l = data.parts[i].motion ??= []; for (const x of m) { const y = l.find(y => x.text.startsWith(y.text)); if (y) y.text = x.text; else if (l.length < 8) l.push(x); } }
    const extra = data.grab && await soon(page.evaluate(grabMotion), 11000); if (extra) Object.assign(data.grab, extra);
    data.fonts = Object.keys(sheets).concat(asked).filter(u => /^https:\/\/fonts\.googleapis\.com\/css/.test(u)).filter((u, i, a) => a.indexOf(u) === i).slice(0, 5);
    data.built = await soon(page.evaluate(builtWith, landed ? await landed.allHeaders().catch(() => ({})) : {}), 6000);
    data.style = await soon(page.evaluate(styleOf, data.height), 8000);
    Object.assign(data, { url, tile: TILE, tiles, scale: sharp ? SCALE : 1, cut: data.full > MAX_H + 40, made: Date.now() });
    await writeFile(path.join(dir, 'site.json'), JSON.stringify(data));
    return data;
  } finally { if (!ONLINE) await ctx.close().catch(() => {}); if (ONLINE) await shut(b); }
}

/* Live drawings: a photo at every stop down the page, then short films, as far as the time allows.
   The page only draws when it is told to, so even a very heavy scene can't jam the browser here. */
async function portrait(page, dir, say, run) {
  /* One picture that never comes back means the browser is stuck after all */
  const safe = job => { let t; const late = new Promise((_, no) => { t = setTimeout(() => { run.jam?.(); no(new Error('one picture took too long')); }, ONLINE ? 30000 : 60000); }); return Promise.race([job, late]).finally(() => clearTimeout(t)); };
  const ask = (f, a) => safe(page.evaluate(f, a));
  await ask(() => window.__tdClock.hold());
  const list = await ask(canvases, { maxH: MAX_H }); if (!list.length) return;
  const t0 = Date.now(), T = ONLINE ? 50000 : 120000, left = () => T - (Date.now() - t0), pinned = list.filter(c => c.pin), own = list.filter(c => !c.pin), live = run.live = { list, bands: [], kept: {}, clips: [], reach: 0 };
  if (pinned.length) await stops(ask, live);
  await ask(() => document.querySelectorAll('[data-td-pin]').forEach(e => e.removeAttribute('data-td-pin')));
  const beside = c => Math.max(0, Math.round(c.y - Math.max(0, VIEW - c.h) / 2)), bands = live.bands, N = bands.length;
  const take = async (c, band) => { const p = await ask(keep, { n: c.n, band }).catch(() => null); if (p) (live.kept[c.n] ??= []).push(p); };
  say('Photographing the live drawing');
  /* The opening of a scene (a fade, a camera flying in) plays first, without being drawn */
  await ask(visit, { y: 0, settle: 5000, draw: false }); let cost = 0, soft = false;
  if (N) {
    let a = Date.now(); cost = await ask(visit, { y: bands[0].y }); for (const c of pinned) await take(c, 0); let each = Date.now() - a;
    const once = cost > 700;
    /* Extremely slow: the first screen is sharp, the rest is drawn with fewer dots */
    if (cost > 1500 && N > 1) { await ask(soften, { on: true }); a = Date.now(); await ask(visit, { y: bands[1].y, once }); for (const c of pinned) await take(c, 1); each = Date.now() - a; soft = true; }
    /* Too slow for every stop? Then visit fewer, evenly spread */
    const can = Math.max(2, Math.floor(Math.min(T * .6, left() - T * .3) / (once && !soft ? each * .6 : each))), go = N <= can ? bands.map((_, i) => i) : [...new Set(Array.from({ length: can }, (_, i) => Math.round(i * (N - 1) / (can - 1))))];
    for (const i of go.slice(1)) {
      if (soft && i === 1) continue; if (left() < T * .25) break;
      say(`Photographing the live drawing: stop ${go.indexOf(i) + 1} of ${go.length}`);
      await ask(visit, { y: bands[i].y, once }); for (const c of pinned) await take(c, i);
    }
  }
  for (const c of own) { if (left() < T * .25) break; cost = Math.max(cost, await ask(visit, { y: beside(c), settle: 600 })); await take(c, 0); }
  /* Films. The first screen matters most, then the drawings with a place of their own, then the rest of the way down */
  if (await ask(async () => { await window.__tdClock.step(34, false); return window.__tdClock.busy; })) {
    const main = pinned.filter(c => live.kept[c.n]), todo = [...main.map(c => [c, 0]), ...own.filter(c => live.kept[c.n]).map(c => [c, -1]), ...bands.slice(1).flatMap((_, i) => main.slice(0, 1).map(c => [c, i + 1]))].slice(0, ONLINE ? 3 : 8);
    if (cost > 120 && !soft && todo.length) await ask(soften, { on: true });
    for (const [c, i] of todo) {
      if (left() < 3000) break;
      say(`Filming the live drawing${todo.length > 1 ? `: ${live.clips.length + 1} of ${todo.length}` : ''}`);
      const slow = await ask(visit, { y: i < 0 ? beside(c) : bands[i].y, settle: 900, once: cost > 700 }), count = Math.min(28, Math.floor(left() / Math.max(1, slow * 1.15))); if (count < 9) break;
      const fps = count >= 22 ? 10 : 8, f = await ask(film, { n: c.n, count, fps, wide: ONLINE ? 480 : 640 }); if (!f || f.H < 10) continue;
      while (await ask(shootFilm, { ms: 1500 }) < count && left() > -4000);
      const got = await ask(endFilm).catch(() => null); if (!got || got.still || got.n < 9) continue;
      const file = `clip-${live.clips.length}.webp`; await writeFile(path.join(dir, file), Buffer.from(got.src.split(',')[1], 'base64'));
      live.clips.push({ file, canvas: c.n, band: i, x: Math.round(f.left), y: 0, w: Math.round(f.W), h: Math.round(f.H), fw: f.w, fh: f.h, cols: f.cols, n: got.n, fps, pin: !!c.pin });
    }
  }
  console.log(`Live drawings: ${Object.values(live.kept).flat().length} pictures, ${live.clips.length} films, ${Math.round(cost)} ms to draw one, ${Math.round((Date.now() - t0) / 1000)} s in all.`);
}
/* One view for each section, taken when that section fills the window. Very tall sections get several. */
async function stops(ask, live) {
  if (!await ask(inspect, { maxH: 1e6, bands: true })) return; const p = await ask(plan), bands = [];
  p.bands.forEach((d, i) => { if (i) { d.a = p.bands[i - 1].b; } else d.a = 0; }); p.bands.at(-1).b = Math.max(p.bands.at(-1).b, p.full);
  for (const [k, d] of p.bands.entries()) {
    if (d.a > MAX_H - 40 || bands.length > 24) break; const n = d.tucked ? 1 : Math.max(1, Math.round((d.b - d.a) / 1000)), h = (d.b - d.a) / n; live.reach = d.ob;
    for (let i = 0; i < n; i++) {
      const a = d.a + h * i; if (a > MAX_H - 40) break;
      /* A pinned section is looked at halfway through its runway; the very first screen as it opens */
      const y = Math.round(Math.min(Math.max(0, d.tucked ? (k ? d.oa + (d.ob - d.oa - VIEW) * .45 : d.oa) : d.oa + h * i + (h - VIEW) / 2), Math.max(0, p.was - VIEW)));
      bands.push({ a, b: Math.min(a + h, MAX_H), y, top: d.tucked ? d.a : Math.max(0, d.a + y - d.oa), join: i > 0 });
    }
  }
  live.bands = bands; live.count = p.bands.length;
}
/* Give the page its final shape for the photos: no empty runways, and pictures in place of the live drawings */
async function dress(page, run) {
  const live = run.live; if (!live) return page.evaluate(settleIn, { pics: [] });
  if (live.bands.length) { if (run.flat) await page.evaluate(inspect, { maxH: 1e6, bands: true }); await page.evaluate(tidy); await page.evaluate(() => document.querySelectorAll('[data-td-pin]').forEach(e => e.removeAttribute('data-td-pin'))); }
  if (run.flat) await page.evaluate(giveBack, { kept: live.kept });
  const pics = [];
  for (const c of live.list) { const p = await page.evaluate(join, { n: c.n, maxH: MAX_H, bands: c.pin ? live.bands : null, free: c.pin === 'fixed' }).catch(() => null); if (p) pics.push({ n: c.n, pin: c.pin, live: c.live, painted: run.painted && c.live === 'webgl', ...p }); }
  for (const k of live.clips) k.y = Math.round(k.band >= 0 ? live.bands[k.band].top : pics.find(p => p.n === k.canvas)?.y || 0);
  await page.evaluate(settleIn, { pics });
  /* Sections further down may have asked for their pictures only just now */
  await page.evaluate(async max => { const t = Date.now(); while (Date.now() - t < 3000 && [...document.images].some(i => !i.complete && i.getBoundingClientRect().top + scrollY < max)) await new Promise(r => setTimeout(r, 150)); }, MAX_H);
}

/* The second visit. The first one asks for less motion, so nothing blurs in the photos; some sites then leave their animations out. */
async function scripted(ctx, first, url, { maxH, late, say }) {
  if (ONLINE && late > 185000) return null;
  const worth = await first.evaluate(() => !!(window.__tdAsked || /prefers-reduced-motion|transition|animation/.test(window.__tdCss || '') || window.gsap || document.querySelector('[data-aos],[style*="opacity"],[style*="transform"],[style*="translate"]'))).catch(() => false);
  if (!worth) return null; say('Watching what its scripts move');
  const page = await ctx.newPage(), ms = ONLINE ? 11000 : 16000;
  try {
    page.on('dialog', d => d.dismiss().catch(() => {})); await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => { window.__tdFlat = true; }); await page.addInitScript(record);
    const end = new Promise((_, no) => setTimeout(() => no(new Error('the second visit took too long')), ms + 14000)); end.catch(() => {});
    return await Promise.race([end, (async () => {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 12000 }); await page.waitForTimeout(300);
      await page.evaluate(stroll, { maxH, ms }); const list = await page.evaluate(gather); if (process.env.VERCEL_ENV === 'preview' || process.env.DBG) console.log('MOVES ' + JSON.stringify(await page.evaluate(() => ({ tracks: __tdLog.tracks.size, ready: __tdLog.ready.length, opened: __tdLog.opened, now: performance.now(), scrolls: __tdLog.scrolls.length, h: document.documentElement.scrollHeight }))) + '\n' + list.slice(0, 40).map(m => `${m.on} ${m.at.slice(-60)} "${m.text}" ${m.ms} ${JSON.stringify(m.frames[0]).slice(0, 90)}`).join('\n'));
      return await first.evaluate(`${place}(${JSON.stringify(list)})`);
    })()]);
  } finally { await page.close().catch(() => {}); }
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

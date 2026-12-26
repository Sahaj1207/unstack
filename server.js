import http from 'node:http';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { cp, readFile, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture, closeBrowser, Friendly } from './capture.js';
import { allowed, ONLINE } from './guard.js';

const root = path.dirname(fileURLToPath(import.meta.url)), DATA = process.env.DATA_DIR || path.join(root, 'data');
const PORT = process.env.PORT || 4321, HOST = process.env.HOST || (ONLINE ? '0.0.0.0' : '127.0.0.1'), DAY = 864e5, MAX_WAIT = ONLINE ? 4 : 8;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.bin': 'application/octet-stream' };
const VENDOR = { '/vendor/three.module.js': 'three/build/three.module.js', '/vendor/three.core.js': 'three/build/three.core.js', '/vendor/OrbitControls.js': 'three/examples/jsm/controls/OrbitControls.js' };

const VERSION = '7';
/* Everything printed in the window is also kept in data/log.txt */
mkdirSync(DATA, { recursive: true });
for (const k of ['log', 'error']) { const say = console[k]; console[k] = (...a) => { say(...a); try { appendFileSync(path.join(DATA, 'log.txt'), new Date().toLocaleTimeString() + '  ' + a.map(x => x?.stack || String(x)).join(' ') + '\n'); } catch { } }; }

/* One site at a time: opening websites is heavy work */
let tail = Promise.resolve(), waiting = 0;
const queue = job => { waiting++; const run = tail.then(job).finally(() => waiting--); tail = run.catch(() => {}); return run; };
const load = async id => JSON.parse(await readFile(path.join(DATA, id, 'site.json'), 'utf8'));

/* Public server only: a few new captures per visitor, a ceiling for everyone together, and old ones cleared out */
const visits = new Map(); let recent = [];
function tooMany(req) {
  if (!ONLINE) return '';
  const now = Date.now(), who = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
  const mine = (visits.get(who) || []).filter(t => now - t < 6e5); recent = recent.filter(t => now - t < 36e5);
  if (mine.length >= 4) return 'You’ve taken apart a few sites already. Try again in ten minutes, or run it on your own computer from GitHub.';
  if (recent.length >= 60) return 'This demo is very busy right now. Try again later, or run it on your own computer from GitHub.';
  mine.push(now); recent.push(now); visits.set(who, mine); if (visits.size > 5000) visits.clear(); return '';
}
async function tidy() {
  if (!ONLINE) return; const all = [];
  for (const id of await readdir(DATA).catch(() => [])) if (/^[a-f0-9]{16}$/.test(id)) all.push([id, (await load(id).catch(() => ({ made: 0 }))).made]);
  for (const [id] of all.sort((a, b) => b[1] - a[1]).slice(20)) await rm(path.join(DATA, id), { recursive: true, force: true });
}

async function teardown(req, res) {
  let body = ''; for await (const c of req) { body += c; if (body.length > 4000) return res.writeHead(413).end(); }
  let url, fresh = false; try { const ask = JSON.parse(body); fresh = ask.fresh === true; let s = String(ask.url).trim(); if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s; url = new URL(s); url.hash = ''; url.username = url.password = ''; } catch { }
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
  const send = o => res.write(JSON.stringify(o) + '\n');
  try {
    if (!url || !(await allowed(url.href))) throw new Friendly('That doesn’t look like a public website address.');
    const id = createHash('sha256').update(url.href).digest('hex').slice(0, 16);
    const old = await load(id).catch(() => null);
    if (!old || (fresh && (!ONLINE || Date.now() - old.made > 6e5)) || Date.now() - old.made > DAY) {
      const stop = tooMany(req); if (stop) throw new Friendly(stop);
      if (waiting >= MAX_WAIT) throw new Friendly('Too many sites are waiting. Try again in a minute.');
      if (waiting) send({ say: `Waiting for ${waiting} other site${waiting > 1 ? 's' : ''}` });
      /* Capture to one side first, so a failed or worse capture never replaces a good one */
      const side = path.join(DATA, id + '-new'), t0 = Date.now(); console.log(`Capturing ${url.href}`);
      const got = await queue(async () => { await rm(side, { recursive: true, force: true }); return capture(url.href, side, (say, more) => send({ say, ...more })); });
      const was = old?.model?.objects || 0, now = got.model?.objects || 0;
      console.log(`Done in ${Math.round((Date.now() - t0) / 1000)} s: ${got.parts.length} parts, ${now} 3D objects`);
      if (was > 20 && now < was / 4) { console.log(`Kept the earlier capture, which had ${was} 3D objects.`); send({ note: `This time only ${now} 3D objects loaded, so the earlier capture with ${was} was kept.` }); }
      else { await rm(path.join(DATA, id), { recursive: true, force: true }); await cp(side, path.join(DATA, id), { recursive: true }); }
      await rm(side, { recursive: true, force: true }); await tidy();
    }
    send({ id });
  } catch (e) {
    if (/crash|has been closed/i.test(e.message || '')) e = new Friendly(ONLINE ? 'That site is too heavy for this free demo. Run the tool on your own computer from GitHub to take it apart.' : 'That site is so heavy that the hidden browser crashed. Try again after closing some programs.');
    if (!(e instanceof Friendly)) console.error(e); send({ error: e instanceof Friendly ? e.message : 'Something went wrong while taking that site apart. Try another one.' }); }
  res.end();
}

async function gallery(res) {
  const out = [];
  for (const id of (await readdir(DATA).catch(() => [])).filter(n => n === 'sample' || (!ONLINE && /^[a-f0-9]{16}$/.test(n)))) try { const s = await load(id); out.push({ id, title: id === 'sample' ? 'Uttara Kites (sample)' : new URL(s.url).hostname.replace(/^www\./, '') + new URL(s.url).pathname.replace(/\/$/, '').replace(/^.*(\/[^/]+)$/, '$1').slice(0, 28), parts: s.parts.length, made: id === 'sample' ? Infinity : s.made }); } catch { }
  out.sort((a, b) => b.made - a.made);
  res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store', 'X-Teardown': VERSION }).end(JSON.stringify(out.slice(0, 12)));
}

const server = http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method === 'POST' && p === '/api/teardown') { if (!/^application\/json/.test(req.headers['content-type'] || '')) return res.writeHead(415).end(); return await teardown(req, res); }
    /* A newer copy starting up asks this one to stop. Only on this computer, never from a web page. */
    if (req.method === 'POST' && p === '/api/quit' && HOST === '127.0.0.1' && req.headers['x-teardown'] === 'quit' && !req.headers.origin) { res.end('bye'); console.log('A newer copy is starting, so this one is closing.'); setTimeout(() => process.exit(0), 200); return; }
    if (req.method !== 'GET') return res.writeHead(405).end();
    if (p === '/api/sites') return await gallery(res);
    const shot = p.match(/^\/data\/([a-f0-9]{16}|sample|unstack|probe)\/(site\.json|scene\.json|scene\.bin|(?:over|under|[012])(?:-\d{1,2})?\.jpg|thumb\.jpg|clip-\d\.webp)$/);
    const file = shot ? path.join(DATA, shot[1], shot[2]) : VENDOR[p] ? path.join(root, 'node_modules', VENDOR[p]) : { '/': 'index.html', '/app.js': 'app.js', '/model.js': 'model.js', '/component.js': 'component.js', '/lab.js': 'lab.js', '/style.css': 'style.css', '/icon.svg': 'icon.svg', '/preview.jpg': 'preview.jpg' }[p] && path.join(root, 'public', p === '/' ? 'index.html' : p.slice(1));
    if (!file || !(await stat(file).catch(() => null))) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }).end(await readFile(file));
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(); }
});
let asked = false;
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e;
  if (!asked) { asked = true; const ok = await fetch(`http://127.0.0.1:${PORT}/api/quit`, { method: 'POST', headers: { 'X-Teardown': 'quit' } }).then(r => r.ok, () => false); if (ok) { console.log('Closed the older copy.'); return setTimeout(() => server.listen(PORT, HOST), 1200); } }
  console.log(`\nAn older Unstack is still running, so this one can't start.\nClose the other black windows (or end "Node.js JavaScript Runtime" in Task Manager), then start it again.\n`); process.exit(1);
});
server.on('listening', () => console.log(`Unstack ${VERSION} is running. Open http://localhost:${PORT}`));
server.listen(PORT, HOST);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await closeBrowser(); process.exit(0); });

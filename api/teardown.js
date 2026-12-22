/* The hosted version (Vercel). Captures one site and streams it straight back.
   A finished capture stays in this server's temporary folder for a few minutes, so a visitor whose
   connection drops can pick it up again instead of starting over. */
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { capture, closeBrowser, Friendly } from '../capture.js';
import { allowed } from '../guard.js';

export const config = { maxDuration: 300 };
const KEEP = 5 * 60000, MAX_WAIT = 4, visits = new Map(), jobs = new Map();
let line = Promise.resolve(); // captures run one after another: two browsers at once would run out of memory

/* Old captures are thrown away, but never while somebody is still downloading them */
function tidy() {
  const over = [...jobs.values()].filter(j => j.done).sort((a, b) => b.ended - a.ended);
  over.forEach((j, i) => { if (!j.readers && (i > 2 || Date.now() - j.ended > KEEP)) { jobs.delete(j.stamp); if (j.dir) rm(j.dir, { recursive: true, force: true }).catch(() => { }); } });
}
const ahead = me => [...jobs.values()].filter(j => !j.done && j.n < me.n).length;

let count = 0;
function start(url) {
  const n = ++count, me = { n, stamp: Date.now().toString(36) + n.toString(36), href: url.href, readers: 0, step: '', done: false, failed: false, ended: 0, dir: null };
  jobs.set(me.stamp, me);
  me.work = line.then(async () => {
    let timer; const t0 = Date.now();
    try {
      /* Left while waiting? Give them a moment to reconnect, then let the next visitor go */
      if (!me.readers) await new Promise(r => setTimeout(r, 4000));
      if (!me.readers) throw new Friendly('The visitor left before their turn.');
      me.step = 'Starting'; me.dir = await mkdtemp(path.join(tmpdir(), 'td-'));
      const run = capture(url.href, me.dir, (say, more) => { me.step = say; if (more?.shot) me.shot = more.shot; }); run.catch(() => { });
      const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Friendly('That site is too heavy for this free demo. It may still work if you run Unstack on your own computer.')), 170000); });
      const got = await Promise.race([run, limit]);
      console.log(`${url.hostname}: ${got.parts.length} parts, ${got.model?.objects || 0} 3D objects, ${Math.round((Date.now() - t0) / 1000)} s, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
    } catch (e) { me.failed = true; console.error(`${url.hostname} stopped at "${me.step}", ${Math.round(process.memoryUsage().rss / 1e6)} MB: ${e.message}`); throw e; }
    finally { clearTimeout(timer); await closeBrowser().catch(() => { }); me.done = true; me.ended = Date.now(); tidy(); }
  });
  line = me.work.catch(() => { });
  return me;
}

export default async function handler(req, res) {
  if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return res.writeHead(405).end();
  const from = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
  let origin = ''; try { origin = from && new URL(from).host; } catch { origin = 'unknown'; }
  if (from && origin !== host) return res.writeHead(403).end();
  let url, body = {}; try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; body ||= {}; let s = String(body.url).trim().slice(0, 2000); if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s; url = new URL(s); url.hash = ''; url.username = url.password = ''; } catch { }
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  let gone = false; res.on('close', () => { gone = true; }); res.on('error', () => { gone = true; });
  const send = o => gone ? Promise.resolve() : new Promise(ok => { if (res.write(JSON.stringify(o) + '\n')) return ok(); const go = () => { res.off('drain', go); res.off('close', go); ok(); }; res.on('drain', go); res.on('close', go); });
  let beat, mine;
  try {
    if (!url || !(await allowed(url.href))) throw new Friendly('That doesn’t look like a public website address.');
    /* Coming back after a dropped connection, or asking for a page that is already in the queue: join that capture */
    const now = Date.now(), again = typeof body.job === 'string', all = [...jobs.values()].reverse().filter(j => j.href === url.href && !j.failed);
    mine = (again && jobs.get(body.job)?.href === url.href && !jobs.get(body.job).failed && jobs.get(body.job)) || all.find(j => !j.done) || (again && all[0]);
    if (!mine) {
      const who = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '?').split(',')[0], seen = (visits.get(who) || []).filter(t => now - t < 6e5);
      if (seen.length >= 6) throw new Friendly('You’ve taken apart a few sites already. Try again in ten minutes, or run it on your own computer.');
      if ([...jobs.values()].filter(j => !j.done).length > MAX_WAIT) throw new Friendly('Unstack is very busy right now. Try again in a few minutes, or play with the sample below.');
      seen.push(now); visits.set(who, seen); if (visits.size > 5000) visits.clear(); mine = start(url);
    }
    mine.readers++;
    await send({ job: mine.stamp });
    /* Say something every second or two: a silent connection gets cut by some networks and antivirus programs */
    let last = '', n = 0, shown = false; const tell = () => { const k = mine.step ? 0 : ahead(mine), now = mine.step || (k ? `Waiting for your turn. ${k} site${k > 1 ? 's' : ''} ahead of yours` : 'Starting'); if (mine.shot && !shown) { shown = true; send({ shot: mine.shot }); } if (now !== last) { last = now; n = 0; send({ say: last }); } else if (++n % 3 === 0) send({ beat: 1 }); };
    beat = setInterval(tell, 500);
    await mine.work;
    clearInterval(beat);
    const have = new Set(Array.isArray(body.have) && body.job === mine.stamp ? body.have.map(String) : []);
    for (const file of await readdir(mine.dir)) {
      if (gone) break; if (have.has(file)) continue;
      const b = await readFile(path.join(mine.dir, file));
      for (let i = 0; i < b.length && !gone; i += 98304) await send({ file, data: b.subarray(i, i + 98304).toString('base64'), ...(i + 98304 >= b.length ? { end: 1 } : {}) });
    }
    await send({ id: createHash('sha256').update(url.href).digest('hex').slice(0, 16) });
  } catch (e) {
    if (!mine) console.log(`${url?.hostname || '?'} refused: ${e.message}`);
    await send({ error: e instanceof Friendly ? e.message : /crash|has been closed/i.test(e.message || '') ? 'That site is too heavy for this free demo. Run the tool on your own computer to take it apart.' : 'Something went wrong while taking that site apart. Try another one.' });
  } finally { clearInterval(beat); if (mine) { mine.readers--; tidy(); } }
  res.end();
}

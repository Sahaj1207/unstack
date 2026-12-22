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
const KEEP = 5 * 60000, visits = new Map();
let job = null; // the capture that is running, or the last one that finished

/* Old files go only when nobody is downloading them */
const tidy = j => { if (j?.old && j.dir && !j.readers) { rm(j.dir, { recursive: true, force: true }).catch(() => { }); j.dir = null; } };

function start(url) {
  if (job) { job.old = true; tidy(job); }
  const me = { readers: 0, old: false, href: url.href, stamp: Date.now().toString(36), step: 'start', done: false, failed: false, ended: 0, dir: null };
  me.work = (async () => {
    me.dir = await mkdtemp(path.join(tmpdir(), 'td-'));
    const t0 = Date.now(); let timer;
    try {
      const run = capture(url.href, me.dir, say => { me.step = say; }); run.catch(() => { });
      const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Friendly('That site is too heavy for this free demo. It may still work if you run Unstack on your own computer.')), 170000); });
      const got = await Promise.race([run, limit]);
      console.log(`${url.hostname}: ${got.parts.length} parts, ${got.model?.objects || 0} 3D objects, ${Math.round((Date.now() - t0) / 1000)} s, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
    } catch (e) { me.failed = true; console.error(`${url.hostname} stopped at "${me.step}", ${Math.round(process.memoryUsage().rss / 1e6)} MB: ${e.message}`); throw e; }
    finally { clearTimeout(timer); await closeBrowser().catch(() => { }); me.done = true; me.ended = Date.now(); }
  })();
  me.work.catch(() => { });
  return me;
}

export default async function handler(req, res) {
  if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return res.writeHead(405).end();
  const from = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
  if (from && new URL(from).host !== host) return res.writeHead(403).end();
  let url, body = {}; try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; let s = String(body.url).trim().slice(0, 2000); if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s; url = new URL(s); url.hash = ''; url.username = url.password = ''; } catch { }
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  let gone = false; res.on('close', () => { gone = true; }); res.on('error', () => { gone = true; });
  const send = o => gone ? Promise.resolve() : new Promise(ok => { if (res.write(JSON.stringify(o) + '\n')) return ok(); const go = () => { res.off('drain', go); res.off('close', go); ok(); }; res.on('drain', go); res.on('close', go); });
  let beat, mine;
  try {
    if (!url || !(await allowed(url.href))) throw new Friendly('That doesn’t look like a public website address.');
    const now = Date.now(), again = typeof body.job === 'string', same = job && job.href === url.href && !job.failed && (!job.done || now - job.ended < KEEP);
    /* Coming back after a dropped connection, or asking for the page that is being captured right now: join that capture */
    if (same && (!job.done || (again && job.stamp === body.job) || (again && !body.job))) mine = job;
    else {
      const who = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '?').split(',')[0], seen = (visits.get(who) || []).filter(t => now - t < 6e5);
      if (job && !job.done) throw new Friendly('Another site is being taken apart right now. Try again in half a minute.');
      if (seen.length >= 6) throw new Friendly('You’ve taken apart a few sites already. Try again in ten minutes, or run it on your own computer.');
      seen.push(now); visits.set(who, seen); mine = job = start(url);
    }
    mine.readers++;
    await send({ job: mine.stamp });
    /* Say something every second or two: a silent connection gets cut by some networks and antivirus programs */
    let last = '', n = 0; const tell = () => { if (mine.step !== last && mine.step !== 'start') { last = mine.step; n = 0; send({ say: last }); } else if (++n % 3 === 0) send({ beat: 1 }); };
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
  } finally { clearInterval(beat); if (mine) { mine.readers--; tidy(mine); } }
  res.end();
}

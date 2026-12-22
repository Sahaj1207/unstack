/* The hosted version (Vercel). Captures one site and streams it straight back; nothing is kept. */
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { capture, closeBrowser, Friendly } from '../capture.js';
import { allowed } from '../guard.js';

export const config = { maxDuration: 300 };
let busy = false; const visits = new Map();

export default async function handler(req, res) {
  if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return res.writeHead(405).end();
  const from = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
  if (from && new URL(from).host !== host) return res.writeHead(403).end();
  let url; try { let s = String((typeof req.body === 'string' ? JSON.parse(req.body) : req.body).url).trim().slice(0, 2000); if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s; url = new URL(s); url.hash = ''; url.username = url.password = ''; } catch { }
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const send = o => new Promise(ok => res.write(JSON.stringify(o) + '\n') ? ok() : res.once('drain', ok));
  let dir;
  try {
    if (!url || !(await allowed(url.href))) throw new Friendly('That doesn’t look like a public website address.');
    const who = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '?').split(',')[0], now = Date.now(), seen = (visits.get(who) || []).filter(t => now - t < 6e5);
    if (seen.length >= 6) throw new Friendly('You’ve taken apart a few sites already. Try again in ten minutes, or run it on your own computer.');
    if (busy) throw new Friendly('Someone else’s site is being taken apart right now. Try again in half a minute.');
    seen.push(now); visits.set(who, seen); busy = true;
    try {
      dir = await mkdtemp(path.join(tmpdir(), 'td-'));
      const t0 = Date.now(), job = capture(url.href, dir, say => send({ say }));
      job.catch(() => { });
      let timer; const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Friendly('That site is too heavy for this free demo. It may still work if you run Unstack on your own computer.')), 170000); });
      const got = await Promise.race([job, limit]).finally(() => clearTimeout(timer));
      console.log(`${url.hostname}: ${got.parts.length} parts, ${got.model?.objects || 0} 3D objects, ${Math.round((Date.now() - t0) / 1000)} s, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
    } finally { busy = false; Promise.resolve(closeBrowser()).catch(() => { }); }
    for (const file of await readdir(dir)) { const b = await readFile(path.join(dir, file)); for (let i = 0; i < b.length; i += 196608) await send({ file, data: b.subarray(i, i + 196608).toString('base64') }); }
    await send({ id: createHash('sha256').update(url.href).digest('hex').slice(0, 16) });
  } catch (e) {
    if (!(e instanceof Friendly)) console.error(e);
    await send({ error: e instanceof Friendly ? e.message : /crash|has been closed/i.test(e.message || '') ? 'That site is too heavy for this free demo. Run the tool on your own computer to take it apart.' : 'Something went wrong while taking that site apart. Try another one.' });
  }
  if (dir) await rm(dir, { recursive: true, force: true }).catch(() => { });
  res.end();
}

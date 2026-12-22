/* Stops a "paste any link" box from being used to reach private machines. */
import { lookup, Resolver } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

/* Separate lists: Node checks IPv4 addresses against IPv6 rules too, so one list would block everything. */
const v4 = new BlockList(), v6 = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) v4.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001:db8::', 32]]) v6.addSubnet(a, n, 'ipv6');
export const LOCAL = process.env.ALLOW_LOCAL === '1';
export const PROXY = !!process.env.HTTPS_PROXY;
/* ONLINE=1 is for a public server: stricter checks, smaller captures, limits per visitor */
export const ONLINE = process.env.ONLINE === '1' || !!process.env.VERCEL;
const known = new Map(), told = new Set();

/* An IPv4 address wrapped in IPv6 (::ffff:1.2.3.4, or 64:ff9b::/96 on NAT64 networks such as Jio) is judged by the address inside. */
function inner(ip) {
  const m = ip.toLowerCase().match(/^(?:::ffff:|64:ff9b::)(?:([\d.]+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/);
  if (!m) return null; if (m[1]) return m[1];
  const h = parseInt(m[2], 16), l = parseInt(m[3], 16); return [h >> 8, h & 255, l >> 8, l & 255].join('.');
}
export function isPublic(ip) {
  ip = String(ip).trim().replace(/^\[|\]$/g, '').replace(/%.*$/, ''); // browsers write IPv6 as [2404:6800::5f]
  const fam = isIP(ip); if (!fam) return false;
  if (fam === 4) return !v4.check(ip, 'ipv4');
  const wrapped = inner(ip); if (wrapped) return isIP(wrapped) === 4 && !v4.check(wrapped, 'ipv4');
  if (/^(::ffff:|64:ff9b:)/i.test(ip)) return false;
  return !v6.check(ip, 'ipv6');
}

/* Some computers can't look names up from Node even though the browser can (secure DNS, VPNs).
   Then ask public DNS servers directly; if that fails too, allow it and let capture.js check
   the address the browser actually connected to. */
const pub = new Resolver({ timeout: 3000, tries: 1 }); pub.setServers(['1.1.1.1', '8.8.8.8']);
async function addresses(host) {
  try { return (await lookup(host, { all: true })).map(i => i.address); } catch { }
  const r = await Promise.allSettled([pub.resolve4(host), pub.resolve6(host)]);
  const ips = r.flatMap(x => x.status === 'fulfilled' ? x.value : []);
  return ips.length ? ips : null;
}

export async function allowed(address) {
  let u; try { u = new URL(address); } catch { return false; }
  if (u.protocol === 'data:' || u.protocol === 'blob:') return true;
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (LOCAL) return true;
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (isIP(host)) return isPublic(host);
  if (!host.includes('.') || /\.(local|localhost|internal|lan|home|arpa)$/.test(host)) return false;
  if (PROXY) return true; // names are looked up by the proxy, not here
  const hit = known.get(host); if (hit && hit.until > Date.now()) return hit.ok;
  const job = (async () => {
    const ips = await addresses(host);
    if (!ips && ONLINE) return false;
    if (!ips) { if (!told.has(host)) { told.add(host); console.log(`Couldn't look up ${host} here; the browser's own connection will be checked instead.`); } return true; }
    const ok = ips.every(isPublic);
    if (!ok) console.log(`Refused ${host}: it points to ${ips.join(', ')}`);
    return ok;
  })();
  known.set(host, { ok: job, until: Date.now() + 60000 });
  const ok = await job; known.set(host, { ok, until: Date.now() + 60000 }); return ok;
}

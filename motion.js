/* Movement started by scripts: words that slide in, cards that appear as you scroll, things tied to the scroll itself.
   The site is opened once more with motion switched on, and whatever its scripts move is written down. */

/* Did the page ask whether this visitor prefers less motion? Then it may have left its animations out of the first visit. */
export function listen() {
  const was = window.matchMedia; if (was) window.matchMedia = function (q) { if (/prefers-reduced-motion/.test(q)) window.__tdAsked = true; return was.call(window, q); };
}

/* Runs before the site's own scripts, on the second visit only */
export function record() {
  const log = window.__tdLog = { tracks: new Map(), ready: [], last: 0, n: 0, scrolls: [] }, now = performance.now.bind(performance);
  const see = e => { const s = e.style; if (!s) return null; const o = {}, t = s.transform || e.getAttribute?.('transform') || ''; if (t) o.transform = t; for (const k of ['opacity', 'translate', 'rotate', 'scale', 'filter', 'clipPath']) if (s[k]) o[k] = s[k]; return Object.keys(o).length ? o : null; };
  const same = (a, b) => a && b && Object.keys({ ...a, ...b }).every(k => a[k] === b[k]);
  const note = list => {
    const t = now(); if (log.n > 60000) return;
    for (const e of new Set(list.map(m => m.target))) {
      if (!e.isConnected || /^(html|body|canvas|video|iframe)$/.test(e.localName)) continue; const v = see(e); if (!v) continue;
      let l = log.tracks.get(e); if (!l) { if (log.tracks.size > 1500) continue; log.tracks.set(e, l = []); }
      let run = l.at(-1); if (run && same(run.at(-1)[1], v)) continue;
      if (!run || t - (run.end || run.at(-1)[0]) > 450) { if (l.length >= 3) continue; l.push(run = []); if (l.length > 1) run.push([t - 1, l.at(-2).at(-1)[1]]); }
      if (run.length < 240) { run.push([t, v]); log.n++; } run.end = log.last = t;
    }
  };
  const go = () => new MutationObserver(note).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['style', 'transform'] });
  document.documentElement ? go() : document.addEventListener('readystatechange', go, { once: true });
  /* Styles that take over when a class changes, such as a card fading in when it scrolls into view */
  const keep = ev => { if (log.ready.length > 1500 || ev.pseudoElement) return; const e = ev.target; for (const a of e.getAnimations?.() || []) { if ((ev.propertyName && a.transitionProperty !== ev.propertyName) || (ev.animationName && a.animationName !== ev.animationName)) continue; try { const t = a.effect.getTiming(), f = a.effect.getKeyframes().map(({ offset, computedOffset, composite, easing, ...p }) => ({ offset: offset ?? computedOffset, ...p })); if (a.effect.pseudoElement) continue; log.ready.push({ e, t: now(), css: ev.animationName || '', ms: +t.duration || 0, delay: t.delay, ease: t.easing, loop: t.iterations === Infinity, back: /alternate/.test(t.direction), f }); log.last = now(); } catch { } } };
  addEventListener('transitionrun', keep, true); addEventListener('animationstart', keep, true);
  addEventListener('scroll', () => { log.scrolls.push(now()); }, true);
}

/* Read slowly down the page, the way a person would, stopping a moment at each step */
export async function stroll({ maxH, ms }) {
  const wait = n => new Promise(r => setTimeout(r, n)), now = () => performance.now(), t0 = now(), log = window.__tdLog;
  /* First let the opening play. A loading screen may hold it back, so wait while something still moves */
  while (now() - t0 < ms * .5 && (now() - t0 < 1800 || now() - log.last < 700)) await wait(150);
  log.opened = now(); const H = () => Math.min(maxH, document.documentElement.scrollHeight) - innerHeight, stops = Math.max(1, Math.min(Math.ceil(H() / 380), Math.floor((ms - (now() - t0)) / 260)));
  for (let i = 1; i <= stops && now() - t0 < ms; i++) { scrollTo({ top: H() * i / stops, behavior: 'instant' }); await wait(230); }
  await wait(500); return { ended: now() };
}

/* Where an element sits, written so that the same element can be found again on the first visit's page */
const WHERE = `const mine=e=>e.id&&/^td-/.test(e.id)||e.hasAttribute?.('data-td-live');const where=e=>{const out=[];for(;e&&e!==document.body;e=e.parentElement){let n=0;for(let s=e.previousElementSibling;s;s=s.previousElementSibling)if(s.localName===e.localName&&!mine(s))n++;out.unshift(e.localName+':'+n)}return out.join('/')};`;

export const gather = `(() => { ${WHERE}
  const log = window.__tdLog, out = [], kebab = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), text = e => (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24), end = performance.now(), opened = log.opened || 0;
  const put = (e, m) => { if (e.isConnected && out.length < 900) out.push({ at: where(e), text: text(e), ...m }); };
  for (const [e, runs] of log.tracks) for (const run of runs) {
    if (run.length < 3) continue; const t0 = run[0][0], t1 = run.end || run.at(-1)[0], ms = t1 - t0; if (ms < 60) continue;
    /* Tied to the scroll: it changes only right after the page has moved, and rests in between */
    const after = run.slice(1).filter(([t]) => log.scrolls.some(s => t >= s - 2 && t - s < 45)).length, scrub = t0 > opened - 300 && ms > 150 && after > (run.length - 1) * .8 && run.length < ms / 60;
    const loop = !scrub && end - t1 < 500 && ms > 2500, cut = loop ? run.filter(([t]) => t - t0 < 3000) : [...run], len = cut.at(-1)[0] - t0, pick = [], N = Math.min(9, cut.length);
    for (let i = 0; i < N; i++) { const want = t0 + len * i / (N - 1); let b = cut[0]; for (const s of cut) if (Math.abs(s[0] - want) < Math.abs(b[0] - want)) b = s; pick.push({ offset: i / (N - 1), ...Object.fromEntries(Object.entries(b[1]).map(([k, v]) => [kebab(k), v])) }); }
    put(e, { on: scrub ? 'scrub' : t0 > opened ? 'scroll' : 'script', ms: scrub ? 1200 : Math.round(len), ease: 'linear', loop, back: false, start: t0, frames: pick });
  }
  /* Several properties that change together are one movement */
  const sets = new Map();
  for (const r of log.ready) { if (r.ms < 60 || r.f.length < 2) continue; const k = r.css || Math.round(r.t / 60); let m = sets.get(r.e); if (!m) sets.set(r.e, m = new Map()); const g = m.get(k); if (!g) m.set(k, { ...r, f: r.f.map(x => ({ ...x })) }); else if (!r.css && r.f.length === g.f.length) { r.f.forEach((x, i) => Object.assign(g.f[i], x)); g.ms = Math.max(g.ms, r.ms); } }
  for (const [e, m] of sets) for (const g of [...m.values()].slice(0, 3)) put(e, { on: g.css ? 'load' : g.t > opened ? 'scroll' : 'class', css: g.css, ms: Math.round(g.ms), ease: g.ease, loop: g.loop, back: g.back, start: g.t, frames: g.f.slice(0, 12).map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [kebab(k), v]))) });
  for (const e of [...document.querySelectorAll('body *')].slice(0, 6000)) for (const [f, o] of (e.__tdMoves || []).slice(0, 3)) { if (!(o.duration > 60)) continue; let l = Array.isArray(f) ? f : f && Object.keys(f).length ? Array.from({ length: Math.max(...Object.values(f).map(v => Array.isArray(v) ? v.length : 1)) }, (_, i) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? v[Math.min(i, v.length - 1)] : v]))) : []; if (l.length) put(e, { on: (o.t || 0) > opened ? 'scroll' : 'script', ms: Math.round(o.duration), ease: o.easing || 'ease', loop: /inf/i.test(o.iterations), back: false, start: o.t || 0, frames: l.slice(0, 12).map((p, i, a) => ({ offset: a.length > 1 ? i / (a.length - 1) : 1, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v != null).map(([k, v]) => [kebab(k), String(v)])) })) }); }
  return out;
})()`;

/* Back on the first visit's page: hand every movement to the part it belongs to. Uses the words that deep.js already has. */
export const place = `(list => { ${WHERE}
  const say = window.__tdTell; if (!say) return {}; const at = new Map(), res = {}; for (const e of document.body.querySelectorAll('*')) if (!mine(e)) at.set(where(e), e);
  const text = e => (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24), KEEP = /^(opacity|transform|translate|scale|rotate|filter|background-color|color|border-color|box-shadow|clip-path|width|height|letter-spacing|background-size|background-position|stroke-dashoffset)$/, groups = new Map();
  for (const m of list) {
    /* The very same element, or the closest one around it that both visits share */
    let path = m.at, e = at.get(path), inside = false; if (e && m.text && text(e) && text(e) !== m.text) e = null; while (!e && path.includes('/')) { path = path.slice(0, path.lastIndexOf('/')); e = at.get(path); inside = true; }
    const home = e && say.near(e); if (!home) continue; const i = say.at.get(home);
    const frames = m.frames.map(f => ({ offset: f.offset, ...say.clean(Object.fromEntries(Object.entries(f).filter(([k]) => KEEP.test(k))), e) })), first = frames[0], keys = [...new Set(frames.flatMap(Object.keys))].filter(k => k !== 'offset');
    const moved = keys.filter(k => new Set(frames.map(f => f[k])).size > 1); if (!moved.length) continue; for (const f of frames) for (const k of keys) if (!moved.includes(k)) delete f[k];
    const w = say.words(frames.map(({ offset, ...p }) => p), m.loop); if (w === 'moves' && !/transform/.test(moved.join())) continue;
    const key = i + '|' + m.on + '|' + w + '|' + m.loop, g = groups.get(key); if (g) { g.starts.push(m.start); g.ms = Math.max(g.ms, m.ms); continue; } groups.set(key, { i, w, m, frames, starts: [m.start], ms: m.ms, inside: inside || e !== home });
  }
  for (const { i, w, m, frames, starts, ms, inside } of groups.values()) {
    const l = res[i] ??= []; if (l.length > 7) continue; const s = [...new Set(starts.map(Math.round))].sort((a, b) => a - b), gaps = s.slice(1).map((v, k) => v - s[k]).filter(v => v > 12 && v < 500), row = starts.length > 2 && gaps.length > 1;
    const css = m.on === 'scrub' ? '' : '@keyframes NAME-move {\\n' + frames.map(f => '  ' + Math.round(f.offset * 100) + '% { ' + Object.entries(f).filter(([k]) => k !== 'offset').map(([k, v]) => k + ': ' + String(v).replace(/-?\\d+\\.\\d{3,}/g, n => String(+(+n).toFixed(2))) + ';').join(' ') + ' }').join('\\n') + '\\n}\\n\\n.NAME {\\n  animation: NAME-move ' + ms / 1000 + 's ' + m.ease + (m.loop ? ' infinite' : ' both') + (m.back ? ' alternate' : '') + ';\\n}\\n\\n@media (prefers-reduced-motion: reduce) {\\n  .NAME { animation: none; }\\n}';
    l.push({ on: m.on === 'class' ? 'script' : m.on, text: say.cap(w) + (m.on === 'scrub' ? ' as you scroll' : ', ' + say.say(ms / 1000)) + (m.loop ? ', again and again' : row ? ', one after another' : ''), inside, ms, ease: m.ease, loop: m.loop, back: m.back, frames, css, copy: !!css });
  }
  return res;
})`;

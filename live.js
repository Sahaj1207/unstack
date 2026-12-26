/* Live drawings: 3D scenes, painted backgrounds and canvases that a script redraws many times a second.
   They have no HTML or CSS to copy, so they are photographed at every stop down the page, and filmed.
   Everything here runs inside the visited page. */

/* Runs before the site's own scripts. The page gets its frames and its time from here, so a heavy scene can be
   slowed down while it loads, stopped, and then drawn one picture at a time. */
export function clock() {
  const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance), born = Date.now() - real(), frames = new Map();
  let drew = false, id = 0, asked = false, held = false, at = 0, behind = 0, skip = false, count = 0, free = 0, cost = 0;
  const time = () => held ? at : real() - behind;
  performance.now = time; Date.now = () => Math.round(born + time());
  window.requestAnimationFrame = f => { frames.set(++id, f); ask(); return id; };
  window.cancelAnimationFrame = i => { frames.delete(i); };
  const ask = () => { if (!held && !asked) { asked = true; raf(tick); } };
  /* Some sites finish drawing, or ask for their next frame, a moment after their turn. So a turn is over only when the page has really gone quiet */
  const moment = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  const run = quiet => { const all = [...frames.values()], t = time(); frames.clear(); skip = quiet; count++; for (const f of all) try { f(t); } catch (e) { setTimeout(() => { throw e; }); } };
  /* Drawing without a graphics card can take a second or more. So after a slow picture the page's own work goes on
     (loading, fading, counting) while the next few pictures are left out, and the browser never gets stuck. */
let closing = null; const close = () => { const c = closing; closing = null; c?.(); };
  const tick = () => {
    asked = false; if (held) return; close(); const t0 = real(), draw = t0 >= free; run(!draw);
    closing = () => { if (draw && drawn.size) { finish(); cost = real() - t0; free = cost > 60 ? real() + Math.min(cost * 4, 6000) : 0; } skip = false; if (frames.size) ask(); }; moment().then(close);
  };

  /* Only pictures that are drawn again and again are ever left out. Something painted once, such as a texture, always goes through. */
  const state = new WeakMap(), drawn = new Set(), of = gl => { let s = state.get(gl); if (!s) state.set(gl, s = { to: null, seen: new WeakMap(), screen: { n: 0, last: -1 } }); return s; };
  const pass = gl => {
    if (window.__tdFlat) return false; const s = of(gl); let m = s.to ? s.seen.get(s.to) : s.screen; if (!m) s.seen.set(s.to, m = { n: 0, last: -1 });
    if (skip && m.n >= 3) return false; if (m.last !== count) { m.last = count; m.n++; } drawn.add(gl); return true;
  };
  const reads = new Map();
  for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!G) continue; const P = G.prototype, bind = P.bindFramebuffer; reads.set(G, P.readPixels);
    P.bindFramebuffer = function (target, to) { if (target !== 0x8CA8) of(this).to = to; return bind.call(this, target, to); };
    for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'clear', 'blitFramebuffer']) { const was = P[k]; if (was) P[k] = function () { if (pass(this)) return was.apply(this, arguments); }; }
    const ext = P.getExtension; P.getExtension = function (n) { const x = ext.call(this, n), gl = this; if (x && /ANGLE_instanced_arrays|WEBGL_multi_draw/.test(n) && !x.__td) { x.__td = 1; for (const k in x) if (/^(multiD|d)raw/.test(k) && typeof x[k] === 'function') { const was = x[k].bind(x); try { x[k] = (...a) => { if (pass(gl)) return was(...a); }; } catch { } } } return x; };
  }
  /* Wait until everything asked for has really been drawn: reading one dot back is the only sure way */
  const finish = () => { for (const gl of drawn) try { const two = window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext, T = two ? 0x8CA8 : 0x8D40, old = gl.getParameter(two ? 0x8CAA : 0x8CA6), pack = two && gl.getParameter(0x88ED); if (pack) gl.bindBuffer(0x88EB, null); const B = Object.getPrototypeOf(gl).bindFramebuffer; B.call(gl, T, null); reads.get(two ? WebGL2RenderingContext : WebGLRenderingContext).call(gl, 0, 0, 1, 1, 0x1908, 0x1401, new Uint8Array(4)); B.call(gl, T, old); if (pack) gl.bindBuffer(0x88EB, pack); } catch { } drawn.clear(); };

  window.__tdClock = {
    get cost() { return cost; }, get drew() { return drew; }, get busy() { return frames.size > 0; }, real, native: () => new Promise(r => { const t = setTimeout(r, 400); raf(() => { clearTimeout(t); r(); }); }),
    hold() { if (!held) { at = time(); held = true; } }, go() { if (held) { behind = real() - at; held = false; ask(); } },
    /* Move the page's time on by some milliseconds. draw: really draw, and say how long it took */
    async step(ms, draw) { close(); at += ms; const t0 = real(); run(!draw); for (let i = 0; i < 6; i++) { await moment(); if (frames.size && (!draw || drawn.size)) break; } drew = drawn.size > 0; if (draw) finish(); else drawn.clear(); skip = false; return real() - t0; },
  };
}

/* Which canvases are worth a picture. Pinned ones stay in view while the page scrolls past, like scenery behind a window. */
export function canvases({ maxH }) {
  const W = innerWidth, H = innerHeight, out = [];
  [...document.querySelectorAll('canvas')].forEach((c, i) => {
    const r = c.getBoundingClientRect(), s = getComputedStyle(c); if (r.width < 60 || r.height < 30 || s.visibility === 'hidden' || !c.width || !c.height) return;
    let pin = null; for (let e = c; e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') { pin = p; break; } }
    const y = r.top + scrollY; if (y > maxH - 20 && pin !== 'fixed') return; if (r.right < 0 || r.left > W) return;
    const big = r.width * r.height > W * H * .4; c.__tdN = i;
    if (pin && big) (function mark(e) { for (; e && e !== document.body; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return e.setAttribute('data-td-pin', ''); })(c);
    out.push({ n: i, x: r.left, y, w: r.width, h: r.height, live: /webgl|webgpu/.test(c.__td || '') ? 'webgl' : '2d', pin: pin && big ? pin : null, big });
  });
  return out.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 6);
}

/* Go to one place on the page, let everything that follows the scroll catch up, and draw it properly */
export async function visit({ y, settle = 1500, draw = true, once = false }) {
  const k = window.__tdClock; if (!k) return 0; k.hold(); scrollTo(0, y); await k.native(); await k.native();
  for (let part = 0; part < 3; part++) { for (let t = 0; t < settle / 3; t += 33) await k.step(33, false); await k.native(); }
  if (!draw) return 0; let slow = 0;
  /* Many scenes draw only every second frame, so go on until something is really drawn. Then once more: some build a picture on the one before */
  for (let n = once ? 1 : 2, tries = 0; n && tries < 5; tries++) { slow = Math.max(slow, await k.step(34, true)); if (k.drew) n--; }
  return slow;
}

/* Some sections are much taller than the window only to hold still while you scroll: one screen, pinned, with an empty
   runway behind it. Those are shown once, at the height you really see. */
function tuck(on) {
  if (!on) { for (const [e, css] of window.__tdTucked || []) e.style.cssText = css; window.__tdTucked = null; return; }
  const done = window.__tdTucked = [], set = (e, css) => { done.push([e, e.style.cssText]); e.style.cssText += css; };
  for (const e of document.querySelectorAll('[data-td-band]')) {
    const h = e.getBoundingClientRect().height; if (h < innerHeight * 1.35) continue;
    const pins = [...e.querySelectorAll('*')].slice(0, 400).filter(k => getComputedStyle(k).position === 'sticky' && k.getBoundingClientRect().height > innerHeight * .5); if (pins.length !== 1) continue;
    const pin = pins[0], tall = pin.getBoundingClientRect().height; if (tall > innerHeight * 1.2) continue;
    if ([...e.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,a,button,img,video,input')].some(k => !pin.contains(k) && k.getBoundingClientRect().height > 4 && getComputedStyle(k).visibility !== 'hidden')) continue;
    for (let k = pin.parentElement; k; k = k.parentElement) { set(k, ';height:auto!important;min-height:0!important;max-height:none!important;padding-top:0!important;padding-bottom:0!important'); if (k === e) break; }
    set(pin, ';position:relative!important;top:0!important;bottom:auto!important;margin-top:0!important;margin-bottom:0!important');
    if (e.getBoundingClientRect().height > tall * 1.3) set(e, `;height:${tall}px!important;overflow:hidden!important`);
  }
}
/* Where every section is now, and where it will be once the empty runways are gone. Nothing on the page changes yet. */
export const plan = `(() => { ${tuck}
  const all = [...document.querySelectorAll('[data-td-band]')].sort((a, b) => a.dataset.tdBand - b.dataset.tdBand), at = e => { const r = e.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; }, was = all.map(at);
  tuck(true); const now = all.map(at), full = document.documentElement.scrollHeight; tuck(false);
  return { bands: was.map(([oa, ob], i) => ({ oa, ob, a: now[i][0], b: now[i][1], tucked: ob - oa - (now[i][1] - now[i][0]) > 100 })), full, was: document.documentElement.scrollHeight };
})()`;
export const tidy = `(() => { ${tuck} tuck(true); })()`;

/* Keep what one canvas shows right now, and where in the window that is */
export function keep({ n, band = 0 }) {
  const c = document.querySelectorAll('canvas')[n]; if (!c) return null; const r = c.getBoundingClientRect(); if (r.bottom < 40 || r.top > innerHeight - 40 || r.width < 2) return null;
  const k = document.createElement('canvas'), z = Math.min(1.5, Math.max(1, c.width / r.width)); k.width = Math.round(r.width * z); k.height = Math.round(r.height * z);
  try { k.getContext('2d').drawImage(c, 0, 0, k.width, k.height); } catch { return null; }
  const l = (window.__tdKept ??= {})[n] ??= [], one = { band, off: r.top, left: r.left + scrollX, w: r.width, h: r.height, pic: k }, old = l.findIndex(s => s.band === band); if (old >= 0) l.splice(old, 1); l.push(one);
  return { ...one, pic: null, src: k.toDataURL('image/webp', .9) };
}
/* The page had to be opened again: hand the pictures from the first time back to it */
export async function giveBack({ kept }) {
  window.__tdKept = {};
  for (const [n, l] of Object.entries(kept)) for (const s of l) { const i = new Image(); i.src = s.src; await i.decode().catch(() => { }); if (!i.naturalWidth) continue; const k = document.createElement('canvas'); k.width = i.naturalWidth; k.height = i.naturalHeight; k.getContext('2d').drawImage(i, 0, 0); (window.__tdKept[n] ??= []).push({ ...s, src: '', pic: k }); }
}

/* One long picture out of all the stops: every stretch of the page gets the view that belongs to it */
export function join({ n, maxH, bands, free }) {
  const all = (window.__tdKept?.[n] || []).sort((a, b) => a.band - b.band), c0 = document.querySelectorAll('canvas')[n]; if (!all.length || !c0) return null;
  const one = !bands?.length, here = c0.getBoundingClientRect().top + scrollY, w = all[0].w, h = all[0].h, z = one ? all[0].pic.width / w : 1, spots = one ? [{ ...all[0], top: here, a: here, b: Math.min(maxH, here + h) }] : bands.map((d, i) => {
    /* Stretches that were left out borrow the nearest view */
    const own = all.find(s => s.band === i) || (free ? all.reduce((a, b) => Math.abs(b.band - i) < Math.abs(a.band - i) ? b : a) : null), s = own && { ...own, top: d.top + own.off };
    return s && { ...s, a: free ? d.a : Math.max(d.a, s.top), b: free ? d.b : Math.min(d.b, s.top + h), join: d.join };
  }).filter(s => s && s.b - s.a > 20 && s.top < s.b && s.top + h > s.a);
  if (!spots.length) return null;
  const top = Math.max(0, spots[0].a), end = spots.at(-1).b, c = document.createElement('canvas'); c.width = Math.round(w * z); c.height = Math.max(1, Math.round((end - top) * z));
  const g = c.getContext('2d');
  for (const s of spots) {
    /* A section taller than the window: carry the view on past its edges by mirroring its edge */
    const lap = s.join ? 140 : 0, y0 = s.a - lap, m = document.createElement('canvas'), q = m.getContext('2d'); m.width = c.width; m.height = Math.max(1, Math.round((s.b - y0) * z));
    const at = (s.top - y0) * z, tall = h * z; q.drawImage(s.pic, 0, at, c.width, tall);
const src = s.pic, sh = src.height, rim = want => Math.min(want, 150 * z, tall); // only the outermost rim is carried on, so nobody's feet show up twice
    if (at > 0) { const e = rim(at); q.save(); q.translate(0, at); q.scale(1, -1); q.drawImage(src, 0, 0, src.width, e / tall * sh, 0, 0, c.width, at + 1); q.restore(); }
    const rest = m.height - at - tall; if (rest > 0) { const e = rim(rest); q.save(); q.translate(0, m.height); q.scale(1, -1); q.drawImage(src, 0, sh * (1 - e / tall), src.width, e / tall * sh, 0, 0, c.width, rest + 1); q.restore(); }
    if (lap) { q.globalCompositeOperation = 'destination-in'; const f = q.createLinearGradient(0, 0, 0, lap * z); f.addColorStop(0, '#0000'); f.addColorStop(1, '#000'); q.fillStyle = f; q.fillRect(0, 0, m.width, m.height); }
    g.drawImage(m, 0, Math.round((y0 - top) * z));
  }
  /* An empty canvas, or one that is a single flat colour, says nothing */
  const t = document.createElement('canvas'); t.width = 24; t.height = 48; const q = t.getContext('2d', { willReadFrequently: true }); q.drawImage(c, 0, 0, 24, 48); const d = q.getImageData(0, 0, 24, 48).data; let lo = [255, 255, 255, 255], hi = [0, 0, 0, 0]; for (let i = 0; i < d.length; i++) { const k = i % 4; if (k < 3 && !d[i - k + 3]) continue; lo[k] = Math.min(lo[k], d[i]); hi[k] = Math.max(hi[k], d[i]); }
  const blank = hi[3] < 8, flat = !blank && [0, 1, 2, 3].every(k => hi[k] - lo[k] < 6);
  delete window.__tdKept[n]; return { src: blank ? '' : c.toDataURL('image/webp', .9), blank, flat, x: all[0].left, y: top, w, h: end - top };
}

/* Fewer dots make a film much cheaper to draw. Many sites follow the screen's own sharpness, so ask for half of it. */
export async function soften({ on }) {
  const k = window.__tdClock, size = () => [...document.querySelectorAll('canvas')].reduce((n, c) => n + c.width * c.height, 0), was = size();
  try { if (on) Object.defineProperty(window, 'devicePixelRatio', { get: () => .5, configurable: true }); else delete window.devicePixelRatio; } catch { }
  dispatchEvent(new Event('resize')); for (let i = 0; i < 4; i++) await k.step(33, false); return size() / was;
}

/* Film a canvas: a sheet of small pictures, a tenth of a second apart */
export function film({ n, count, fps, wide }) {
  const k = window.__tdClock, c = document.querySelectorAll('canvas')[n], r = c?.getBoundingClientRect(); if (!r || r.width < 2) return null;
  const w = Math.round(Math.min(wide, r.width)), h = Math.max(1, Math.round(w * r.height / r.width)), cols = Math.max(1, Math.min(count, Math.floor(4000 / w))), s = document.createElement('canvas'); s.width = cols * w; s.height = Math.ceil(count / cols) * h;
  const g = s.getContext('2d'); window.__tdFilm = { s, g, c, w, h, cols, i: 0, count, fps }; return { w, h, cols, top: r.top + scrollY, left: r.left + scrollX, W: r.width, H: r.height };
}
export async function shootFilm({ ms }) {
  const k = window.__tdClock, f = window.__tdFilm, t0 = k.real();
  while (f.i < f.count && k.real() - t0 < ms) { await k.step(1000 / f.fps, true); f.g.drawImage(f.c, f.i % f.cols * f.w, Math.floor(f.i / f.cols) * f.h, f.w, f.h); f.i++; }
  return f.i;
}
export function endFilm() {
  const f = window.__tdFilm; window.__tdFilm = null; if (!f || f.i < 2) return null;
  /* Nothing moved? Then there is no film */
  const t = document.createElement('canvas'), S = 40; t.width = t.height = S; const q = t.getContext('2d', { willReadFrequently: true }), look = i => { q.clearRect(0, 0, S, S); q.drawImage(f.s, i % f.cols * f.w, Math.floor(i / f.cols) * f.h, f.w, f.h, 0, 0, S, S); return q.getImageData(0, 0, S, S).data; };
  const a = look(0); let most = 0; for (const i of [1, f.i >> 2, f.i >> 1, f.i - 1]) { const b = look(i); let n = 0; for (let j = 0; j < a.length; j++) if (Math.abs(a[j] - b[j]) > 5) n++; most = Math.max(most, n); }
  return { still: most < 6, src: most < 6 ? '' : f.s.toDataURL('image/webp', .78), n: f.i };
}

/* Put the finished pictures where the canvases were, then stop the page for good */
export function settleIn({ pics }) {
  const all = [...document.querySelectorAll('canvas')]; scrollTo(0, 0);
  all.forEach((c, i) => {
    const p = pics.find(x => x.n === i), r = c.getBoundingClientRect(), cs = getComputedStyle(c); if (r.width < 40 || r.height < 30) return;
    const live = /webgl|webgpu/.test(c.__td || '') ? 'webgl' : '2d', img = document.createElement('img'); let src = p?.src; if (!p) try { src = c.toDataURL('image/webp', .92); } catch { return; }
    if (p && !src) { c.style.setProperty('display', 'none', 'important'); return; }
    img.src = src; img.setAttribute('data-td-live', p?.painted ? 'painted' : live); for (const a of c.attributes) if (a.name.startsWith('data-td')) img.setAttribute(a.name, a.value);
    if (p?.pin) {
      /* Scenery that follows the reader down the page: lay the whole strip out behind the page instead */
      let host = c, z = 'auto', faint = 1; for (let e = c; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.zIndex !== 'auto') z = s.zIndex; faint *= +s.opacity; host = e; if (s.position === 'fixed' || s.position === 'sticky') break; }
      img.setAttribute('data-td-pin', ''); img.dataset.tdSeen = r.height; img.style.cssText = `position:absolute;display:block;margin:0;max-width:none;max-height:none;left:0;top:0;width:${p.w}px;height:${p.h}px;z-index:${z};opacity:${faint || 1};pointer-events:none`;
      host.before(img); const b = img.getBoundingClientRect(); img.style.left = p.x - b.left - scrollX + 'px'; img.style.top = p.y - b.top - scrollY + 'px';
      c.style.setProperty('display', 'none', 'important'); return;
    }
    /* The picture takes the canvas's exact place: same box, same position rules, same layer */
    for (const k of ['position', 'top', 'left', 'right', 'bottom', 'margin', 'z-index', 'transform', 'transform-origin', 'float', 'grid-area', 'flex', 'align-self', 'justify-self', 'border-radius', 'vertical-align', 'opacity']) img.style.setProperty(k, cs.getPropertyValue(k));
    img.style.display = cs.display === 'inline' ? 'inline-block' : cs.display; img.style.width = r.width + 'px'; img.style.height = r.height + 'px'; img.style.objectFit = 'fill'; img.style.boxSizing = 'border-box'; img.style.maxWidth = 'none';
    c.before(img); c.style.setProperty('display', 'none', 'important');
  });
  return Promise.race([Promise.allSettled([...document.querySelectorAll('img[data-td-live]')].map(i => i.decode())), new Promise(r => setTimeout(r, 6000))]).then(() => 0);
}

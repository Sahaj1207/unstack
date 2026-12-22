/* The playground (one part, running as real code) and the mashup (a page made of parts from many sites). */
import { FRESH, clone, coloursOf, cut, kidsOf, live, marked, page, safePart, tune, walk } from '/component.js';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const BASE = ':host{all:initial;display:block;container-type:inline-size}';
/* Fonts have to be loaded by the page itself; a part's own box can't do it */
export const loadFonts = urls => { for (const u of urls) if (![...document.head.querySelectorAll('link')].some(l => l.href === u)) document.head.append(el('link', { rel: 'stylesheet', href: u })); };
const FONTS = [['', 'As it is'], ['Inter', 'Inter'], ['Poppins', 'Poppins'], ['Space Grotesk', 'Space Grotesk'], ['Playfair Display', 'Playfair Display'], ['Baloo 2', 'Baloo 2'], ['JetBrains Mono', 'JetBrains Mono']];
const fontValue = f => f ? `"${f}", sans-serif` : '';

/* ---------- Small controls ---------- */
export function slider(name, min, max, step, value, show, change) {
  const out = el('output', { textContent: show(value) }), i = el('input', { type: 'range', min, max, step, value }), paint = () => i.style.setProperty('--v', (i.value - min) / (max - min));
  i.oninput = () => { out.textContent = show(+i.value); paint(); change(+i.value); }; paint(); return el('label', { className: 'slide' }, el('span', { textContent: name }), out, i);
}
export function well(name, value, change) { const i = el('input', { type: 'color', value: value.slice(0, 7) }), s = el('span', { textContent: name || value.slice(0, 7) }); i.setAttribute('aria-label', `Change ${name || value}`); i.oninput = () => { if (!name) s.textContent = i.value; change(i.value); }; return el('label', { className: 'well' }, i, s); }
function choice(name, options, value, change) { const s = el('select', {}, ...options.map(([v, t]) => el('option', { value: v, textContent: t, selected: v === value }))); s.onchange = () => change(s.value); return el('label', { className: 'make' }, name, s); }
const button = (text, click, cls = '') => { const b = el('button', { textContent: text, className: cls }); b.onclick = () => click(b); return b; };

/* ---------- Playground ---------- */
export function openLab(host, side, part, ui) {
  let adj = clone(FRESH), chosen = null, width = 0, now = tune(part, adj);
  const mat = el('div', { className: 'mat' }), box = el('div', { className: 'live' }), root = box.attachShadow({ mode: 'open' }), css = el('style'), body = el('div'), foot = el('div', { className: 'foot' });
  root.append(css, body); mat.append(box); host.replaceChildren(mat, foot); host.className = 'lab';
  const roomy = part.inline ? Math.max(part.w + 40, 420) : part.w, most = Math.max(1200, roomy), least = Math.min(280, roomy); width = roomy; mat.style.background = part.back;
  const byId = i => { let r = null; walk(now.root, n => { if (n.i === i) r = n; }); return r; }, parentOf = i => { let r = null; walk(now.root, (n, up) => { if (n.i === i) r = up; }); return r; };
  function fit() {
    const W = host.clientWidth, H = host.clientHeight, top = ui.top() + 12, bot = 128, pad = 36; box.style.width = width + 'px'; mat.style.padding = pad + 'px';
    const w = width + pad * 2, h = mat.offsetHeight, s = Math.min(1.35, (W - 40) / w, Math.max(120, H - top - bot) / h); mat.style.transform = `translate(-50%,-50%) scale(${s})`; mat.style.top = `${top + (H - top - bot) / 2}px`;
  }
  function draw() {
    now = tune(part, adj); const v = marked(now); loadFonts(v.fonts); if (adj.font) loadFonts([`https://fonts.googleapis.com/css2?family=${adj.font.split('"')[1].replace(/ /g, '+')}:wght@400;500;600;700&display=swap`]);
    css.textContent = `${BASE}\n${v.css}\n.n-${chosen ?? 'none'}{outline:3px solid #ff6a2b!important;outline-offset:3px!important}`; body.innerHTML = v.html; body.style.cssText = part.inline ? 'display:flex;justify-content:center' : ''; fit(); refresh?.();
  }
  let refresh = null;
  root.addEventListener('click', e => {
    e.preventDefault(); let t = e.target; while (t && !(t.classList && [...t.classList].some(c => /^n-\d+$/.test(c)))) t = t.parentNode; if (!t) return;
    chosen = +[...t.classList].find(c => /^n-\d+$/.test(c)).slice(2); draw(); panel(); side.scrollTop = 0;
  }); root.addEventListener('submit', e => e.preventDefault());
  const deselect = e => { if (e.target === host || e.target === mat) { if (chosen === null) return; chosen = null; draw(); panel(); } }; host.addEventListener('click', deselect);
  const KIND = { h1: 'Heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', p: 'Text', span: 'Text', a: 'Link', button: 'Button', img: 'Picture', svg: 'Icon', input: 'Text field', ul: 'List', li: 'List item' };
  function piece() {
    const n = byId(chosen); if (!n) return []; const own = adj.own[n.i] ??= {}, set = (k, v) => { own[k] = v; draw(); }, said = (n.k || []).find(k => typeof k === 'string' && k.trim()), hint = n.x?.placeholder, up = parentOf(n.i), out = [];
    let ink = '#161618'; { let q = n; while (q) { if (q.s.color?.[0] === '#') { ink = q.s.color; break; } q = parentOf(q.i); } }
    if (said !== undefined || hint !== undefined) { const t = el('textarea', { value: adj.words[n.i] ?? (said ?? hint), rows: String(said ?? hint).length > 50 ? 3 : 1 }); t.setAttribute('aria-label', 'Words'); t.oninput = () => { adj.words[n.i] = t.value || ' '; draw(); }; out.push(t); }
    const wells = []; if (said !== undefined || n.t === 'svg') wells.push(well(n.t === 'svg' ? 'Icon' : 'Text', ink, v => set('color', v))); if (!/^(img|svg)$/.test(n.t)) wells.push(well('Background', n.s['background-color']?.[0] === '#' ? n.s['background-color'] : '#ffffff', v => set('background-color', v))); if (wells.length) out.push(el('div', { className: 'wells' }, ...wells));
    let size = 16; { let q = n; while (q) { if (q.s['font-size']) { size = parseFloat(q.s['font-size']); break; } q = parentOf(q.i); } }
    if (said !== undefined) out.push(slider('Size', 10, 120, 1, Math.round(size), v => v + ' px', v => { own['line-height'] = '1.2'; set('font-size', v + 'px'); }));
    if (!/^(svg)$/.test(n.t)) out.push(slider('Corners', 0, 60, 1, Math.min(60, parseFloat(n.s['border-radius']) || 0), v => v + ' px', v => set('border-radius', v + 'px')));
    if (!/^(img|svg)$/.test(n.t)) { const was = n.s.padding || '0', a = was.split(' ').map(x => parseFloat(x) || 0); out.push(slider('Inside space', 0, 80, 1, Math.min(80, Math.round(Math.max(...a))), v => v + ' px', v => { const m = Math.max(...a); set('padding', m ? a.map(x => Math.round(x * v / m) + 'px').join(' ') : v + 'px'); })); }
    return [el('div', { className: 'piece' }, el('div', { className: 'head' }, el('h3', { textContent: `This piece: ${KIND[n.t] || 'Box'}` }), button('Done', () => { chosen = null; draw(); panel(); }, 'clear')), ...out, ...(up ? [button('Pick the box around it', () => { chosen = up.i; draw(); panel(); }, 'clear')] : []))];
  }
  function panel() {
    const back = button('Back to the part', ui.back); back.id = 'back';
    const colours = coloursOf(part), pct = v => Math.round(v * 100) + '%', turn = (k, max) => slider({ round: 'Corners', space: 'Spacing', text: 'Text size' }[k], k === 'text' ? .6 : 0, max, .05, adj[k], pct, v => { adj[k] = v; draw(); });
    const code = ui.code(() => { const c = tune(part, adj); return c; }); refresh = code.refresh;
    side.replaceChildren(back, el('h2', { textContent: 'Playground' }), el('p', { className: 'why', textContent: `${part.title}, running as real code. Click any piece of it to change it.` }), ...piece(),
      el('h3', { textContent: 'Colours' }), el('div', { className: 'wells' }, ...colours.map(h => well('', adj.map[h] || h, v => { adj.map[h] = v; draw(); }))),
      turn('round', 3), turn('space', 2), turn('text', 1.6), slider('Colour shift', 0, 350, 10, adj.hue, v => v + '°', v => { adj.hue = v; draw(); }), choice('Font', FONTS, adj.font ? adj.font.split('"')[1] : '', v => { adj.font = fontValue(v); draw(); }),
      el('div', { className: 'row' }, button('Surprise me', surprise), button('Start again', () => { adj = clone(FRESH); chosen = null; draw(); panel(); })), ui.add(() => tune(part, adj)), code.box);
  }
  function surprise() { const any = a => a[Math.floor(Math.random() * a.length)]; adj = { ...clone(FRESH), own: adj.own, words: adj.words, hue: any([40, 80, 120, 160, 200, 240, 280, 320]), round: any([0, .4, 1, 1.8, 2.6]), space: any([.8, 1, 1.15, 1.3]), font: fontValue(any(FONTS)[0]) }; draw(); const top = side.scrollTop; panel(); side.scrollTop = top; if (!calm) mat.animate([{ rotate: '-1.2deg' }, { rotate: '.8deg' }, { rotate: '0deg' }], { duration: 320, easing: 'ease-out' }); }
  foot.append(slider('Width', least, most, 1, width, v => Math.round(v) + ' px', v => { width = v; fit(); }));
  const ro = new ResizeObserver(() => { fit(); }); ro.observe(host); ro.observe(box); panel(); draw(); side.scrollTop = 0; document.fonts?.ready.then(fit);
  return { kind: 'lab', E: 0, setE() { }, spin() { }, reset() { }, pick() { chosen = null; draw(); }, list: panel, close() { ro.disconnect(); host.removeEventListener('click', deselect); host.replaceChildren(); host.className = ''; } };
}

/* ---------- Mashup ---------- */
const KEY = 'unstack-mashup', MOST = 14;
export const tray = { items: [], look: { back: '#ffffff', gap: 32, font: '' } };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(s?.items)) { tray.items = s.items.slice(0, MOST).filter(i => i?.part?.root).map(i => ({ size: /^(full|half|third|small)$/.test(i.size) ? i.size : 'full', part: safePart(i.part) })); if (/^#[0-9a-f]{6}$/i.test(s.look?.back)) tray.look.back = s.look.back; tray.look.gap = clamp(+s.look?.gap || 0, 0, 120); if (FONTS.some(f => f[0] === s.look?.font)) tray.look.font = s.look.font; } } catch { }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(tray)); } catch { } };
export function addPart(part) { if (tray.items.length >= MOST) return false; const w = part.w; tray.items.push({ part: clone(part), size: part.full || w > 820 ? 'full' : part.inline ? 'small' : w > 430 ? 'half' : 'third' }); keep(); return true; }
/* A ready-made mix of the built-in examples */
export function example(sites) { tray.items = []; for (const [site, from, want] of sites) for (const [name, nth, size] of want) { const p = site.parts.filter(p => p.name === name)[nth]; if (!p) continue; const c = cut(site, { ...p, i: site.parts.indexOf(p) }, from); if (c && !c.big) { addPart(c); if (size) tray.items.at(-1).size = size; } } keep(); }

export function openMash(host, side, ui) {
  let E = 0, chosen = -1, spinning = 0, tilt = 0, spin = 0, lift = 0, pan = 0, drag = null, timer; const look = tray.look, sheet = el('div', { className: 'sheet' }); host.replaceChildren(sheet); host.className = 'mash';
  const dressed = p => look.font ? tune(p, { ...clone(FRESH), font: fontValue(look.font) }) : p;
  function build() {
    sheet.style.background = look.back; sheet.style.gap = look.gap + 'px'; sheet.style.padding = look.gap + 'px 0'; sheet.style.setProperty('--gap', look.gap + 'px'); if (look.font) loadFonts([`https://fonts.googleapis.com/css2?family=${look.font.replace(/ /g, '+')}:wght@400;500;600;700&display=swap`]);
    sheet.replaceChildren(...tray.items.map((it, i) => { const v = live(dressed(it.part), 'part'), slot = el('div', { className: `slot ${it.size}` }), box = el('div', { className: 'live' }), r = box.attachShadow({ mode: 'open' }); r.append(el('style', { textContent: `${BASE}\n${v.css}` }), Object.assign(document.createElement('div'), { innerHTML: v.html })); loadFonts(v.fonts); if (it.size === 'small') box.style.width = it.part.w + 'px'; r.addEventListener('click', e => e.preventDefault()); r.addEventListener('submit', e => e.preventDefault()); slot.append(box); slot.dataset.i = i; slot.classList.toggle('on', i === chosen); return slot; }));
    if (!tray.items.length) sheet.append(el('p', { className: 'empty', textContent: 'Your page is empty' })); place();
  }
  let s = 1;
  function place() {
    const W = host.clientWidth, H = host.clientHeight, top = ui.top() + 6, bar = ui.bar(), room = Math.max(120, H - top - bar), h = sheet.offsetHeight, wide = (W - 48) / 1200; s = E > .05 ? Math.min(wide * .72, room / h * .95) : clamp(room / h, W < 600 || matchMedia('(pointer:coarse)').matches ? .1 : wide * .6, wide); /* touch screens have no wheel to scroll with, so they see the whole page */ const over = Math.max(0, h * s - room); pan = clamp(pan, 0, over);
    /* A page taller than the space scrolls inside it, and fades out before it reaches the controls */
    host.style.maskImage = E <= .05 && over > 1 ? `linear-gradient(#0000 ${top - 14}px, #000 ${top}px, #000 ${H - bar - 26}px, #0000 ${H - bar}px)` : '';
    host.parentElement.classList.toggle('blank', !tray.items.length);
    sheet.style.transform = `translate(-50%,-50%) translateY(${E > .05 ? 0 : over / 2 - pan}px) scale(${s}) rotateX(${tilt}deg) rotateZ(${spin}deg)`; sheet.style.top = top + room / 2 + 'px';
    [...sheet.querySelectorAll('.slot')].forEach((x, i) => { if (x !== drag?.slot) x.style.transform = `translateZ(${E * (90 + i * 70)}px)`; x.classList.toggle('up', E > .05); });
  }
  const setE = v => { E = v; if (v > .05 && !tilt) { tilt = 54; spin = -28; } if (v <= .05) { tilt = spin = 0; } place(); };
  /* Drag a part onto another to swap places. Burst apart, dragging turns the page instead. */
  const slotAt = e => { const list = [...sheet.querySelectorAll('.slot')]; return list.find(x => x !== drag?.slot && (r => e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom)(x.getBoundingClientRect())); };
  const downOn = e => { if (e.button) return; const slot = e.target.closest?.('.slot'); drag = { x: e.clientX, y: e.clientY, tilt, spin, slot: E > .05 ? null : slot, hit: slot, far: 0 }; host.setPointerCapture(e.pointerId); };
  const moveOn = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far < 6) return; if (E > .05) { spin = drag.spin - dx * .3; tilt = clamp(drag.tilt - dy * .25, 5, 80); sheet.classList.add('hand'); return place(); } if (!drag.slot) return; drag.slot.classList.add('held'); drag.slot.style.transform = `translate(${dx / s}px,${dy / s}px)`; const over = slotAt(e); sheet.querySelectorAll('.slot').forEach(x => x.classList.toggle('over', x === over)); };
  const upOn = e => { if (!drag) return; const d = drag, over = d.slot && d.far >= 6 ? slotAt(e) : null; drag = null; sheet.classList.remove('hand'); if (d.far < 6) { chosen = d.hit ? +d.hit.dataset.i : -1; build(); return panel(); } if (over) { move(+d.slot.dataset.i, +over.dataset.i); } else build(); };
  const wheel = e => { if (E > .05) return; e.preventDefault(); pan += e.deltaY * (e.deltaMode === 1 ? 30 : 1); sheet.classList.add('hand'); place(); clearTimeout(timer); timer = setTimeout(() => sheet.classList.remove('hand'), 200); };
  sheet.addEventListener('dragstart', e => e.preventDefault()); // or the browser drags the picture itself
  host.addEventListener('pointerdown', downOn); host.addEventListener('pointermove', moveOn); host.addEventListener('pointerup', upOn); host.addEventListener('pointercancel', upOn); host.addEventListener('wheel', wheel, { passive: false });
  const move = (a, b) => { if (b < 0 || b >= tray.items.length || a === b) return build(); const [x] = tray.items.splice(a, 1); tray.items.splice(b, 0, x); if (chosen >= 0) chosen = b; keep(); build(); panel(); };
  const whole = () => page(tray.items.map(i => ({ ...i, part: dressed(i.part) })), look), file = () => URL.createObjectURL(new Blob([whole()], { type: 'text/html' }));
  function panel() {
    const top = side.scrollTop, back = button('Back to the site', ui.back); back.id = 'back'; const n = tray.items.length, from = new Set(tray.items.map(i => i.part.from)).size;
    const list = el('ol', { className: 'pieces' }, ...tray.items.map((it, i) => {
      const act = (t, name, f, off) => { const b = button(t, f); b.setAttribute('aria-label', `${name}: ${it.part.title}`); b.title = name; b.disabled = !!off; return b; };
      const li = el('li', {}, el('div', {}, el('b', { textContent: it.part.title }), el('span', { textContent: 'from ' + it.part.from })), choice('', [['full', 'Full'], ['half', 'Half'], ['third', 'Third'], ['small', 'Auto']], it.size, v => { it.size = v; keep(); build(); }), act('↑', 'Move up', () => move(i, i - 1), !i), act('↓', 'Move down', () => move(i, i + 1), i === n - 1), act('×', 'Remove', () => { tray.items.splice(i, 1); chosen = -1; keep(); ui.count(); build(); panel(); }));
      li.querySelector('select').setAttribute('aria-label', `Width of ${it.part.title}`); if (i === chosen) li.className = 'on'; return li;
    }));
    const body = n ? [list, el('div', { className: 'wells' }, well('Page colour', look.back, v => { look.back = v; keep(); sheet.style.background = v; })), slider('Gap', 0, 120, 4, look.gap, v => v + ' px', v => { look.gap = v; keep(); build(); }), choice('Font', [['', 'As they are'], ...FONTS.slice(1)], look.font, v => { look.font = v; keep(); build(); }),
      el('div', { className: 'row' }, button('Copy the page', b => ui.copy(b, whole()), 'go')), el('div', { className: 'row' }, button('Open full size', () => { const u = file(); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); }), button('Download', () => { const u = file(); el('a', { href: u, download: 'my-mashup.html' }).click(); setTimeout(() => URL.revokeObjectURL(u), 10000); }), button('Clear all', () => { tray.items = []; chosen = -1; keep(); ui.count(); build(); panel(); })),
      el('p', { className: 'miss', textContent: 'The designs belong to the sites they came from. Use this for ideas, and swap in your own words, pictures and brand before you publish.' })]
      : [el('p', { className: 'miss', textContent: 'Open any part of any site and press Add to mashup. Then come back here to arrange them into one page.' }), el('div', { className: 'row', style: 'margin-top:16px' }, button('Show me an example', async () => { await ui.example(); ui.count(); build(); panel(); show(); }, 'go'))];
    side.replaceChildren(back, el('h2', { textContent: 'Mashup' }), el('p', { className: 'why', textContent: n ? `${n} part${n > 1 ? 's' : ''} from ${from} site${from > 1 ? 's' : ''}, in one real page. Drag a part onto another to move it.` : 'Build one page from parts of different sites.' }), ...body); side.scrollTop = top;
  }
  /* The parts fly in and land */
  function show() { if (!tray.items.length || calm) return; sheet.classList.add('hand'); setE(1); ui.label(); setTimeout(() => { sheet.classList.remove('hand'); setTimeout(() => { setE(0); ui.label(); }, 450); }, 60); }
  const ro = new ResizeObserver(place); ro.observe(host); ro.observe(sheet); sheet.classList.add('hand'); build(); panel(); side.scrollTop = 0; requestAnimationFrame(() => { if (!E) sheet.classList.remove('hand'); }); show();
  const spinOn = on => { cancelAnimationFrame(spinning); spinning = 0; sheet.classList.toggle('hand', !!on); if (!on) return; if (E < .05) { setE(1); ui.label(); } let last = performance.now(); const f = t => { spin += (t - last) / 1000 * 16; last = t; place(); spinning = requestAnimationFrame(f); }; spinning = requestAnimationFrame(f); };
  return { kind: 'mash', get E() { return E; }, setE, spin: spinOn, reset() { spinOn(false); pan = 0; tilt = spin = 0; setE(E); }, pick() { chosen = -1; build(); }, list: panel, close() { spinOn(false); ro.disconnect(); for (const [k, f] of [['pointerdown', downOn], ['pointermove', moveOn], ['pointerup', upOn], ['pointercancel', upOn], ['wheel', wheel]]) host.removeEventListener(k, f); host.style.maskImage = ''; host.replaceChildren(); host.className = ''; } };
}

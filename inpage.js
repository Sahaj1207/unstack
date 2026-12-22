/* Runs inside the visited page. Finds the parts by rule, measures them and writes their code.
   Returns plain data; adds data-td="depth" marks so capture.js can photograph one layer at a time. */
export function inspect({ maxH, maxParts }) {
  const W = document.documentElement.clientWidth;
  const INH = ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'white-space', 'text-transform', 'list-style-type'];
  const OWN = ['display', 'position', 'top', 'left', 'right', 'bottom', 'z-index', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-self', 'justify-self', 'flex-grow', 'flex-shrink', 'flex-basis', 'gap', 'grid-template-columns', 'padding', 'margin', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'box-shadow', 'background-color', 'background-size', 'background-position', 'overflow', 'opacity', 'transform', 'text-decoration-line', 'object-fit', 'max-width'];
  const val = (c, p) => { const v = c.getPropertyValue(p); return p.startsWith('border-') && /^0px /.test(v) && p !== 'border-radius' ? '0px' : v; };

  /* Browser defaults, read from an empty frame so the page's own CSS can't leak in */
  const frame = document.createElement('iframe'); frame.style.cssText = 'position:fixed;width:10px;height:10px;left:-99px;visibility:hidden';
  document.documentElement.append(frame); const fd = frame.contentDocument, defs = {};
  const base = tag => defs[tag] ??= (() => { const e = tag === 'svg' ? fd.createElementNS('http://www.w3.org/2000/svg', tag) : fd.createElement(tag); if (tag === 'a') e.href = '#'; fd.body.append(e); const c = frame.contentWindow.getComputedStyle(e), o = {}; for (const p of [...INH, ...OWN]) o[p] = val(c, p); e.remove(); return o; })();
  const memo = new Map();
  const read = el => { let o = memo.get(el); if (!o) { const c = getComputedStyle(el); o = {}; for (const p of [...INH, ...OWN, 'height', 'visibility', 'background-image']) o[p] = val(c, p); memo.set(el, o); } return o; };

  const solid = c => !!c && c !== 'transparent' && !/(,|\/) ?0\)$/.test(c);
  const box = el => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };
  /* What can be seen of an element once scrolling rows and clipped boxes around it have cut it off */
  const shown = el => { let { x, y, w, h } = box(el), r = x + w, b = y + h; for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = box(p); if (s.overflowX !== 'visible') { x = Math.max(x, q.x); r = Math.min(r, q.x + q.w); } if (s.overflowY !== 'visible') { y = Math.max(y, q.y); b = Math.min(b, q.y + q.h); } } x = Math.max(0, x); r = Math.min(W, r); return { x, y, w: r - x, h: b - y }; };
  const seen = el => { const r = box(el), s = read(el); return r.w > 3 && r.h > 3 && r.y < maxH - 20 && r.x < W && r.x + r.w > 0 && r.y + r.h > 0 && s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > .05; };
  const words = el => (el.innerText || '').trim();
  const sig = e => e.localName + '.' + (e.classList[0] || '');
  const alike = e => (homeOf(e) ? kidsOf(homeOf(e)) : []).filter(x => x !== e && sig(x) === sig(e) && seen(x) && Math.abs(box(x).w - box(e).w) < 40);
  const skip = /^(script|style|noscript|template|link|meta|br|hr|iframe|source|track|path)$/;
  /* Some builders (Framer, for one) wrap things in boxes with "display: contents". Those have no size of their own, so look straight through them */
  const hollow = e => read(e).display === 'contents';
  const kidsOf = el => [...el.children].flatMap(k => skip.test(k.localName) || k === frame ? [] : hollow(k) ? kidsOf(k) : [k]);
  const homeOf = e => { let p = e.parentElement; while (p && p !== document.body && hollow(p)) p = p.parentElement; return p; };

  /* ---- Full-width sections ---- */
  function sections() {
    const out = [];
    const split = el => {
      const r = box(el), t = el.localName, kids = kidsOf(el).filter(seen);
      const big = kids.filter(k => { const b = box(k); return b.w >= W * .6 && b.h >= 36; });
      const stacked = big.filter((k, i) => !i || box(k).y >= box(big[i - 1]).y + box(big[i - 1]).h * .5);
      const whole = /^(header|footer|nav|form)$/.test(t) || (/^(section|article)$/.test(t) && r.h < 2600);
      if (el === document.body || (!whole && stacked.length >= 2 && r.h > 420) || (!whole && big.length === 1 && box(big[0]).h > r.h * .85 && !solid(read(el)['background-color']))) { (el === document.body ? kids.filter(k => box(k).w >= W * .4) : big).forEach(split); return; }
      if (r.w >= W * .4 && r.h >= 30) out.push(el);
    };
    split(document.body);
    return out.filter(e => !out.some(o => o !== e && o.contains(e))).sort((a, b) => box(a).y - box(b).y).slice(0, 45);
  }

  function nameSection(e, i, n) {
    if (sides.includes(e)) return ['Sidebar', 'A tall menu down one side of the page'];
    const t = e.localName, r = box(e), id = (e.id + ' ' + e.className).toString().toLowerCase();
    const cv = e.localName === 'canvas' ? e : [...e.querySelectorAll('canvas')].find(c => box(c).w * box(c).h > r.w * r.h * .6);
    if (cv && words(e).length < 40) return is3d(cv) ? ['3D scene', 'A WebGL canvas. The browser sees it as one picture'] : ['Canvas', 'A drawing made by script'];
    if (t === 'footer' || (i === n - 1 && /footer/.test(id)) || (i === n - 1 && e.querySelector('footer'))) return ['Footer', 'A footer at the end of the page'];
    if (r.y < 160 && r.h < 170 && (/^(header|nav)$/.test(t) || e.querySelector('nav') || e.querySelectorAll('a').length > 2)) return ['Navbar', 'A row of links at the top of the page'];
    if (e.querySelector('h1') || (i < 2 && r.y < 160 && r.h > 300)) return ['Hero', 'The section that holds the main heading'];
    const g = [e, ...e.querySelectorAll('*')].find(x => { const k = kidsOf(x).filter(seen); return k.length > 2 && new Set(k.map(sig)).size === 1 && box(k[0]).h > 90 && box(k[0]).w > 110 && box(k[0]).w < W * .55; });
    if (e.querySelector('input:not([type=hidden]),textarea') && !g) return ['Form section', 'A section built around a form'];
    if (g) { const k = kidsOf(g).filter(seen).length; return ['Card grid', k + ' matching blocks in one section']; }
    if (r.h < 170) return ['Strip', 'A short band across the page'];
    if (e.querySelector('img,picture,svg,video')) return ['Feature', 'Text beside a picture'];
    return ['Section', 'A block across the page'];
  }
  const is3d = c => /webgl|webgpu/.test(c.__td || '');

  /* ---- Smaller parts inside a section ---- */
  function namePart(e) {
    const t = e.localName, s = read(e), r = box(e), txt = words(e), filled = solid(s['background-color']) || s['background-image'] !== 'none', edged = parseFloat(s['border-top']) > 0;
    if (r.w < 24 || r.h < 11) return null;
    if (t === 'canvas') return is3d(e) ? ['3D scene', 'A WebGL canvas. The browser sees it as one picture'] : ['Canvas', 'A drawing made by script'];
    if (t === 'video') return ['Video', 'A video, frozen on one frame'];
    if (/^(img|picture|svg)$/.test(t)) return r.w > 56 && r.h > 40 ? ['Picture', 'An image or illustration'] : null;
    if (t === 'form') return ['Form', 'A form people fill in'];
    if (/^(input|textarea|select)$/.test(t)) return e.type === 'submit' ? ['Button', 'The form\'s submit button'] : ['Text field', 'An input people type into'];
    if ((t === 'button' || e.getAttribute('role') === 'button' || t === 'a') && r.h < 92 && r.w < 420 && txt.length < 48 && (filled || edged) && r.h > 20) return ['Button', 'A link or button with its own shape'];
    if (t === 'a' && box(e).y < 160 && box(e).x < W * .45 && (e.querySelector('img,svg') || /logo|brand/i.test(e.className?.baseVal ?? e.className)) && r.w < 360 && r.h < 110) return ['Logo', 'A linked mark near the top left'];
    if (/^h[1-6]$/.test(t) && txt) return [t === 'h1' ? 'Main heading' : 'Heading', 'Marked as ' + t.toUpperCase() + ' in the page'];
    if (/^(nav|ul)$/.test(t) && r.h < 90 && e.querySelectorAll('a').length > 2) return ['Links', e.querySelectorAll('a').length + ' links together'];
    if (r.h > 56 && r.w > 110 && r.w < W * .7 && t !== 'a' && kidsOf(e).length > 1 && (txt || e.querySelector('img,svg'))) { const n = alike(e).length; if (n > 1 || (n && filled)) return [filled || edged ? 'Card' : 'Column', (n + 1) + ' blocks share this structure']; }
    if ((filled || edged) && r.h > 120 && r.w > 180 && r.w < W * .7 && txt) return ['Panel', 'A filled box with content inside'];
    if (t === 'p' || t === 'blockquote') return txt ? ['Text', 'A paragraph'] : null;
    if (!kidsOf(e).length && txt.length > 24 && r.w > 90) return ['Text', 'A block of text'];
    return null;
  }

  const parts = [], els = [];
  const add = (el, parent, depth, [name, why]) => { const r = depth ? shown(el) : box(el); parts.push({ parent, depth, name, why, x: Math.max(0, r.x), y: Math.max(0, r.y), w: Math.min(W, r.x + r.w) - Math.max(0, r.x), h: Math.min(maxH, r.y + r.h) - Math.max(0, r.y) }); els.push(el); return parts.length - 1; };
  const LEAF = /^(Logo|Links|Picture|Button|Text|Heading|Main heading|Text field|Video|Canvas|3D scene)$/;
  /* Some sites draw the same text twice, one copy over the other. Keep one; hide the other with it. */
  const twins = [];
  const twin = (r, name, depth, el) => parts.some((q, i) => q.depth === depth && q.name === name && els[i] !== el && Math.min(q.x + q.w, r.x + r.w) - Math.max(q.x, r.x) > .85 * Math.max(q.w, r.w) && Math.min(q.y + q.h, r.y + r.h) - Math.max(q.y, r.y) > .85 * Math.max(q.h, r.h));
  const walk = (el, parent, depth) => {
    for (const k of kidsOf(el)) {
      if (!seen(k)) {
        /* A wrapper with no height can still hold visible things that are placed outside it */
        const b = box(k), s = read(k); if ((b.w <= 3 || b.h <= 3) && k.children.length && k.localName !== 'svg' && s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > .05) walk(k, parent, depth);
        continue;
      }
      const hit = namePart(k), p = parts[parent], full = box(k), r = shown(k);
      if (r.w < 8 || r.h < 8) continue;
      if (hit && (r.w < full.w * .3 || r.h < full.h * .3)) continue; // scrolled out of sight
      if (hit && parts.length >= 1500) continue;
      const drawn = /^(canvas|video)$/.test(k.localName);
      const same = hit && !drawn && r.w > p.w * .96 && r.h > p.h * .96;
      if (!hit || same || (depth === 2 && !LEAF.test(hit[0]))) { if (k.localName !== 'svg') walk(k, parent, depth); continue; }
      if (twin(r, hit[0], depth, k)) { twins.push([k, depth]); continue; }
      const i = add(k, parent, depth, hit);
      if (drawn && depth === 1) { parts[i].under = true; k.setAttribute('data-td-under', ''); }
      if (depth < 2 && !LEAF.test(hit[0])) walk(k, i, depth + 1);
    }
  };
  const tops = sections();
  /* Tall side menus sit beside the sections, not between them */
  const sides = [...document.body.querySelectorAll('aside,nav,div,section')].filter(e => { const r = box(e); return r.w > 110 && r.w < W * .4 && r.h > 560 && (r.x < 5 || r.x + r.w > W - 5) && seen(e) && e.querySelectorAll('a').length > 3 && !tops.some(t => t.contains(e)); }).filter((e, i, a) => !a.some(o => o !== e && o.contains(e))).slice(0, 2);
  tops.push(...sides);
  tops.forEach((el, i) => add(el, -1, 0, nameSection(el, i, tops.length)));
  /* Side menus first: they must not run out of room after a long page */
  tops.map((el, i) => [el, i]).sort((a, b) => sides.includes(b[0]) - sides.includes(a[0])).forEach(([el, i]) => { if (!/^(3D scene|Canvas)$/.test(parts[i].name)) walk(el, i, 1); });
  /* Too many parts to lift smoothly. First leave the smallest ones attached to their cards, from the bottom up;
     if that isn't enough, end the page where the parts end. */
  const keepOnly = ok => { const at = [], P = [], L = []; parts.forEach((p, i) => { const k = ok(p, i) && (p.parent < 0 || at[p.parent] >= 0); at[i] = k ? P.length : -1; if (k) { if (p.parent >= 0) p.parent = at[p.parent]; P.push(p); L.push(els[i]); } }); parts.splice(0, Infinity, ...P); els.splice(0, Infinity, ...L); };
  if (parts.length > maxParts) {
    const small = parts.map((p, i) => [p, i]).filter(([p]) => p.depth === 2).sort((a, b) => b[0].y - a[0].y), drop = new Set(small.slice(0, parts.length - maxParts).map(x => x[1]));
    keepOnly((p, i) => !drop.has(i));
  }
  if (parts.length > maxParts) {
    const ys = parts.filter(p => p.depth && !(parts[p.parent].name === 'Sidebar')).map(p => p.y).sort((a, b) => a - b), cut = ys[Math.max(1, maxParts - (parts.length - ys.length))];
    if (cut > 500) { maxH = Math.min(maxH, cut); keepOnly(p => p.y < cut - 8); parts.forEach(p => { p.h = Math.min(p.h, cut - p.y); }); }
  }
  els.forEach((el, i) => { el.setAttribute('data-td', parts[i].depth); el.setAttribute('data-td-i', i); });
  twins.forEach(([el, d]) => el.setAttribute('data-td', d));
  /* A header that sits on top of the hero has to be photographed on its own */
  parts.forEach((p, i) => { if (!p.depth && parts.some((q, j) => !q.depth && j !== i && p.w * p.h < q.w * q.h && p.x < q.x + q.w - 4 && q.x < p.x + p.w - 4 && p.y < q.y + q.h - 6 && q.y < p.y + p.h - 6)) { p.over = true; els[i].setAttribute('data-td-over', ''); } });

  /* Sections meet edge to edge, so nothing shows through between them */
  parts.forEach(p => { if (p.name === 'Sidebar') p.side = true; });
  const flow = parts.filter(p => !p.depth && !p.side && !p.over).sort((a, b) => a.y - b.y);
  if (!sides.length) flow.forEach(p => { p.x = 0; p.w = W; });
  const extra = [];
  flow.forEach((p, i) => { const next = flow[i + 1], start = i ? null : 0; if (start === 0 && p.y > 0 && p.y < 60) { p.h += p.y; p.y = 0; } if (!next) return; const gap = next.y - (p.y + p.h); if (gap > 0 && gap <= 180) p.h += gap; else if (gap > 180) extra.push({ parent: -1, depth: 0, name: 'Section', why: 'Part of the page between two sections', x: p.x, y: p.y + p.h, w: p.w, h: gap, filled: false, radius: '0px', colours: [], rows: [['Size', Math.round(p.w) + ' × ' + Math.round(gap) + ' px']], code: null }); });

  /* ---- Facts and code ---- */
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const hexes = new Map();
  const hex = c => { if (!hexes.has(c)) { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; hexes.set(c, d[3] > 250 ? '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('') : c); } return hexes.get(c); };
  const px = v => v.replace(/(\d+\.\d+)px/g, (_, n) => Math.round(n) + 'px');
  const own = e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
  const VOID = /^(input|img|br|hr)$/;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function diff(el, root) {
    const s = read(el), b = base(el.localName), up = root ? null : read(el.parentElement), o = {};
    const resets = /^(button|input|select|textarea|h\d|b|strong|em|a|i|code|pre)$/.test(el.localName);
    for (const p of INH) if (up && !resets ? s[p] !== up[p] : s[p] !== b[p] || (up && s[p] !== up[p])) o[p] = s[p];
    for (const p of OWN) if (s[p] !== b[p]) o[p] = s[p];
    if (s.position === 'static') for (const p of ['top', 'left', 'right', 'bottom']) delete o[p];
    if (/%/.test(b['max-width']) && o['max-width'] === '100%') delete o['max-width'];
    return o;
  }
  const NICE = { h1: 'title', h2: 'title', h3: 'title', h4: 'title', p: 'text', a: 'link', img: 'picture', svg: 'icon', input: 'field', button: 'button', ul: 'list', li: 'item', span: 'label', nav: 'links' };
  function code(p, root) {
    if (/^(3D scene|Canvas|Video)$/.test(p.name)) return null;
    if (root.querySelectorAll('*').length > 260) return { big: true };
    const rules = new Map(), used = {}, colours = new Map();
    const name = p.name.toLowerCase().replace(/\W+/g, '-').replace(/^(\d)/, 'x$1');
    const paint = v => v.replace(/(rgba?|oklch|oklab|lab|lch|color|hsla?)\([^)]*\)/g, m => { const h = hex(m); if (h[0] !== '#') return h; if (!colours.has(h)) colours.set(h, '--colour-' + (colours.size + 1)); return `var(${colours.get(h)})`; });
    const css = (el, top) => {
      const o = diff(el, top), s = read(el), r = box(el);
      if (top) for (const k of ['margin', 'position', 'top', 'left', 'right', 'bottom', 'z-index', 'transform', 'align-self', 'justify-self', 'opacity', 'flex-grow', 'flex-shrink', 'flex-basis']) delete o[k];
      const g = o['grid-template-columns'];
      if (g && /^[\d.]+px( [\d.]+px)*$/.test(g)) { const c = g.split(' ').map(parseFloat), m = Math.min(...c.filter(Boolean)); o['grid-template-columns'] = c.every(v => Math.abs(v - m) < 2) ? `repeat(${c.length}, minmax(0, 1fr))` : c.map(v => +(v / m).toFixed(2) + 'fr').join(' '); } else if (g) delete o['grid-template-columns'];
      if (/^(img|svg|picture|video|canvas)$/.test(el.localName)) { o.width = r.w > 200 ? '100%' : Math.round(r.w) + 'px'; o.height = Math.round(r.h) + 'px'; o.background = '#ddd'; delete o['background-color']; }
      else if (s['background-image'].includes('gradient(') && !s['background-image'].includes('url(')) o['background-image'] = s['background-image'];
      return Object.entries(o).filter(([, v]) => v).map(([k, v]) => `  ${k}: ${paint(px(v))};`).join('\n');
    };
    const cls = (el, top) => { const c = css(el, top); if (!c) return ''; if (rules.has(c)) return rules.get(c); let n = top ? name : NICE[el.localName] || 'box'; used[n] = (used[n] || 0) + 1; if (used[n] > 1) n += '-' + used[n]; rules.set(c, n); return n; };
    /* Their structure and spacing, your words and pictures */
    const filler = el => { const h = el.closest('h1,h2,h3,h4,h5,h6'), b = el.closest('button,a'); return h ? 'Your heading' : b ? 'Label' : words(el).length > 40 ? 'Your text goes here. Keep it about this long so the layout holds.' : 'Your text'; };
    const out = (el, jsx, pad, top) => {
      const t = el.localName, c = cls(el, top); let a = c ? ` ${jsx ? 'className' : 'class'}="${c}"` : '';
      if (t === 'svg') return `${pad}<svg${a} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="currentColor" /></svg>`;
      if (/^(img|picture|video|canvas)$/.test(t)) return `${pad}<img${a} src="/your-image.jpg" alt=""${jsx ? ' />' : '>'}`;
      if (t === 'a') a += ' href="#"';
      if (t === 'input') a += ` type="${esc(el.type || 'text')}" placeholder="Your hint"`;
      if (t === 'button') a += ' type="button"';
      if (VOID.test(t)) return `${pad}<${t}${a}${jsx ? ' />' : '>'}`;
      const tag = /-/.test(t) ? 'div' : t, kids = [...el.childNodes].filter(n => n.nodeType === 1 ? !skip.test(n.localName) && read(n).display !== 'none' : n.nodeType === 3 && n.data.trim());
      if (!kids.length) return `${pad}<${tag}${a}></${tag}>`;
      if (kids.every(n => n.nodeType === 3)) return `${pad}<${tag}${a}>${filler(el)}</${tag}>`;
      return `${pad}<${tag}${a}>\n${kids.map(n => n.nodeType === 3 ? `${pad}  ${filler(el)}` : out(n, jsx, pad + '  ', false)).join('\n')}\n${pad}</${tag}>`;
    };
    const jsx = out(root, true, '    ', true); for (const k in used) delete used[k]; rules.clear(); const html = out(root, false, '', true);
    const N = name.replace(/(^|-)(\w)/g, (_, a, b) => b.toUpperCase());
    const vars = colours.size ? `:root {\n  /* Swap these for your own colours */\n${[...colours].map(([h, v]) => `  ${v}: ${h};`).join('\n')}\n}\n\n` : '';
    return { React: `import './${N}.css';\n\nexport function ${N}() {\n  return (\n${jsx}\n  );\n}`, CSS: `${vars}* { box-sizing: border-box; }\n\n` + [...rules].map(([c, n]) => `.${n} {\n${c}\n}`).join('\n\n'), HTML: html };
  }
  parts.forEach((p, i) => {
    const el = els[i], s = read(el), all = [el, ...el.querySelectorAll('*')].slice(0, 400), cols = new Set(), fonts = new Set();
    for (const e of all) { if (skip.test(e.localName) || e.closest('svg')) continue; const q = read(e); if (solid(q['background-color'])) cols.add(hex(q['background-color'])); if (own(e)) { cols.add(hex(q.color)); fonts.add(q['font-family'].split(',')[0].replace(/["']/g, '') + ' ' + q['font-weight'] + ', ' + px(q['font-size'])); } }
    p.colours = [...cols].filter(c => c[0] === '#').slice(0, 8);
    /* Call a plain section by its own heading */
    if (!p.depth && /^(Section|Strip|Feature|Card grid|Form section)$/.test(p.name)) { const h = [...el.querySelectorAll('h1,h2,h3')].find(x => seen(x) && words(x)), t = h && words(h).replace(/\s+/g, ' '); if (t) p.title = t.length > 30 ? t.slice(0, 28).replace(/\s+\S*$/, '') + '…' : t; }
    p.radius = s['border-radius'];
    p.filled = solid(s['background-color']);
    p.rows = [['Size', Math.round(box(el).w) + ' × ' + Math.round(box(el).h) + ' px'], ['Type', [...fonts].slice(0, 4).join('\n')], ['Layout', /flex/.test(s.display) ? (s['flex-direction'].startsWith('column') ? 'Flex column' : 'Flex row') : /grid/.test(s.display) ? s['grid-template-columns'].split(' ').length + '-column grid' : ''], ['Gap', /[1-9]/.test(s.gap) ? px(s.gap) : ''], ['Padding', /[1-9]/.test(s.padding) ? px(s.padding) : ''], ['Corners', /[1-9]/.test(s['border-radius']) ? px(s['border-radius']) : '']].filter(r => r[1]);
    try { p.code = code(p, el); } catch { p.code = null; }
  });
  frame.remove();
  parts.push(...extra);
  const bottom = Math.max(...parts.filter(p => !p.depth).map(p => p.y + p.h), 0);
  return { title: document.title, width: W, height: Math.min(maxH, Math.ceil(bottom)), full: document.documentElement.scrollHeight, parts };
}

/* Turns a copied part (the tree made by grab.js) into code that works on its own.
   No page access in here: a tree goes in, text comes out. */

const PHOTO = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 30' preserveAspectRatio='xMidYMid slice'%3E%3Cpath fill='%23c9cede' d='M0 0h40v30H0z'/%3E%3Ccircle cx='29' cy='9' r='3.5' fill='%23eef0f6'/%3E%3Cpath fill='%23a3abc2' d='m0 30 13-15 9 9 6-6 12 12z'/%3E%3C/svg%3E\")", PHOTOSRC = PHOTO.slice(5, -2);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const clone = x => JSON.parse(JSON.stringify(x));
export const kidsOf = n => (n.k || []).filter(k => typeof k !== 'string');
export function walk(n, f, up = null) { f(n, up); for (const k of kidsOf(n)) walk(k, f, n); }
const find = (n, i) => { if (n.i === i) return n; for (const k of kidsOf(n)) { const r = find(k, i); if (r) return r; } return null; };

/* ---------- Safety ---------- */
/* A part comes from a stranger's page, so nothing in it is trusted: only known tags, attributes and plain styles get through */
const TAGS = /^(a|abbr|address|article|aside|b|blockquote|br|button|caption|code|dd|del|details|div|dl|dt|em|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|i|img|input|ins|kbd|label|legend|li|main|mark|nav|ol|optgroup|option|p|pre|progress|q|s|section|select|small|span|strong|sub|summary|sup|svg|table|tbody|td|textarea|tfoot|th|thead|time|tr|u|ul)$/;
const EXTRA = /^(type|placeholder|value|checked|open|colspan|rowspan|aria-label)$/, DRAWN = /^(?:<\/?(?:g|path|circle|rect|line|polyline|polygon|ellipse|defs|linearGradient|radialGradient|stop|clipPath|mask)(?: (?!on|href|style)[a-zA-Z][\w-]*="[^"<>]*")*(?: ?\/)?>)*$/;
const okStyle = s => Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([k, v]) => /^-?[a-z][a-z-]*$/.test(k) && (typeof v === 'string' || typeof v === 'number') && String(v).length < 1500 && !/[<>{};\\]|url\(|expression|@import/i.test(k === 'content' ? '' : v)));
const okContent = v => /^"(?:[^"\\<>\n]|\\[^<>\n])*"$/.test(v) ? v : '""';
export function safe(n) {
  const o = { i: Number(n.i) || 0, t: TAGS.test(n.t) ? n.t : 'div', s: okStyle(n.s) };
  if (n.k) o.k = n.k.map(k => typeof k === 'string' ? k : k && typeof k === 'object' ? safe(k) : '').filter(k => k !== '');
  if (n.x) o.x = Object.fromEntries(Object.entries(n.x).filter(([k]) => EXTRA.test(k)).map(([k, v]) => [k, String(v)]));
  for (const k of ['b', 'f']) if (Array.isArray(n[k])) o[k] = [okContent(n[k][0]), okStyle(n[k][1])];
  if (n.h) { o.h = {}; for (const [by, css] of Object.entries(n.h)) if (/^\d+$/.test(by)) o.h[by] = okStyle(css); if (typeof n.tr === 'string' && /^[\w\s.,()-]+$/.test(n.tr)) o.tr = n.tr; }
  if (n.m) o.m = okStyle(n.m);
  if (typeof n.an === 'string' && /^[\w\s.,()-]+$/.test(n.an)) o.an = n.an;
  if (o.t === 'svg') { const v = n.v || {}; o.v = { box: /^[\d\s.,e+-]+$/i.test(v.box) ? v.box : '0 0 24 24', in: typeof v.in === 'string' && DRAWN.test(v.in) ? v.in : '<circle cx="12" cy="12" r="7" fill="currentColor" />', ...(v.logo ? { logo: 1 } : {}) }; }
  return o;
}
export const safePart = c => ({ ...c, name: String(c.name).replace(/[<>"]/g, '').slice(0, 40), title: String(c.title).replace(/[<>]/g, '').slice(0, 80), from: String(c.from).replace(/[^\w.\s,-]/g, '').slice(0, 80), back: /^#[0-9a-f]{6}$|^[a-z-]+-gradient\([^<>{};"]*\)$/i.test(c.back) ? c.back : '#ffffff', root: safe(c.root), keys: Object.fromEntries(Object.entries(c.keys || {}).filter(([k, v]) => /^[\w-]+$/.test(k) && !/[<>@\\]|url\(/i.test(v))), links: (c.links || []).filter(u => /^https:\/\/fonts\.googleapis\.com\/css[^\s"'<>]*$/.test(u)) });

/* ---------- Small screens ---------- */
/* Only the wide layout was seen, so the narrow one is worked out: columns stack, rows wrap, big things shrink */
function small(n, root) {
  const s = n.s, m = {}, g = s['grid-template-columns'] || '', px = v => /px$/.test(v || '') ? parseFloat(v) : 0, sides = (s.padding || '').split(' ');
  if (/grid/.test(s.display || '') && g && g !== 'none') { const t = g.match(/repeat\((\d+)/), n = t ? +t[1] : g.replace(/\([^)]*\)/g, '').trim().split(/\s+/).length, thin = g.split(/\s+/).some(x => px(x) && px(x) < 130); if (n > 1 && !thin) m['grid-template-columns'] = n > 6 ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)'; }
  if (s['grid-column'] && !/^(auto|1)/.test(s['grid-column'])) m['grid-column'] = 'auto';
  if (/flex/.test(s.display || '') && !/column/.test(s['flex-direction'] || '') && !s['flex-wrap'] && kidsOf(n).length > 1 && (root || kidsOf(n).some(k => /^(a|button|form|input)$/.test(k.t) || (k.t !== 'svg' && kidsOf(k).length)))) m['flex-wrap'] = 'wrap';
  if (px(s['font-size']) > 44) { m['font-size'] = Math.round(Math.min(44, 24 + px(s['font-size']) * .25)) + 'px'; m['line-height'] = '1.12'; }
  if (px(s.width) > 300) m.width = '100%'; if (px(s['min-width']) > 300) m['min-width'] = '0'; if (px(s.height) > 160 && n.t !== 'img' && n.t !== 'svg' && s.position !== 'absolute') m.height = 'auto'; if (px(s['flex-basis']) > 300) m['flex-basis'] = '100%';
  if (/^\d/.test(sides[0]) && [sides[1] ?? sides[0], sides[3] ?? sides[1] ?? sides[0]].some(x => px(x) > 28)) { const [t, r = t, b = t, l = r] = sides; m.padding = `${px(t) > 64 ? '48px' : t} ${px(r) > 28 ? '20px' : r} ${px(b) > 64 ? '48px' : b} ${px(l) > 28 ? '20px' : l}`; }
  return Object.keys(m).length ? m : null;
}

/* ---------- One part, cut out of its page ---------- */
export function cut(site, p, from) {
  const g = site.grab, id = g?.P?.[p.i]; if (id === undefined) return null;
  let raw; for (const t of g.T) if ((raw = find(t, id))) break; if (!raw) return null;
  /* What it was lying on, so white words don't end up on white */
  let back = ''; const under = (n, b) => { const c = g.S[n.s]?.['background-color'], here = c && c !== 'transparent' && c.length < 8 ? c : /gradient/.test(g.S[n.s]?.['background-image'] || '') ? 'G' + g.S[n.s]['background-image'] : b; if (n.i === id) { back = b; return true; } return kidsOf(n).some(k => under(k, here)); }; g.T.some(t => under(t, g.back || '#ffffff')); if (back[0] === 'G') back = back.slice(1);
  const S = g.S, root = clone(raw), inside = new Set(); let n = 0; walk(root, x => { inside.add(x.i); n++; }); if (n > 700) return { big: true };
  const used = new Set();
  walk(root, x => {
    x.s = { ...(x === root && x.r !== undefined ? S[x.r] : {}), ...S[x.s] }; delete x.r; if (x.s.cursor === 'auto') delete x.s.cursor;
    for (const k of ['b', 'f']) if (x[k]) x[k] = [x[k][0], { ...S[x[k][1]] }];
    const h = g.H?.[x.i]; if (h) { x.h = {}; for (const [by, css] of Object.entries(h.by)) { const at = inside.has(+by) ? +by : root.i; x.h[at] = { ...x.h[at], ...css }; } x.tr = h.t || 'all 0.2s ease'; }
    const a = g.A?.[x.i]; if (a) { x.an = a; for (const k in g.K) if (a.includes(k)) used.add(k); }
  });
  /* The page placed this part; on its own it starts fresh */
  const s = root.s, solidBox = /^(Card|Column|Panel)$/.test(p.name) || !p.depth, inline = !solidBox && (/^(Button|Links|Logo|Heading|Main heading|Text|Text field)$/.test(p.name) || /^(a|button|input|span)$/.test(root.t)), W = Math.ceil(p.w) + (/^(Links|Logo|Heading|Main heading|Text)$/.test(p.name) ? 1 : 0), H = Math.round(p.h);
  for (const k of ['margin', 'top', 'right', 'bottom', 'left', 'z-index', 'float', 'clear', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-self', 'justify-self', 'order', 'grid-column', 'grid-row', 'min-width']) delete s[k];
  if (s['box-sizing']) { delete s['box-sizing']; if (/px$/.test(s.width || '')) s.width = W + 'px'; if (/px$/.test(s.height || '')) s.height = H + 'px'; }
  if (s.opacity === '0') delete s.opacity; if (/translate/.test(s.transform || '') || /matrix/.test(s.transform || '')) delete s.transform; s.position = 'relative'; if (/^(h[1-6]|p|ul|ol|figure|blockquote|dl)$/.test(root.t)) s.margin = '0';
  if (solidBox && /inline/.test(s.display || (/^(a|button|span)$/.test(root.t) ? 'inline' : ''))) s.display = /flex/.test(s.display || '') ? 'flex' : 'block';
  if (/^(Heading|Main heading|Text)$/.test(p.name) && s.display === 'inline') s.display = 'block';
  /* A button that holds only an icon has no words to give it a size */
  let said = false; walk(root, x => { if ((x.k || []).some(k => typeof k === 'string' && k.trim())) said = true; });
  if (p.name === 'Button' && !said && W < 90) { s.width = W + 'px'; s.height = H + 'px'; }
  if (!solidBox && (p.name === 'Button' || /^(a|button|span)$/.test(root.t))) { const d = s.display || (root.t === 'button' ? 'inline-block' : 'inline'); s.display = d === 'flex' ? 'inline-flex' : d === 'grid' ? 'inline-grid' : /inline-/.test(d) ? d : 'inline-block'; if (/%|calc/.test(s.width || '')) s.width = W + 'px'; if (/%/.test(s.height || '')) s.height = H + 'px'; }
  else if (root.t !== 'img' && root.t !== 'svg') {
    if (!/^\d[\d.]*px$/.test(s.width || '') || !inline) { s.width = '100%'; if (p.depth && !s['max-width']?.endsWith('px')) s['max-width'] = W + 'px'; else if (p.depth) s['max-width'] = Math.min(W, parseFloat(s['max-width'])) + 'px'; else delete s['max-width']; }
    if (/%|vh/.test(s.height || '')) delete s.height; if (/%/.test(s['min-height'] || '')) delete s['min-height'];
    /* The site's own font may be missing, and the stand-in is often a little wider */
    const f = (s['font-family'] || '').split(',')[0].replace(/["']/g, '').trim(); if (inline && f && !PLAIN.test(f) && !real(f) && !(site.fonts || []).join(' ').replace(/\+/g, ' ').includes(f)) s['max-width'] = Math.round(W * 1.1) + 'px';
    let floats = false; walk(root, x => { if (x !== root && x.s.position === 'absolute') floats = true; });
    if (!inline && !s.height && (floats || /flex|grid/.test(s.display || '') || /Card|Panel|Column/.test(p.name))) s['min-height'] = H + 'px';
  } else { s.width = W + 'px'; s['max-width'] = '100%'; if (root.t === 'svg') s.height = H + 'px'; else s['aspect-ratio'] = `${W} / ${H}`; delete s['min-height']; }
  if (!p.depth && !s['background-color'] && !s['background-image'] && back !== '#ffffff') s[back[0] === '#' ? 'background-color' : 'background-image'] = back;
  /* A big picture lying behind the words becomes a soft backdrop, so the words stay easy to read */
  const light = h => /^#/.test(h || '') && toHsl(h)[2] > .6, soft = light(s.color) ? 'linear-gradient(135deg, #2b3044, #1b1f2f)' : 'linear-gradient(135deg, #f1f3f9, #dfe4f0)';
  (function behind(x, floating) { floating ||= x !== root && (x.s.position === 'absolute' || !!x.s['grid-row']); if (x !== root && x.t === 'img' && floating && x.w > 560) { x.t = 'div'; delete x.x; delete x.s['object-fit']; delete x.s['object-position']; x.s['background-image'] = soft; } kidsOf(x).forEach(k => behind(k, floating)); })(root, false);
  if (!p.depth && !/Navbar|Sidebar/.test(p.name) && !s.overflow) s.overflow = 'hidden';
  if (W > 480) walk(root, x => { const m = small(x, x === root); if (m) x.m = m; });
  return safePart({ name: p.name, title: p.title || p.name, from, w: W, h: H, inline, full: !p.depth, back, root, keys: Object.fromEntries([...used].map(k => [k, g.K[k]])), links: site.fonts || [] });
}

/* ---------- Fonts ---------- */
/* Free fonts on Google Fonts. Many sites host these themselves, so a copied part can still show them. */
const FREE = 'Inter|Inter Tight|Roboto|Roboto Mono|Open Sans|Lato|Montserrat|Poppins|Manrope|DM Sans|DM Mono|DM Serif Display|Space Grotesk|Space Mono|Work Sans|Plus Jakarta Sans|Geist|Geist Mono|IBM Plex Sans|IBM Plex Mono|IBM Plex Serif|Outfit|Sora|Figtree|Urbanist|Lexend|Rubik|Nunito|Nunito Sans|Raleway|Oswald|Playfair Display|Merriweather|Source Sans 3|Source Code Pro|Source Serif 4|JetBrains Mono|Fira Code|Fira Sans|Archivo|Barlow|Bricolage Grotesque|Instrument Sans|Instrument Serif|Hanken Grotesk|Onest|Red Hat Display|Syne|Unbounded|Karla|Mulish|Noto Sans|Noto Sans Devanagari|Mukta|Hind|Baloo 2|Bebas Neue|Cormorant Garamond|EB Garamond|Libre Franklin|Libre Baskerville|Lora|Public Sans|Quicksand|Schibsted Grotesk|Albert Sans|Be Vietnam Pro|Epilogue|Familjen Grotesk|Fraunces|Newsreader|Spectral|Anton|Caveat|Kanit|Ubuntu|TASA Orbiter|TASA Explorer'.split('|');
const flat = s => s.toLowerCase().replace(/["'_\s-]/g, '').replace(/(fallback|variable|var|vf)$/g, ''), known = new Map(FREE.map(f => [flat(f), f])); known.set('sourcesanspro', 'Source Sans 3'); known.set('geistsans', 'Geist'); known.set('tasaorbiterdisplay', 'TASA Orbiter'); known.set('tasaorbitertext', 'TASA Orbiter');
const real = f => { let k = flat(f).replace(/fallback/, ''); if (known.has(k)) return known.get(k); k = k.replace(/(thin|extralight|light|regular|medium|semibold|bold|extrabold|black)$/, ''); if (known.has(k)) return known.get(k); const m = f.match(/^_{2}(.+?)_(?:Fallback_)?[0-9a-f]{6}$/i); return m ? known.get(flat(m[1])) : null; };
const PLAIN = /^(serif|sans-serif|monospace|system-ui|ui-[\w-]+|cursive|fantasy|-apple-system|blinkmacsystemfont|inherit|segoe ui.*|arial|helvetica.*|times.*|georgia|courier.*|menlo|consolas|verdana|tahoma|apple color emoji|noto color emoji|sf .*)$/i;
export function fontsOf(c) {
  const want = new Map(), missing = new Set(), linked = c.links.map(u => decodeURIComponent(u).toLowerCase().replace(/\+/g, ' ')).join(' ');
  walk(c.root, n => { const f = n.s['font-family'], w = parseInt(n.s['font-weight']) || 400; if (f) { const first = f.split(',')[0].replace(/["']/g, '').trim(); if (!PLAIN.test(first) && !linked.includes(`family=${first.toLowerCase()}`)) { const g = real(first); g ? want.set(g, (want.get(g) || new Set())) : missing.add(first); } } for (const s of want.values()) s.add(Math.round(w / 100) * 100 || 400); });
  const urls = [...c.links]; for (const f of want.keys()) urls.push(`https://fonts.googleapis.com/css2?family=${f.replace(/ /g, '+')}:wght@400;500;600;700&display=swap`);
  /* A font with one weight only answers to a plain request */
  return { urls: urls.map(u => /(Bebas\+Neue|Anton|DM\+Serif\+Display|Instrument\+Serif|Space\+Mono|DM\+Mono|Libre\+Baskerville|Unbounded|Lato|Newsreader)/.test(u) && !c.links.includes(u) ? u.replace(/:wght@[\d;]+/, '') : u), missing: [...missing].filter(x => !/icon|symbol/i.test(x)).slice(0, 3) };
}
const family = v => { const first = v.split(',')[0].replace(/["']/g, '').trim(), g = real(first); return g && g !== first ? v.replace(/^[^,]+/, `"${g}"`) : v; };

/* ---------- Adjusting ---------- */
const COLOUR = /#[0-9a-f]{6}(?:[0-9a-f]{2})?\b/gi;
export const toHsl = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; return [d ? (M === r ? (g - b) / d + (g < b ? 6 : 0) : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
export const fromHsl = (h, s, l) => '#' + [0, 8, 4].map(n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); }).join('');
/* The colours in a part, most used first */
export function coloursOf(c) {
  const n = new Map(), add = v => { for (const m of String(v).match(COLOUR) || []) { const h = m.slice(0, 7).toLowerCase(); n.set(h, (n.get(h) || 0) + 1); } };
  walk(c.root, x => { for (const [k, v] of Object.entries(x.s)) if (!/shadow/.test(k)) add(v); for (const k of ['b', 'f']) if (x[k]) Object.values(x[k][1]).forEach(add); for (const h of Object.values(x.h || {})) for (const [k, v] of Object.entries(h)) if (!/shadow/.test(k)) add(v); if (x.v && !x.v.logo) add(x.v.in); });
  return [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 10);
}
export const FRESH = { round: 1, space: 1, text: 1, hue: 0, font: '', map: {}, own: {}, words: {} };
const PX = /-?\d*\.?\d+px/g, times = (v, k) => v.replace(PX, m => +(parseFloat(m) * k).toFixed(2) + 'px');
export function tune(c, adj) {
  const o = clone(c), { round, space, text, hue, font, map } = adj;
  const ink = v => String(v).replace(COLOUR, m => { const h = m.slice(0, 7).toLowerCase(); let x = map[h] || h; if (hue && !map[h]) { const [a, s, l] = toHsl(h); if (s > .08) x = fromHsl((a + hue) % 360, s, l); } return x + m.slice(7); });
  const go = s => { for (const k in s) { let v = String(s[k]); if (/color|image|shadow|border|fill/.test(k) && k !== 'border-radius') v = ink(v); if (k === 'border-radius' && round !== 1) v = /%/.test(v) || parseFloat(v) > 400 ? (round < .1 ? '0' : v) : times(v, round); if (space !== 1 && /^(padding|gap|row-gap|column-gap|margin)$/.test(k)) v = times(v, space); if (text !== 1 && /^(font-size|line-height)$/.test(k)) v = times(v, text); if (font && k === 'font-family') v = font; s[k] = v; } };
  walk(o.root, x => {
    go(x.s); if (round > 1 && x.s['background-color'] && !x.s['border-radius'] && /^(a|button|input)$/.test(x.t)) x.s['border-radius'] = `${Math.round((round - 1) * 8)}px`;
    if (x.m) go(x.m); for (const k of ['b', 'f']) if (x[k]) go(x[k][1]); for (const h of Object.values(x.h || {})) go(h); if (x.v) x.v.in = ink(x.v.in);
    const own = adj.own[x.i]; if (own) { Object.assign(x.s, own); if (own['background-color']) delete x.s['background-image']; for (const h of Object.values(x.h || {})) for (const k of ['background-color', 'color', 'background']) if (own[k] || (k === 'background' && own['background-color'])) delete h[k]; }
    if (adj.words[x.i] !== undefined) { const at = (x.k || []).findIndex(k => typeof k === 'string' && k.trim()); if (at >= 0) x.k[at] = adj.words[x.i]; else if (x.x?.placeholder !== undefined) x.x.placeholder = adj.words[x.i]; }
  });
  for (const k in o.keys) o.keys[k] = ink(o.keys[k]);
  return o;
}

/* ---------- Writing it down ---------- */
const NICE = { h1: 'title', h2: 'title', h3: 'title', h4: 'title', h5: 'title', h6: 'title', p: 'text', a: 'link', img: 'picture', svg: 'icon', input: 'field', textarea: 'field', button: 'button', ul: 'list', ol: 'list', li: 'item', span: 'label', nav: 'links' };
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^(\d)/, 'x$1') || 'part';
export const pascal = s => slug(s).replace(/(^|-)(\w)/g, (_, a, b) => b.toUpperCase());
const decl = (s, pad = '  ') => Object.entries(s).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${pad}${k}: ${k === 'font-family' ? family(v) : String(v).replace('PICTURE', PHOTO)};`).join('\n');
const LINE = /^(inline|inline-block|inline-flex|inline-grid)$/, inlineTag = /^(a|abbr|b|button|cite|code|em|i|input|kbd|label|mark|q|s|select|small|span|strong|sub|sup|svg|img|time|u|del|ins)$/;
const isLine = n => typeof n === 'string' || (n.s.display ? LINE.test(n.s.display) : inlineTag.test(n.t));
const VOID = /^(img|input|br|hr)$/, camel = s => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());

/* attrs(node) gives the class part; everything else about the markup is the same for every kind of code */
function markup(root, cls, jsx, pad) {
  const text = s => jsx ? esc(s).replace(/[{}]/g, m => `{'${m}'}`) : esc(s);
  const out = (n, pad, line) => {
    if (typeof n === 'string') return text(n);
    const c = cls(n); let a = c ? ` ${jsx ? 'className' : 'class'}="${c}"` : '';
    if (n.t === 'svg') { const inner = jsx ? n.v.in.replace(/ ([a-z]+(?:-[a-z]+)+)=/g, (_, k) => ` ${camel(k)}=`) : n.v.in; return `<svg${a} viewBox="${esc(n.v.box)}" fill="none" aria-hidden="true">${inner}</svg>`; }
    if (n.t === 'img') a += ` src="${PHOTOSRC}" alt=""`; if (n.t === 'a') a += ' href="#"'; if (n.t === 'button') a += ' type="button"';
    for (const [k, v] of Object.entries(n.x || {})) a += v === '' ? ` ${jsx ? { checked: 'defaultChecked' }[k] || k : k}` : ` ${jsx ? { colspan: 'colSpan', rowspan: 'rowSpan', value: 'defaultValue' }[k] || k : k}="${esc(v)}"`;
    if (VOID.test(n.t)) return `<${n.t}${a}${jsx ? ' />' : '>'}`;
    const kids = n.k || []; if (!kids.length) return `<${n.t}${a}></${n.t}>`;
    const flow = /flex|grid/.test(n.s.display || ''), tight = line || kids.some(k => typeof k === 'string') || (!flow && kids.length > 1 && kids.some(isLine));
    return tight ? `<${n.t}${a}>${kids.map(k => out(k, pad, true)).join('')}</${n.t}>` : `<${n.t}${a}>\n${kids.map(k => `${pad}  ${out(k, pad + '  ', false)}`).join('\n')}\n${pad}</${n.t}>`;
  };
  return pad + out(root, pad, false);
}

/* Plain CSS: pieces that look the same share a class */
export function plain(c, base = slug(c.name)) {
  const name = new Map(), seen = new Map(), used = {}, rules = [], triggers = new Set(), vars = new Map(); walk(c.root, n => { for (const by in n.h || {}) triggers.add(+by); });
  walk(c.root, n => {
    const own = triggers.has(n.i) || n.h, key = own ? n.i : JSON.stringify([n.t, n.s, n.b, n.f, n.an, n.m]); if (seen.has(key)) return name.set(n.i, seen.get(key));
    if (!own && !Object.keys(n.s).length && !n.m && !n.b && !n.f && !n.an) return name.set(n.i, '');
    let x = n === c.root ? base : `${base}-${NICE[n.t] || 'box'}`; used[x] = (used[x] || 0) + 1; if (used[x] > 1) x += '-' + used[x]; seen.set(key, x); name.set(n.i, x);
    const s = { ...n.s }; if (n.tr) s.transition = n.tr; if (n.an) s.animation = n.an; const d = decl(s); if (d || n === c.root) rules.push([`.${x}`, d]);
    for (const [k, p] of [['b', '::before'], ['f', '::after']]) if (n[k]) rules.push([`.${x}${p}`, decl({ content: n[k][0], ...n[k][1] })]);
  });
  walk(c.root, n => { for (const [by, h] of Object.entries(n.h || {})) rules.push([+by === n.i ? `.${name.get(n.i)}:hover` : `.${name.get(+by)}:hover .${name.get(n.i)}`, decl(h)]); });
  const narrow = new Map(); walk(c.root, n => { if (n.m) narrow.set(`.${name.get(n.i)}`, decl(n.m, '    ')); });
  /* The main colours get names, so they can be changed in one place */
  let css = [...new Map(rules.map(r => [r.join('|'), r])).values()].map(([s, d]) => `${s} {\n${d}\n}`).join('\n\n'); const top = coloursOf(c).filter(h => (css.match(new RegExp(h + '\\b', 'gi')) || []).length > 1).slice(0, 8);
  top.forEach((h, i) => { vars.set(h, `--${base}-colour-${i + 1}`); css = css.replace(new RegExp(h + '(?![0-9a-f])', 'gi'), `var(${vars.get(h)})`); });
  if (vars.size) css = css.replace(`.${base} {\n`, `.${base} {\n${[...vars].map(([h, v]) => `  ${v}: ${h};`).join('\n')}\n`);
  css = `.${base}, .${base} *, .${base} *::before, .${base} *::after {\n  box-sizing: border-box;\n}\n\n${css}`;
  const moves = Object.entries(c.keys || {}).map(([k, v]) => `@keyframes ${k} {\n  ${v}\n}`); if (moves.length) css += `\n\n${moves.join('\n\n')}`;
  if (narrow.size) css += `\n\n@media (max-width: 640px) {\n${[...narrow].map(([s, d]) => `  ${s} {\n${d}\n  }`).join('\n')}\n}`;
  if (/transition|animation/.test(css)) css += `\n\n@media (prefers-reduced-motion: reduce) {\n  .${base}, .${base} * { animation: none; transition: none; }\n}`;
  return { css, cls: n => name.get(n.i) };
}

/* Tailwind: known names where they exist, [exact values] everywhere else */
const STEP = v => { const m = v.match(/^(-?[\d.]+)px$/); if (v === '0') return '0'; if (!m) return null; const n = +m[1] / 4; return Number.isInteger(n) && Math.abs(n) <= 96 ? String(n) : null; }, box = v => `[${v.replace(/_/g, '\\_').replace(/\s+/g, '_')}]`;
const WORD = { display: { flex: 'flex', grid: 'grid', block: 'block', 'inline-block': 'inline-block', 'inline-flex': 'inline-flex', inline: 'inline', 'inline-grid': 'inline-grid' }, position: { relative: 'relative', absolute: 'absolute' }, 'flex-direction': { column: 'flex-col', 'row-reverse': 'flex-row-reverse', 'column-reverse': 'flex-col-reverse' }, 'flex-wrap': { wrap: 'flex-wrap' }, 'justify-content': { center: 'justify-center', 'space-between': 'justify-between', 'flex-end': 'justify-end', 'flex-start': 'justify-start' }, 'align-items': { center: 'items-center', 'flex-start': 'items-start', 'flex-end': 'items-end', baseline: 'items-baseline', stretch: 'items-stretch' }, 'text-align': { center: 'text-center', right: 'text-right', left: 'text-left' }, 'font-weight': { 300: 'font-light', 400: 'font-normal', 500: 'font-medium', 600: 'font-semibold', 700: 'font-bold', 800: 'font-extrabold', 900: 'font-black' }, 'text-decoration-line': { none: 'no-underline', underline: 'underline' }, 'text-transform': { uppercase: 'uppercase', capitalize: 'capitalize', none: 'normal-case' }, overflow: { hidden: 'overflow-hidden', auto: 'overflow-auto' }, 'object-fit': { cover: 'object-cover', contain: 'object-contain' }, 'white-space': { nowrap: 'whitespace-nowrap' }, cursor: { pointer: 'cursor-pointer' }, 'list-style-type': { none: 'list-none' }, 'flex-shrink': { 0: 'shrink-0' }, 'flex-grow': { 1: 'grow' }, width: { '100%': 'w-full' }, height: { '100%': 'h-full' }, 'max-width': { '100%': 'max-w-full' } };
const SHORT = { width: 'w', height: 'h', 'min-height': 'min-h', 'min-width': 'min-w', 'max-width': 'max-w', 'max-height': 'max-h', gap: 'gap', 'row-gap': 'gap-y', 'column-gap': 'gap-x', top: 'top', right: 'right', bottom: 'bottom', left: 'left', 'border-radius': 'rounded', 'letter-spacing': 'tracking', 'line-height': 'leading' };
function tw(s, pre = '') {
  const out = [], put = x => out.push(pre + x);
  for (let [k, v] of Object.entries(s)) {
    if (v === '' || v == null) continue; v = String(v).replace('PICTURE', PHOTO); if (k === 'font-family') v = family(v);
    if (WORD[k]?.[v]) { put(WORD[k][v]); continue; }
    if (k === 'padding' || k === 'margin') { const c = k[0], a = v.split(' '); if (a.every(x => x === 'auto' || /px$|^0$/.test(x))) { const [t, r = t, b = t, l = r] = a, one = (d, x) => { const neg = x.startsWith('-') && STEP(x) ? '-' : '', y = neg ? x.slice(1) : x; put(`${neg}${c}${d}-${y === 'auto' ? 'auto' : STEP(y) ?? box(y)}`); }; if (t === b && l === r) t === r ? one('', t) : (one('y', t), one('x', r)); else { one('t', t); one('r', r); one('b', b); one('l', l); } continue; } }
    if (k === 'font-size' && /px$/.test(v)) { put(`text-${box(v)}`); continue; } if (k === 'color' && v[0] === '#') { put(`text-${box(v)}`); continue; } if (k === 'background-color' && (v[0] === '#' || v === 'transparent')) { put(v[0] === '#' ? `bg-${box(v)}` : 'bg-transparent'); continue; }
    if (k === 'border-radius' && (parseFloat(v) > 400 || v === '50%')) { put('rounded-full'); continue; } if (SHORT[k] && !/\s/.test(v) && /^(-?[\d.]+(px|%)|0)$/.test(v)) { const neg = v.startsWith('-') && STEP(v); put(k === 'border-radius' || k === 'letter-spacing' ? `${SHORT[k]}-${v === '0' ? (k[0] === 'b' ? 'none' : 'normal') : box(v)}` : neg ? `-${SHORT[k]}-${STEP(v.slice(1))}` : `${SHORT[k]}-${STEP(v) ?? box(v)}`); continue; }
    if (k === 'opacity' && /^0?\.\d{1,2}$|^[01]$/.test(v)) { put(`opacity-${Math.round(v * 100)}`); continue; }
    const m = k === 'grid-template-columns' && v.match(/^repeat\((\d+), minmax\(0(?:px)?, 1fr\)\)$/); if (m && m[1] <= 12) { put(`grid-cols-${m[1]}`); continue; }
    put(`[${k}:${v.replace(/_/g, '\\_').replace(/\s+/g, '_').replace(/"/g, "'")}]`);
  }
  return out;
}
export function tailwind(c, base = slug(c.name)) {
  const names = new Map(), group = new Map(); let g = 0;
  walk(c.root, n => { for (const by in n.h || {}) if (+by !== n.i && !group.has(+by)) group.set(+by, group.size ? `group/g${++g}` : 'group'); });
  walk(c.root, n => {
    const a = group.has(n.i) ? [group.get(n.i)] : [], s = { ...n.s }; if (s['box-sizing'] === 'content-box') { delete s['box-sizing']; a.push('box-content'); } if (n.tr) s.transition = n.tr; if (n.an) s.animation = n.an; a.push(...tw(s));
    for (const [k, p] of [['b', 'before:'], ['f', 'after:']]) if (n[k]) a.push(...tw({ content: n[k][0].replace(/"/g, "'"), ...n[k][1] }, p));
    if (n.m) a.push(...tw(n.m, 'max-[640px]:'));
    for (const [by, h] of Object.entries(n.h || {})) a.push(...tw(h, +by === n.i ? 'hover:' : `group-hover${group.get(+by).slice(5)}:`)); if (n.an || n.tr) a.push('motion-reduce:[animation:none]', 'motion-reduce:[transition:none]'); names.set(n.i, esc([...new Set(a)].join(' ')));
  });
  const keys = Object.entries(c.keys || {}).map(([k, v]) => `@keyframes ${k} {\n  ${v}\n}`).join('\n\n');
  return { cls: n => names.get(n.i), keys };
}

const note = c => `${c.title} · inspired by ${c.from}. Made with Unstack. Swap in your own words, pictures and brand before you publish.`.replace(/--|\*\//g, ' ');
export const links = c => fontsOf(c).urls.map(u => `<link rel="stylesheet" href="${esc(u)}">`).join('\n');
/* Everything the copy buttons offer */
export function write(c, kind) {
  const N = pascal(c.name), L = links(c);
  if (kind === 'Tailwind') { const t = tailwind(c); return `<!-- ${esc(note(c))} -->\n${L ? L + '\n' : ''}${t.keys ? `<style>\n${t.keys}\n</style>\n` : ''}${markup(c.root, t.cls, false, '')}`; }
  const p = plain(c); if (kind === 'CSS') return `/* ${note(c)} */\n\n${p.css}`;
  if (kind === 'React') return `/* ${note(c)} */\n${fontsOf(c).urls.length ? `/* Fonts, for your page's <head>:\n${L} */\n` : ''}const css = \`\n${p.css.replace(/[`\\]|\$\{/g, m => '\\' + m)}\n\`;\n\nexport default function ${N}() {\n  return (\n    <>\n      <style>{css}</style>\n${markup(c.root, p.cls, true, '      ')}\n    </>\n  );\n}`;
  return `<!-- ${esc(note(c))} -->\n${L ? L + '\n' : ''}<style>\n${p.css}\n</style>\n\n${markup(c.root, p.cls, false, '')}`;
}
/* On the stage a part answers to its own box, not to the window */
const boxed = css => css.replaceAll('@media (max-width: 640px)', '@container (max-width: 640px)');
/* Just the pieces, for drawing it on the page */
export function live(c, base, page) { const p = plain(c, base); return { css: page ? p.css : boxed(p.css), html: markup(c.root, p.cls, false, ''), fonts: fontsOf(c).urls, cls: p.cls }; }
/* Same markup, with the number of every piece on it, so a click can be traced back */
export function marked(c) { const p = plain(c); return { css: boxed(p.css), html: markup(c.root, n => `${p.cls(n) || 'x'} n-${n.i}`, false, ''), fonts: fontsOf(c).urls }; }

/* A whole page made of parts */
export function page(blocks, look, title = 'My mashup') {
  const seen = {}, css = [], html = [], fonts = new Set();
  for (const b of blocks) { let n = slug(b.part.name); seen[n] = (seen[n] || 0) + 1; if (seen[n] > 1) n += '-' + seen[n]; let v = live(b.part, n, true); for (const k of Object.keys(b.part.keys || {})) { const re = new RegExp(`(?<![\\w-])${k.replace(/[^\w-]/g, '')}(?![\\w-])`, 'g'); if (seen['@' + k]) v.css = v.css.replace(re, `${k}-${n}`); seen['@' + k] = 1; } css.push(`/* ${b.part.title} · inspired by ${b.part.from} */`.replace(/\*\/(?=.)/g, ' '), v.css); v.fonts.forEach(f => fonts.add(f)); html.push(`  <div class="slot ${b.size}">\n    ${v.html.replace(/\n/g, '\n    ')}\n  </div>`); }
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(title)}</title>\n${[...fonts].map(u => `<link rel="stylesheet" href="${esc(u)}">`).join('\n')}\n<style>\nbody { margin: 0; background: ${look.back}; }\n.page { box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: ${look.gap}px; max-width: 1200px; margin: 0 auto; padding: ${look.gap}px 0; }\n.slot { box-sizing: border-box; display: flex; justify-content: center; max-width: 100%; }\n.full { flex: 1 1 100%; }\n.half { flex: 0 1 calc(50% - ${look.gap}px); min-width: min(100%, 320px); }\n.third { flex: 0 1 calc(33.33% - ${look.gap}px); min-width: min(100%, 280px); }\n@media (max-width: 640px) { .half, .third { flex: 1 1 100%; } }\n.small { flex: 0 0 auto; }\n\n${css.join('\n\n')}\n</style>\n</head>\n<body>\n<!-- Made with Unstack from parts of several sites. Swap in your own words, pictures and brand before you publish. -->\n<main class="page">\n${html.join('\n')}\n</main>\n</body>\n</html>`;
}

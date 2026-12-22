/* Runs inside the visited page and copies its parts as a small tree: tags, words and the styles that matter.
   The page (public/component.js) turns that tree into HTML, React or Tailwind, so there is one source for all of them.
   Photos, logos and long texts are left out on purpose: they belong to the site. */

/* First pass, before the photos: structure and looks */
export function grab() {
  const t0 = performance.now(), late = () => performance.now() - t0 > 14000, W = document.documentElement.clientWidth, MOST = 5000;
  const INH = ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-indent', 'text-shadow', 'white-space', 'word-break', 'overflow-wrap', 'list-style-type', 'cursor', 'direction', 'font-feature-settings', 'font-variant-numeric', 'border-collapse', '-webkit-text-fill-color'];
  /* "map" asks for the value as it was meant (auto, 50%), not as it came out in pixels */
  const MAP = ['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'flex-basis', 'grid-template-columns', 'grid-template-rows'];
  const OWN = ['display', 'position', 'z-index', 'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'justify-content', 'align-items', 'align-content', 'align-self', 'justify-items', 'justify-self', 'order', 'grid-auto-flow', 'grid-auto-columns', 'grid-auto-rows', 'grid-column', 'grid-row', 'row-gap', 'column-gap', 'float', 'clear', 'vertical-align', 'border-radius', 'box-shadow', 'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-clip', 'overflow-x', 'overflow-y', 'opacity', 'transform', 'transform-origin', 'translate', 'rotate', 'scale', 'filter', 'backdrop-filter', 'clip-path', 'mask-image', 'mix-blend-mode', 'text-decoration-line', 'text-decoration-color', 'text-underline-offset', 'text-overflow', '-webkit-line-clamp', '-webkit-box-orient', 'object-fit', 'object-position', 'aspect-ratio', 'box-sizing', 'isolation', 'column-count', 'text-wrap'];
  const SIDES = ['top', 'right', 'bottom', 'left'];

  /* Every colour, however it was written, becomes a hex code */
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), hexes = new Map(), two = n => Math.round(n).toString(16).padStart(2, '0');
  const hex = c => { if (!hexes.has(c)) { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data, m = c.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/), a = m ? +(m[4] ?? 1) : d[3] / 255, v = m ? [+m[1], +m[2], +m[3]] : d; hexes.set(c, a < .004 ? 'transparent' : '#' + two(v[0]) + two(v[1]) + two(v[2]) + (a > .996 ? '' : two(a * 255))); } return hexes.get(c); };
  const tidy = v => v.replace(/(?:rgba?|oklch|oklab|lab|lch|color|hsla?|hwb)\((?:[^()]|\([^()]*\))*\)/g, hex).replace(/-?\d+\.\d{3,}/g, n => +(+n).toFixed(2)).replace(/\b0px\b(?=[^(]*$)/g, '0');
  const four = a => a[1] === a[3] ? a[0] === a[2] ? a[0] === a[1] ? a[0] : `${a[0]} ${a[1]}` : `${a[0]} ${a[1]} ${a[2]}` : a.join(' ');

  const styles = (e, pseudo) => {
    const c = (e.ownerDocument.defaultView).getComputedStyle(e, pseudo), m = !pseudo && e.computedStyleMap?.(), o = {}, get = p => c.getPropertyValue(p), meant = p => { try { return m ? String(m.get(p) ?? get(p)) : get(p); } catch { return get(p); } };
    for (const p of INH) o[p] = tidy(get(p)); for (const p of OWN) o[p] = tidy(get(p)); for (const p of MAP) o[p] = tidy(meant(p));
    if (!/^\d/.test(o['grid-template-columns']) && o['grid-template-columns'] === 'none') delete o['grid-template-columns'];
    o.margin = tidy(four(SIDES.map(s => meant('margin-' + s)))); o.padding = tidy(four(SIDES.map(s => get('padding-' + s))));
    const b = SIDES.map(s => /^0px/.test(get(`border-${s}-width`)) || get(`border-${s}-style`) === 'none' ? '0' : tidy(`${get(`border-${s}-width`)} ${get(`border-${s}-style`)} ${get(`border-${s}-color`)}`));
    if (new Set(b).size === 1) o.border = b[0]; else SIDES.forEach((s, i) => { o['border-' + s] = b[i]; });
    if (o.position !== 'static') SIDES.forEach(s => { o[s] = tidy(meant(s)); });
    if (o['-webkit-text-fill-color'] === o.color) delete o['-webkit-text-fill-color'];
    if (o['text-decoration-line'] === 'none') delete o['text-decoration-color'];
    if (o.transform === 'none' && o.rotate === 'none' && o.scale === 'none') delete o['transform-origin'];
    if (!/box/.test(o.display)) { delete o['-webkit-box-orient']; delete o['-webkit-line-clamp']; } else if (o['-webkit-line-clamp'] !== 'none') o.display = '-webkit-box';
    if (o['row-gap'] === o['column-gap']) { if (o['row-gap'] !== 'normal') o.gap = o['row-gap']; delete o['row-gap']; delete o['column-gap']; }
    if (o['overflow-x'] === o['overflow-y']) { o.overflow = o['overflow-x']; delete o['overflow-x']; delete o['overflow-y']; }
    return o;
  };
  /* Browser defaults, read from an empty frame so the page's own CSS can't leak in */
  const frame = document.createElement('iframe'); frame.style.cssText = 'position:fixed;width:900px;height:10px;left:-999px;visibility:hidden'; document.documentElement.append(frame);
  const fd = frame.contentDocument, bases = {}, base = t => bases[t] ??= (() => { const e = t === 'svg' ? fd.createElementNS('http://www.w3.org/2000/svg', t) : fd.createElement(t); if (t === 'a') e.href = '#'; fd.body.append(e); const o = styles(e); e.remove(); return o; })();

  const S = [], seenS = new Map(), keep = o => { const k = JSON.stringify(o); if (!seenS.has(k)) { seenS.set(k, S.length); S.push(o); } return seenS.get(k); };
  const inherited = v => Object.fromEntries(INH.filter(p => v[p] !== undefined && (p === 'color' || /^font-(family|size|weight)$|^line-height$/.test(p) || v[p] !== base('div')[p])).map(p => [p, v[p]]));
  const flexy = d => /flex|grid/.test(d);
  /* Only what the browser wouldn't do by itself */
  const differ = (v, tag, up) => {
    const b = base(tag), d = base('div'), o = {}, form = /^(button|input|select|textarea)$/.test(tag);
    for (const p of INH) if (v[p] !== undefined && (b[p] !== d[p] || (form && /^(color|font|line|letter)/.test(p)) ? true : v[p] !== up[p])) o[p] = v[p];
    for (const p in v) { if (INH.includes(p) || v[p] === undefined || v[p] === '') continue; if (v[p] !== (d[p] ?? (SIDES.includes(p) ? 'auto' : /^border-(top|right|bottom|left)$/.test(p) ? d.border : undefined)) || (b[p] !== d[p] && p !== 'display')) o[p] = v[p]; }
    if (!/^(img|svg)$/.test(tag) && (v.display === b.display || (v.display === 'block' && flexy(up.display) && b.display === 'inline'))) delete o.display; else o.display = v.display;
    if (v['box-sizing'] === 'content-box' && /[1-9]/.test(v.padding + (v.border || '1')) && MAP.slice(0, 6).some(p => !/^(auto|none|0|fit-content|max-content|min-content)$/.test(v[p]))) o['box-sizing'] = 'content-box'; else delete o['box-sizing'];
    if (o['min-width'] === 'auto') delete o['min-width']; if (o['min-height'] === 'auto') delete o['min-height'];
    if (o.position === 'sticky' || o.position === 'relative') { if (o.position === 'sticky') { for (const s of SIDES) delete o[s]; } o.position = 'relative'; } else if (o.position === 'fixed') o.position = 'absolute';
    if (o['background-image'] === 'none') delete o['background-image'];
    if (!o['background-image']) for (const p of ['background-size', 'background-position', 'background-repeat', 'background-clip']) if (p !== 'background-clip' || !o['background-color']) delete o[p];
    if (o['text-wrap'] === 'wrap') delete o['text-wrap'];
    return o;
  };

  /* ---- Words and pictures ---- */
  const LINE = 'Your own words go here, about as long as the original, so the layout holds. ', filler = n => LINE.repeat(Math.ceil(n / LINE.length)).slice(0, n).replace(/\s+\S*$/, '') + '.';
  const words = (n, e) => { let t = n.data; if (!/pre/.test(getComputedStyle(e).whiteSpace)) t = t.replace(/\s+/g, ' '); if (!t.trim()) return t ? ' ' : ''; if (/^[\ue000-\uf8ff\s]+$/.test(t)) return ''; const block = e.closest('p,li,blockquote,dd,article') || e, long = (block.innerText || '').length; return t.length > 90 || (long > 170 && t.length > 25) ? filler(Math.min(t.length, 420)) : t; };
  const SVG = /^(svg|g|path|circle|rect|line|polyline|polygon|ellipse|defs|linearGradient|radialGradient|stop|clipPath|mask)$/, ATTR = /^(viewBox|d|cx|cy|r|rx|ry|x|y|x1|x2|y1|y2|width|height|points|transform|offset|id|gradientUnits|gradientTransform|clipPathUnits|fill-rule|clip-rule|stroke-linecap|stroke-linejoin|stroke-dasharray|stroke-miterlimit|preserveAspectRatio)$/;
  const quote = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function icon(svg) {
    let size = 0; const own = getComputedStyle(svg).color, put = (e, top) => {
      if (e.localName === 'use') { const id = (e.getAttribute('href') || e.getAttribute('xlink:href') || '').match(/^#(.+)/), t = id && document.getElementById(id[1]); return t ? (t.localName === 'symbol' ? (e.__box = t.getAttribute('viewBox'), svg.__box = e.__box, [...t.children].map(k => put(k)).join('')) : put(t)) : ''; }
      if (!SVG.test(e.localName) || size > 6000) return ''; const s = getComputedStyle(e); if (s.display === 'none') return '';
      let a = ''; for (const { name, value } of e.attributes) if (ATTR.test(name) && !(top && /^(width|height|x|y|id)$/.test(name))) a += ` ${name}="${quote(value.replace(/\s+/g, ' ').trim())}"`;
      const ink = (p, none) => { const v = s.getPropertyValue(p), u = e.getAttribute(p) || ''; if (/^url\(/.test(v)) { const id = v.match(/#([\w-]+)/)?.[1]; return id && svg.querySelector('#' + CSS.escape(id)) ? ` ${p}="url(#${id})"` : ''; } if (v === 'none') return none ? '' : ` ${p}="none"`; return ` ${p}="${v === own ? 'currentColor' : hex(v)}"`; };
      if (/^(path|circle|rect|line|polyline|polygon|ellipse)$/.test(e.localName)) { a += ink('fill') + ink('stroke', true); if (s.stroke !== 'none') a += ` stroke-width="${parseFloat(s.strokeWidth)}"`; if (+s.opacity < 1) a += ` opacity="${+s.opacity}"`; if (+s.fillOpacity < 1) a += ` fill-opacity="${+s.fillOpacity}"`; if (/#/.test(s.clipPath)) { const id = s.clipPath.match(/#([\w-]+)/)?.[1]; if (id && svg.querySelector('#' + CSS.escape(id))) a += ` clip-path="url(#${id})"`; } }
      if (e.localName === 'stop') a += ` stop-color="${hex(s.stopColor)}"`;
      const inner = [...e.children].map(k => put(k)).join(''), out = top ? inner : `<${e.localName}${a}${inner ? `>${inner}</${e.localName}>` : ' />'}`; size += a.length + 8; return out;
    };
    const inner = put(svg, true), r = svg.getBoundingClientRect(), box = svg.getAttribute('viewBox') || svg.__box || `0 0 ${+svg.getAttribute('width') || Math.round(r.width)} ${+svg.getAttribute('height') || Math.round(r.height)}`;
    return inner && size < 6000 && !/[^\d\s.,e+-]/i.test(box) ? { box: box.trim(), in: inner } : null;
  }

  /* ---- The tree ---- */
  const nodes = window.__tdNodes = new Map(), P = {}; let count = 0;
  const skip = /^(script|style|noscript|template|link|meta|iframe|object|embed|source|track|map|area|dialog|slot)$/, OK = /^(a|abbr|address|article|aside|b|blockquote|br|button|caption|code|dd|del|details|div|dl|dt|em|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|i|input|ins|kbd|label|legend|li|main|mark|nav|ol|optgroup|option|p|pre|progress|q|s|section|select|small|span|strong|sub|summary|sup|table|tbody|td|textarea|tfoot|th|thead|time|tr|u|ul)$/;
  const branded = e => { for (let p = e, i = 0; p && i < 4; p = p.parentElement, i++) if (/logo|brand/i.test(`${p.id} ${p.className?.baseVal ?? p.className} ${p.getAttribute('alt') || ''} ${p.getAttribute('aria-label') || ''}`) || /^Logo$/.test(p.dataset?.tdName || '')) return true; return false; };
  function build(e, up, budget) {
    let tag = e.localName; if (skip.test(tag) || e === frame || e.id === 'td-hide') return [];
    const c = getComputedStyle(e); if (c.display === 'none' || (c.visibility === 'hidden' && !e.querySelector('*'))) return [];
    const inside = (host, vals) => { const out = []; for (const n of host.childNodes) { if (n.nodeType === 3) { const t = words(n, host); if (t && !(t === ' ' && (flexy(vals.display) || !out.length || out.at(-1) === ' '))) out.push(t); } else if (n.nodeType === 1) out.push(...build(n, vals, budget)); } while (out.at(-1) === ' ') out.pop(); return out; };
    if (c.display === 'contents') return inside(e, { ...up });
    const r = e.getBoundingClientRect(); if (r.width > 2 && (r.left > W + 60 || r.right < -60)) return [];
    if (count >= MOST || budget.n-- <= 0 || late()) return [];
    const media = /^(img|picture|video|canvas)$/.test(tag), svg = tag === 'svg', logo = (media || svg) && branded(e); if (svg || media) { if (r.width < 2 || r.height < 2) return []; }
    const pic = svg && !logo && r.width <= 72 && r.height <= 72 ? icon(e) : null, shown = media || svg ? (tag === 'picture' && e.querySelector('img')) || e : e; if (media || svg) tag = pic || logo ? 'svg' : 'img'; else if (!OK.test(tag)) tag = 'div';
    const v = styles(shown), o = differ(v, tag, up), node = { i: count++, t: tag, ...(svg || media ? { w: Math.round(r.width) } : {}) };
    /* A <picture> often holds the place while the image inside holds the looks */
    if (shown !== e) { const w = differ(styles(e), 'div', up); for (const p of ['position', 'top', 'right', 'bottom', 'left', 'z-index', 'grid-column', 'grid-row', 'margin', 'align-self', 'justify-self', 'order', 'flex-grow', 'flex-shrink', 'flex-basis']) if (w[p] !== undefined && o[p] === undefined) o[p] = w[p]; }
    if (svg || media) {
      const w = v.width, h = v.height, wide = /%/.test(w) || (r.width > up.__w * .97 && r.width > 100); o.width = wide ? '100%' : `${Math.round(r.width)}px`;
      if (r.width > 60) o['max-width'] = '100%'; if (/%/.test(h) && /\d(px|%)$/.test(up.height) || o.position === 'absolute') o.height = /%/.test(h) ? h : `${Math.round(r.height)}px`; else if (r.width > 60 && tag === 'img') { delete o.height; o['aspect-ratio'] = `${Math.round(r.width)} / ${Math.round(r.height)}`; } else o.height = `${Math.round(r.height)}px`;
      if (o['flex-shrink'] === undefined && flexy(up.display) && r.width <= 60) o['flex-shrink'] = '0'; if (tag === 'img') o['object-fit'] = 'cover'; for (const p of ['min-width', 'min-height', 'max-height', 'background-image', 'mask-image', 'filter', 'clip-path']) delete o[p]; if (tag === 'img') delete o['background-color'];
      if (pic) node.v = pic; else if (logo) node.v = { box: '0 0 24 24', in: '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="6" />', logo: 1 };
    } else {
      /* A height in % only works when the box around it has a fixed height, which may have come from stretching */
      if (/%/.test(v.height) && !/^\d[\d.]*px$/.test(up.height || '')) { delete o.height; if (r.height > 0 && o.position !== 'absolute') o['min-height'] = `${Math.round(r.height)}px`; else if (o.position === 'absolute') o.height = v.height; }
      const url = /url\(/.test(v['background-image']); if (url) { if (r.width > 60 && r.height > 40) { o['background-image'] = 'PICTURE'; o['background-size'] ??= 'cover'; } else for (const p of Object.keys(o)) if (/^background-(image|size|position|repeat)/.test(p)) delete o[p]; }
      if (/url\(/.test(v['mask-image'])) { delete o['mask-image']; if (r.width < 73) o['border-radius'] = '50%'; } if (/url\(/.test(o.filter || '')) delete o.filter; if (/url\(/.test(o['clip-path'] || '')) delete o['clip-path'];
    }
    node.s = keep(o); nodes.set(e, node); if (shown !== e) nodes.set(shown, node);
    const td = e.dataset?.tdI; if (td !== undefined) P[td] = node.i; node.r = td !== undefined ? keep(inherited(v)) : undefined;
    if (!media && !svg) for (const [k, ps] of [['b', '::before'], ['f', '::after']]) {
      const q = getComputedStyle(e, ps), said = q.content; if (said === 'none' || said === 'normal' || /url\(|[\ue000-\uf8ff]|counter|attr/.test(said) || q.display === 'none') continue; const z = styles(e, ps), d = differ(z, 'span', v); if (/url\(/.test(JSON.stringify(d))) continue;
      for (const p of ['width', 'height']) if (z.display === 'inline' && z.position === 'static') delete d[p]; for (const p of ['min-width', 'min-height']) if (d[p] === '0') delete d[p];
      if (z.position === 'absolute' || z.position === 'fixed') { if (z.left !== 'auto' && z.right !== 'auto' && d.width) delete d.width; if (z.top !== 'auto' && z.bottom !== 'auto' && d.height) delete d.height; } if (z.display !== 'inline') d.display = z.display;
      node[k] = [said, keep(d)];
    }
    const x = {}; if (tag === 'input') { x.type = /^(text|email|password|search|tel|url|number|checkbox|radio|submit|button|range|date)$/.test(e.type) ? e.type : 'text'; if (e.placeholder) x.placeholder = e.placeholder.slice(0, 60); if (/submit|button/.test(e.type)) x.value = (e.value || 'Send').slice(0, 40); if (e.checked) x.checked = ''; }
    if (tag === 'textarea' && e.placeholder) x.placeholder = e.placeholder.slice(0, 60); if (tag === 'details' && e.open) x.open = ''; if (/^t[dh]$/.test(tag)) for (const k of ['colspan', 'rowspan']) if (e.getAttribute(k)) x[k] = String(parseInt(e.getAttribute(k)) || 1);
    if (/^(a|button)$/.test(tag) && !(e.innerText || '').trim()) x['aria-label'] = (e.getAttribute('aria-label') || 'Your label').slice(0, 50); if (Object.keys(x).length) node.x = x;
    if (!svg && !media && !/^(input|br|hr|textarea)$/.test(tag)) { const kids = inside(e, { ...v, __w: e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight) }); if (kids.length) node.k = tag === 'select' ? kids.slice(0, 5) : kids; }
    return [node];
  }
  const T = [], marks = [...document.querySelectorAll('[data-td-i]')].sort((a, b) => a.dataset.tdI - b.dataset.tdI);
  /* Whole sections first; anything left out of a very large one is then copied on its own */
  for (const pass of [0, 1]) for (const e of marks) { if (P[e.dataset.tdI] !== undefined || (!pass && e.dataset.td !== '0')) continue; const p = e.parentElement, up = p ? { ...styles(p), __w: p.clientWidth } : base('div'); const [n] = build(e, up, { n: pass ? 300 : 700 }); if (n) T.push(n); }
  frame.remove();
  const back = [document.body, document.documentElement].map(e => hex(getComputedStyle(e).backgroundColor)).find(c => c !== 'transparent') || '#ffffff';
  return { S, T, P, back: back.slice(0, 7) };
}

/* Second pass, after the photos: what changes under the pointer, and what keeps moving.
   motionOf has already collected the rules in __tdHovers and __tdFrames. */
export function grabMotion() {
  const nodes = window.__tdNodes, H = {}, A = {}, K = {}, t0 = performance.now(); if (!nodes) return null;
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), two = n => Math.round(n).toString(16).padStart(2, '0');
  const hex = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return d[3] < 2 ? 'transparent' : '#' + two(d[0]) + two(d[1]) + two(d[2]) + (d[3] > 253 ? '' : two(d[3])); };
  const tidy = v => v.replace(/(?:rgba?|oklch|oklab|lab|lch|color|color-mix|hsla?|hwb)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, m => /var\(/.test(m) ? m : hex(m)).replace(/#[0-9a-f]{3,4}\b/gi, m => m.length < 6 ? '#' + [...m.slice(1)].map(x => x + x).join('') : m).replace(/\s+/g, ' ').trim();
  const fill = (v, e, own = {}) => { const s = getComputedStyle(e); for (let i = 0; i < 8 && /var\(/.test(v); i++) v = v.replace(/var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\((?:[^()]|\([^()]*\))*\))*))?\)/g, (_, n, d) => own[n] ?? (s.getPropertyValue(n).trim() || (d ?? '').trim())); return tidy(v); };
  for (const [sel, props, vars] of window.__tdHovers || []) {
    if (performance.now() - t0 > 6000) break; if (/::?(before|after|placeholder|marker)/.test(sel)) continue;
    const at = sel.search(/(?<!\\):hover/), rest = sel.slice(at + 6), cut = rest.search(/[\s>+~]/), tail = cut < 0 ? '' : rest.slice(cut).trim().replace(/(?<!\\):(hover|focus-visible|focus-within|focus|active)(?![\w-])/g, ''); let head = (sel.slice(0, at) + (cut < 0 ? rest : rest.slice(0, cut))).replace(/(?<!\\):(hover|focus-visible|focus-within|focus|active)(?![\w-])/g, '').trim(); if (!head || /[\s>+~]$/.test(head)) head += '*';
    let hit; try { hit = document.querySelectorAll(head); } catch { continue; } if (hit.length > 500) continue;
    for (const e of hit) {
      const from = nodes.get(e); if (!from) continue; let who = [e]; if (tail) { try { who = [...e.querySelectorAll(':scope ' + tail)].slice(0, 12); } catch { continue; } }
      for (const w of who) { const n = nodes.get(w); if (!n) continue; const o = {}, s = getComputedStyle(w); for (const [k, v] of Object.entries(props)) { const x = fill(v, w, vars); if (x && !/var\(|url\(/.test(x) && x !== tidy(s.getPropertyValue(k))) o[k] = x; } if (Object.keys(o).length) { const h = (H[n.i] ??= { t: s.transition, by: {} }); Object.assign(h.by[from.i] ??= {}, o); } }
    }
  }
  for (const h of Object.values(H)) if (/^(all|none)?\s*0s/.test(h.t) || !h.t) h.t = '';
  for (const [e, n] of nodes) {
    if (performance.now() - t0 > 9000) break; const s = getComputedStyle(e); if (!s.animationName || s.animationName === 'none' || (s.animationTimeline && s.animationTimeline !== 'auto') || s.animationPlayState === 'paused') continue;
    const names = s.animationName.split(', '); if (!names.every(x => window.__tdFrames?.has(x))) continue;
    for (const x of names) K[x] ??= [...window.__tdFrames.get(x).cssRules].map(f => `${f.keyText} { ${[...f.style].map(p => `${p}: ${fill(f.style.getPropertyValue(p), e)};`).join(' ')} }`).join('\n  '); A[n.i] = s.animation;
  }
  for (const k in K) if (K[k].length > 2500 || /url\(/.test(K[k])) { delete K[k]; for (const i in A) if (A[i].includes(k)) delete A[i]; }
  return { H, A, K };
}

/* Runs inside the visited page after the photos are taken, so nothing here can spoil them.
   Reads what the browser already has: what the site is built with, how things move, and its overall style. */

/* Notes every animation a script starts, from the moment the page opens */
export function watch() {
  const was = Element.prototype.animate; if (!was) return;
  Element.prototype.animate = function (frames, opts) { try { const l = this.__tdMoves ??= []; if (l.length < 4) l.push([JSON.parse(JSON.stringify(frames)), typeof opts === 'number' ? { duration: opts, t: performance.now() } : { t: performance.now(), duration: +opts?.duration || 0, easing: String(opts?.easing || ''), iterations: String(opts?.iterations ?? 1) }]); } catch { } return was.call(this, frames, opts); };
}

/* Only names what leaves a clear mark on the page, and says what that mark was */
export function builtWith(headers) {
  const out = [], has = q => { try { return document.querySelector(q); } catch { return null; } }, add = (name, kind, why, version) => { if (!out.some(o => o.name === name)) out.push({ name, kind, why, version: version && /^[\w.\-+]{1,20}$/.test(version) ? version : '' }); };
  const urls = [...document.querySelectorAll('script[src],link[href],img[src]')].map(e => e.src || e.href || '').concat(performance.getEntriesByType('resource').map(r => r.name)), url = rx => urls.some(u => rx.test(u));
  const css = window.__tdCss || '', all = [...document.querySelectorAll('body, body *')].slice(0, 2500), prop = rx => all.some(e => Object.keys(e).some(k => rx.test(k))), gen = [...document.querySelectorAll('meta[name=generator i]')].map(m => m.content).join(' | '), w = window;
  /* Frameworks */
  if (w.__NEXT_DATA__ || w.__next_f || has('#__next') || url(/\/_next\/static\//)) add('Next.js', 'Framework', 'Its files come from /_next/', w.next?.version);
  if (w.__NUXT__ || has('#__nuxt') || url(/\/_nuxt\//)) add('Nuxt', 'Framework', 'Its files come from /_nuxt/');
  if (w.__remixContext || w.__reactRouterContext) add(w.__remixContext ? 'Remix' : 'React Router', 'Framework', 'It leaves its page data in the window');
  if (has('#___gatsby')) add('Gatsby', 'Framework', 'The page sits inside #___gatsby');
  if (has('astro-island') || /astro/i.test(gen) || url(/\/_astro\//)) add('Astro', 'Framework', /astro/i.test(gen) ? 'The page says so itself' : 'Its files come from /_astro/', gen.match(/astro v?([\d.]+)/i)?.[1]);
  if (has('[ng-version]')) add('Angular', 'Framework', 'The page carries an ng-version mark', has('[ng-version]').getAttribute('ng-version'));
  if (Object.keys(w).some(k => k.startsWith('__sveltekit')) || url(/\/_app\/immutable\//)) add('SvelteKit', 'Framework', 'Its files come from /_app/immutable/');
  if (has('[class*="svelte-"]')) add('Svelte', 'Framework', 'Classes end in svelte- codes');
  if (prop(/^__react(Fiber|Container|Props)\$|^_reactRootContainer$/)) add('React', 'Framework', 'React keeps its notes on the elements', w.React?.version);
  if (prop(/^__vue(_app__|__|ParentComponent)$|^_vnode$/) || w.__VUE__) add('Vue', 'Framework', 'Vue keeps its notes on the elements', w.Vue?.version || document.querySelector('#app')?.__vue_app__?.version);
  if (has('[x-data]')) add('Alpine.js', 'Framework', 'Elements carry x-data', w.Alpine?.version);
  if (has('[hx-get],[hx-post]')) add('htmx', 'Framework', 'Elements carry hx- marks', w.htmx?.version);
  if (w.jQuery?.fn?.jquery) add('jQuery', 'Library', 'It is loaded in the window', w.jQuery.fn.jquery);
  /* Site builders */
  if (/framer/i.test(gen) || url(/framerusercontent\.com/)) add('Framer', 'Site builder', /framer/i.test(gen) ? 'The page says so itself' : 'Its files come from framerusercontent.com');
  if (has('html[data-wf-site]') || /webflow/i.test(gen)) add('Webflow', 'Site builder', 'The page carries a Webflow site mark');
  if (url(/\/wp-(content|includes)\//) || /wordpress/i.test(gen)) add('WordPress', 'Site builder', 'Its files come from /wp-content/', gen.match(/wordpress ([\d.]+)/i)?.[1]);
  if (has('.elementor')) add('Elementor', 'Site builder', 'Elementor blocks are on the page');
  if (w.Shopify || url(/cdn\.shopify\.com/)) add('Shopify', 'Shop', 'Its files come from Shopify');
  if (url(/static\.parastorage\.com|wixstatic\.com/)) add('Wix', 'Site builder', 'Its files come from Wix');
  if (has('html[data-static-context]') || url(/static1\.squarespace\.com/)) add('Squarespace', 'Site builder', 'Its files come from Squarespace');
  if (/drupal/i.test(gen) || w.Drupal) add('Drupal', 'Site builder', 'It is loaded in the window');
  /* Styling */
  if (/--tw-[a-z]/.test(css)) add('Tailwind CSS', 'Styling', 'Its styles use --tw- names');
  if (/--bs-[a-z]/.test(css)) add('Bootstrap', 'Styling', 'Its styles use --bs- names', w.bootstrap?.Tooltip?.VERSION);
  if (has('[class*="Mui"]')) add('Material UI', 'Styling', 'Classes start with Mui');
  if (has('style[data-styled],style[data-styled-version]')) add('styled-components', 'Styling', 'It adds its own style tag', has('style[data-styled-version]')?.getAttribute('data-styled-version'));
  if (has('style[data-emotion]')) add('Emotion', 'Styling', 'It adds its own style tag');
  if (has('[data-radix-collection-item],[id^="radix-"],[data-radix-popper-content-wrapper]')) add('Radix UI', 'Styling', 'Elements carry radix marks');
  /* Movement */
  if (w.gsap || w.gsapVersions || w.TweenMax || prop(/^_gsap$/)) add('GSAP', 'Movement', w.gsap ? 'It is loaded in the window' : 'GSAP keeps its notes on the elements', w.gsap?.version || w.gsapVersions?.[0]);
  if (w.ScrollTrigger || has('.pin-spacer,.gsap-marker-start')) add('ScrollTrigger', 'Movement', 'GSAP’s scroll tool is at work');
  if (has('html.lenis,.lenis') || w.Lenis || w.lenis) add('Lenis', 'Movement', 'Smooth scrolling is switched on');
  if (has('[data-scroll-container]') || w.LocomotiveScroll) add('Locomotive Scroll', 'Movement', 'Elements carry data-scroll marks');
  if (has('[data-projection-id]') || w.MotionIsMounted) add('Motion', 'Movement', 'Framer Motion marks are on the elements');
  if (has('[data-aos]')) add('AOS', 'Movement', 'Elements carry data-aos marks');
  if (has('lottie-player,dotlottie-player,dotlottie-wc') || w.lottie || w.bodymovin) add('Lottie', 'Movement', 'Lottie animations are on the page', w.lottie?.version);
  if (has('.swiper-initialized,.swiper-container-initialized')) add('Swiper', 'Movement', 'A Swiper slider is running');
  if (has('.slick-initialized')) add('Slick', 'Movement', 'A Slick slider is running');
  if (window.__td3d || w.__THREE__) add('Three.js', '3D', 'It draws graphics on the page', 'r' + (w.__THREE__ || ''));
  if (has('spline-viewer') || url(/prod\.spline\.design/)) add('Spline', '3D', 'Its scene comes from Spline');
  /* Where it lives */
  const h = headers || {}, via = `${h.server || ''} ${h['x-powered-by'] || ''}`;
  if (h['x-vercel-id'] || /vercel/i.test(via)) add('Vercel', 'Hosting', 'Its reply is signed by Vercel');
  if (h['x-nf-request-id'] || /netlify/i.test(via)) add('Netlify', 'Hosting', 'Its reply is signed by Netlify');
  if (/github\.com/i.test(h.server || '')) add('GitHub Pages', 'Hosting', 'Its reply is signed by GitHub');
  if (h['x-amz-cf-id'] || /cloudfront/i.test(h.via || '')) add('Amazon CloudFront', 'Hosting', 'Its reply is signed by CloudFront');
  if (h['cf-ray'] || /cloudflare/i.test(via)) add('Cloudflare', 'Hosting', 'Its reply is signed by Cloudflare');
  if (/php/i.test(h['x-powered-by'] || '')) add('PHP', 'Server', 'The server says so', (h['x-powered-by'].match(/PHP\/([\d.]+)/i) || [])[1]);
  if (url(/fonts\.(googleapis|gstatic)\.com/)) add('Google Fonts', 'Fonts', 'Its fonts come from Google');
  if (url(/use\.typekit\.net/)) add('Adobe Fonts', 'Fonts', 'Its fonts come from Adobe');
  return out;
}

/* How each part moves. sheets: text of stylesheets the page isn't allowed to read itself */
export function motionOf(sheets) {
  const frames = new Map(), hovers = [], t0 = performance.now(), late = () => performance.now() - t0 > 6000, KEEP = /^(opacity|transform|translate|scale|rotate|filter|background-color|background|color|border-color|box-shadow|letter-spacing|text-decoration-line|text-decoration|clip-path|width|height|background-position|background-size|stroke-dashoffset|top|left|right|bottom)$/;
  const lists = []; let css = '';
  for (const s of document.styleSheets) { let r = null; try { r = s.cssRules; } catch { } if (r) lists.push(r); else { const text = sheets[s.href]; if (text) try { const n = new CSSStyleSheet(); n.replaceSync(text); lists.push(n.cssRules); } catch { } } }
  for (const s of document.adoptedStyleSheets || []) try { lists.push(s.cssRules); } catch { }
  const split = s => { const out = []; let d = 0, a = ''; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\') { a += c + (s[++i] || ''); continue; } if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (c === ',' && !d) { out.push(a.trim()); a = ''; } else a += c; } out.push(a.trim()); return out; };
  const take = (sel, style) => { const p = {}, vars = {}; for (const k of style) if (k.startsWith('--')) vars[k] = style.getPropertyValue(k).trim(); for (const k of style) if (KEEP.test(k)) { const v = style.getPropertyValue(k); if (v) p[k] = v; } if (Object.keys(p).length) for (const one of split(sel)) { const m = one.match(/(?<!\\):hover/); if (m && hovers.length < 6000) hovers.push([one, p, vars]); } };
  const walk = (rules, up) => {
    for (const r of rules) {
      if (css.length < 4e5) css += r.cssText.slice(0, 600);
      const kind = r.constructor.name;
      if (kind === 'CSSKeyframesRule') { frames.set(r.name, r); continue; }
      if (r.media) { if (/prefers-reduced-motion:\s*reduce/.test(r.media.mediaText) || !matchMedia(r.media.mediaText).matches) { if (!/hover/.test(r.media.mediaText)) continue; } }
      let sel = up; if (r.selectorText) { sel = up ? split(r.selectorText).map(x => /(?<!\\)&/.test(x) ? x.replace(/(?<!\\)&/g, up.includes(',') ? `:is(${up})` : up) : `${up} ${x}`).join(', ') : r.selectorText; if (/(?<!\\):hover/.test(sel)) take(sel, r.style); }
      else if (kind === 'CSSNestedDeclarations' && up && /(?<!\\):hover/.test(up)) take(up, r.style);
      if (r.cssRules?.length) walk(r.cssRules, sel);
    }
  };
  for (const l of lists) try { walk(l, ''); } catch { }
  window.__tdCss = css; window.__tdHovers = hovers; window.__tdFrames = frames;

  const fill = (v, el) => { const s = getComputedStyle(el); for (let i = 0; i < 6 && /var\(/.test(v); i++) v = v.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_, n, d) => s.getPropertyValue(n).trim() || (d ?? '').trim()); return v.replace(/\s+/g, ' ').trim(); };
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), hex = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#010203'; cx.fillStyle = c; if (cx.fillStyle === '#010203') return ''; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return d[3] < 20 ? '' : '#' + [d[0], d[1], d[2]].map(x => x.toString(16).padStart(2, '0')).join(''); };
  /* One transform, however it was written */
  const tf = p => [p.translate && p.translate !== 'none' ? `translate(${p.translate.split(' ').slice(0, 2).join(',')})` : '', p.rotate && p.rotate !== 'none' ? `rotate(${p.rotate})` : '', p.scale && p.scale !== 'none' ? `scale(${p.scale.split(' ').slice(0, 2).join(',')})` : '', p.transform && p.transform !== 'none' ? p.transform : ''].filter(Boolean).join(' ');
  const read = t => { if (!t) return { x: 0, y: 0, s: 1, r: 0 }; const n = (rx, d = 0) => { const m = t.match(rx); return m ? parseFloat(m[1]) || 0 : d; }; const xy = t.match(/translate(?:3d)?\(\s*([-\d.]+)[a-z%]*\s*(?:,\s*([-\d.]+))?/); return { x: (xy ? +xy[1] : 0) + n(/translateX\(\s*([-\d.]+)/), y: (xy ? +(xy[2] || 0) : 0) + n(/translateY\(\s*([-\d.]+)/), s: n(/scale(?:3d|X|Y)?\(\s*([-\d.]+)/, 1), r: n(/rotate(?:Z|X|Y|3d)?\(\s*([-\d.]+)/) }; };
  const secs = s => { const v = parseFloat(s) || 0; return /ms/.test(s) ? v / 1000 : v; }, say = s => (+s.toFixed(2)) + ' s';
  const words = (list, loop) => {
    const a = list[0] || {}, b = list.at(-1) || {}, has = k => list.some(f => k in f), out = [], T = list.map(f => read(f.transform)), o = list.some(f => f.opacity !== undefined) ? list.map(f => +(f.opacity ?? 1)) : [], A = T[0], B = T.at(-1), span = k => Math.max(...T.map(t => t[k])) - Math.min(...T.map(t => t[k]));
    if (o.length) { if (loop && o.length > 1) out.push('fades in and out'); else if ((o[0] ?? 1) < (o.at(-1) ?? 1) || (o.length === 1 && a.opacity !== undefined && +a.opacity < 1)) out.push('fades in'); else if (o.at(-1) < o[0] || o.length === 1) out.push('fades out'); }
    if (span('r') >= 300) out.push('spins'); else if (span('r') > 1) out.push(loop ? 'rocks from side to side' : 'turns');
    if (span('y') > 1) out.push(loop && Math.abs(A.y - B.y) < 1 ? 'bobs up and down' : A.y > B.y ? 'slides up' : 'slides down');
    if (span('x') > 1) out.push(loop ? 'slides across' : A.x > B.x ? 'slides left' : 'slides right');
    if (span('s') > .005) out.push(loop ? 'pulses' : A.s < B.s ? 'grows' : 'shrinks');
    if (has('clip-path')) out.push('is uncovered'); if (has('filter')) out.push('changes focus or colour'); if (has('stroke-dashoffset')) out.push('draws a line'); if (has('background-size')) out.push('draws a highlight'); else if (has('background-position')) out.push('moves its background'); if (has('width') || has('height')) out.push('changes size');
    if (!out.length && (has('background-color') || has('color') || has('background'))) out.push('changes colour'); if (!out.length) out.push('moves'); return out.join(', ');
  };
  const clean = (p, el) => { const o = {}; for (const [k, v] of Object.entries(p)) o[k] = fill(String(v), el); const t = tf(o); for (const k of ['translate', 'rotate', 'scale']) delete o[k]; if (t) o.transform = t; else if (o.transform === 'none' || 'transform' in o) o.transform = 'none'; return o; };
  const cap = s => s[0].toUpperCase() + s.slice(1);

  const parts = [...document.querySelectorAll('[data-td-i]')], at = new Map(parts.map(e => [e, +e.dataset.tdI])), res = {};
  const give = (i, m) => { const l = res[i] ??= []; if (l.length < 6 && !l.some(x => x.text === m.text && x.on === m.on)) l.push(m); };
  const near = e => { for (let p = e; p; p = p.parentElement) if (at.has(p)) return p; return null; };
  window.__tdTell = { words, cap, say, near, at, clean };
  /* Animations in the stylesheet, and ones started by scripts */
  for (const e of [...document.querySelectorAll('body *')].slice(0, 6000)) {
    if (late()) break; const home = near(e); if (!home) continue;
    const s = getComputedStyle(e);
    if (s.animationName && s.animationName !== 'none') s.animationName.split(', ').forEach((name, k) => {
      const r = frames.get(name); if (!r) return; const pick = q => { const l = s[q].split(/, (?![^(]*\))/); return l[k % l.length]; };
      const list = []; for (const f of r.cssRules) for (const key of f.keyText.split(',')) { const p = {}; for (const q of f.style) if (KEEP.test(q)) p[q] = f.style.getPropertyValue(q); list.push({ offset: key.trim() === 'from' ? 0 : key.trim() === 'to' ? 1 : parseFloat(key) / 100, ...clean(p, e) }); }
      list.sort((a, b) => a.offset - b.offset); if (!list.length || !list.some(f => Object.keys(f).length > 1)) return; const d = secs(pick('animationDuration')); if (!d) return;
      const loop = pick('animationIterationCount') === 'infinite', plain = [...(list[0].offset > 0 ? [{}] : []), ...list.map(({ offset, ...p }) => p), ...(list.at(-1).offset < 1 ? [{}] : [])]; // a missing start or end means "as it normally is"
      give(at.get(home), { on: 'load', text: `${cap(words(plain, loop))}, ${say(d)}${loop ? ', again and again' : ''}`, inside: e !== home, ms: Math.round(d * 1000), ease: pick('animationTimingFunction'), loop, back: /alternate/.test(pick('animationDirection')), frames: list.slice(0, 12), css: `${r.cssText.slice(0, 1500)}\n\n.NAME {\n  animation: ${name} ${d}s ${pick('animationTimingFunction')}${loop ? ' infinite' : ''}${/alternate/.test(pick('animationDirection')) ? ' alternate' : ''};\n}` });
    });
    for (const [f, o] of e.__tdMoves || []) {
      const norm = Array.isArray(f) ? f : f && Object.keys(f).length ? Array.from({ length: Math.max(...Object.values(f).map(v => Array.isArray(v) ? v.length : 1)) }, (_, i) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), Array.isArray(v) ? v[Math.min(i, v.length - 1)] : v]))) : [];
      const list = norm.map(p => clean(Object.fromEntries(Object.entries(p).map(([k, v]) => [k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), v]).filter(([k, v]) => KEEP.test(k) && v != null)), e)).filter(p => Object.keys(p).length); if (!list.length || !(o.duration > 30)) continue; const loop = /inf/i.test(o.iterations);
      give(at.get(home), { on: 'script', text: `${cap(words(list, loop))}, ${say(o.duration / 1000)}${loop ? ', again and again' : ''}`, inside: e !== home, ms: Math.round(o.duration), ease: o.easing || 'ease', loop, frames: list.slice(0, 12).map((p, i, a) => ({ offset: a.length > 1 ? i / (a.length - 1) : 1, ...p })), css: '' });
    }
  }
  /* What changes under the pointer */
  for (const [sel, props] of hovers) {
    if (late()) break; const at0 = sel.search(/(?<!\\):hover/), rest = sel.slice(at0 + 6), cut = rest.search(/[\s>+~]/), tail = cut < 0 ? '' : rest.slice(cut).trim(); let base = (sel.slice(0, at0) + (cut < 0 ? rest : rest.slice(0, cut))).replace(/(?<!\\):(hover|focus-visible|focus-within|focus|active)(?![\w-])/g, '').replace(/(?<!\\)::?(before|after)$/, '').trim(); if (!base || /[\s>+~]$/.test(base)) base += '*'; if (/::(before|after)/.test(sel)) continue;
    let hit; try { hit = document.querySelectorAll(base); } catch { continue; } if (hit.length > 400) continue;
    for (const e of hit) {
      const home = near(e); if (!home) continue; const box = home.getBoundingClientRect(), own = e.getBoundingClientRect(), whole = e === home || own.width * own.height > box.width * box.height * .7; if (!whole && !e.matches('a,button')) continue;
      let who = e; if (tail) { try { who = e.querySelector(':scope ' + tail.replace(/(?<!\\):hover/g, '')); } catch { who = null; } if (!who) continue; }
      const s = getComputedStyle(who), p = clean(props, who), T = read(p.transform), N = read(tf({ transform: '', translate: s.translate, scale: s.scale, rotate: s.rotate })), out = [];
      if (p.transform && p.transform !== 'none') { const g = Math.round((T.s - 1) * 100); if (g) out.push(g > 0 ? `grows ${g}%` : `shrinks ${-g}%`); if (Math.abs(T.y) > .4) out.push(T.y < 0 ? 'lifts up' : 'drops down'); if (Math.abs(T.x) > .4) out.push(T.x < 0 ? 'moves left' : 'moves right'); if (Math.abs(T.r) > .4) out.push('turns'); }
      const bg = p['background-color'] || (/gradient|url/.test(p.background || '') ? '' : p.background), b = bg && hex(bg), c = p.color && hex(p.color); if (b && b !== hex(s.backgroundColor)) out.push(`background turns ${b}`); if (c && c !== hex(s.color)) out.push(`text turns ${c}`);
      if (p.opacity !== undefined && +p.opacity !== +s.opacity) out.push(+p.opacity > +s.opacity ? 'fades in' : 'fades a little'); if (p['box-shadow'] && p['box-shadow'] !== 'none' && p['box-shadow'] !== s.boxShadow) out.push('gets a shadow'); if (/underline/.test(p['text-decoration-line'] || p['text-decoration'] || '') && !/underline/.test(s.textDecorationLine)) out.push('gets an underline'); if (p['border-color']) out.push('border changes colour');
      if (!out.length) continue; const d = Math.max(...s.transitionDuration.split(',').map(secs)), show = Object.fromEntries(Object.entries(p).filter(([k]) => /^(transform|opacity|filter|box-shadow)$/.test(k)));
      give(at.get(home), { on: 'hover', text: `${cap(out.slice(0, 3).join(', '))}${d ? `, ${say(d)}` : ''}`, inside: who !== home && !whole, ms: Math.round((d || .2) * 1000), ease: (s.transitionTimingFunction.split(/, (?![^(]*\))/)[0]) || 'ease', frames: Object.keys(show).length ? [{ offset: 1, ...show }] : [], css: `.NAME {\n  transition: ${d || .2}s ${s.transitionTimingFunction.split(/, (?![^(]*\))/)[0]};\n}\n.NAME:hover {\n${Object.entries(p).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}` });
    }
  }
  return res;
}

/* The site's look in one place: its colours, type, corners and shadows */
export function styleOf(maxH) {
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), memo = new Map();
  const hex = c => { if (memo.has(c)) return memo.get(c); cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data, v = d[3] < 200 ? '' : '#' + [d[0], d[1], d[2]].map(x => x.toString(16).padStart(2, '0')).join(''); memo.set(c, v); return v; };
  const colours = new Map(), type = new Map(), round = new Map(), shade = new Map(), gaps = new Map(), up = (m, k, n) => m.set(k, (m.get(k) || 0) + n);
  const hue = (h, role, n) => { if (!h) return; const o = colours.get(h) || { text: 0, back: 0 }; o[role] += n; colours.set(h, o); };
  for (const e of [...document.querySelectorAll('body, body *')].slice(0, 5000)) {
    if (e.closest('svg') || /^(script|style|noscript)$/.test(e.localName)) continue; const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 3 || r.height < 3 || r.top + scrollY > maxH || s.display === 'none' || +s.opacity < .05) continue; const area = Math.sqrt(r.width * Math.min(r.height, 1200));
    hue(hex(s.backgroundColor), 'back', area); const said = [...e.childNodes].filter(n => n.nodeType === 3).reduce((n, t) => n + t.data.trim().length, 0);
    if (said) { hue(hex(s.color), 'text', Math.min(said, 200) * 3); const f = s.fontFamily.split(',')[0].replace(/["']/g, '').trim(), k = `${f}|${Math.round(parseFloat(s.fontSize))}|${s.fontWeight}`; const o = type.get(k) || { n: 0, tag: e.localName, line: s.lineHeight, space: s.letterSpacing }; o.n += Math.min(said, 200); type.set(k, o); }
    const c = parseFloat(s.borderTopLeftRadius); if (c && r.width > 20) up(round, s.borderTopLeftRadius.includes('%') || c >= Math.min(r.width, r.height) / 2 ? 'Fully round' : Math.round(c) + 'px', 1); if (s.boxShadow !== 'none' && !/^rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(, rgba\(0, 0, 0, 0\) 0px 0px 0px 0px)*$/.test(s.boxShadow)) up(shade, s.boxShadow.replace(/rgba\(0, 0, 0, 0\) 0px 0px 0px 0px,? ?/g, '').replace(/, $/, ''), 1);
    for (const g of [s.gap, s.paddingTop, s.paddingLeft]) { const v = parseFloat(g); if (v >= 4 && v <= 160) up(gaps, Math.round(v), 1); }
  }
  /* Colours that look the same count as one */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), sorted = [...colours].map(([h, o]) => ({ h, n: o.text + o.back, use: o.text > o.back ? 'text' : 'background' })).sort((a, b) => b.n - a.n), kept = [];
  for (const c of sorted) { if (kept.length >= 12) break; const a = rgb(c.h); if (!kept.some(k => rgb(k.h).reduce((n, v, i) => n + Math.abs(v - a[i]), 0) < 22)) kept.push(c); }
  const fonts = new Map(); for (const [k, o] of type) { const [f, size, weight] = k.split('|'), g = fonts.get(f) || { name: f, n: 0, sizes: [] }; g.n += o.n; g.sizes.push({ size: +size, weight, tag: o.tag, n: o.n }); fonts.set(f, g); }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
  return { colours: kept.map(({ h, use }) => ({ h, use })), fonts: [...fonts.values()].sort((a, b) => b.n - a.n).slice(0, 4).map(f => ({ name: f.name, sizes: f.sizes.sort((a, b) => b.n - a.n).slice(0, 8).sort((a, b) => b.size - a.size).map(({ size, weight, tag }) => ({ size, weight, tag })) })), corners: top(round, 5), shadows: top(shade, 3).filter(x => x.length < 300), spacing: top(gaps, 8).sort((a, b) => a - b) };
}

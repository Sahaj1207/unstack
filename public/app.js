/* The stage: turns a captured site (site.json plus one photo per layer) into slabs you can pull apart. */
import { cut, write } from '/component.js';
import { addPart, example, loadFonts, openLab, openMash, tray } from '/lab.js';
const $ = s => document.querySelector(s), stage = $('#stage'), scene = $('#scene'), side = $('#side'), tip = $('#tip'), pull = $('#pull'), boom = $('#boom'), note = $('#note');
let DARK = .8; { const m = matchMedia('(prefers-color-scheme:dark)'), f = () => { DARK = m.matches ? .8 : .42; }; f(); m.addEventListener('change', f); }
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let parts = [], site = null, siteId = '', sites = [], veil, mode = null;

/* ---------- Building the slabs ---------- */
const div=(c,p,css='')=>{const d=document.createElement('div');d.className=c;d.style.cssText=css;p.append(d);return d};
/* On the hosted version nothing is stored for good: a captured site is sent back and lives in this tab */
const mine = new Map();
const early = new Map(); // example files fetched ahead of time
const urlOf = (id, name) => (mine.get(id) || early.get(id))?.[name] || `/data/${id}/${name}`;
/* Sites already opened stay in memory, so going back to one is instant. Only the last few, to be kind to phones. */
const loaded = new Map();
function ready(id) {
  let r = loaded.get(id);
  if (r) loaded.delete(id); // put back below as the newest
  else {
    r = (async () => {
      const data = await (await fetch(urlOf(id, 'site.json'))).json(), v = mine.has(id) || early.has(id) ? '' : '?' + data.made;
      const clips = await Promise.all((data.clips || []).map(async c => ({ ...c, sheet: await photo(urlOf(id, c.file) + v).catch(() => null) })));
      return { data, clips, layers: await Promise.all(['0', '1', '2', data.over && 'over', data.under && 'under'].map(n => n && layer(id, n, v, data))) };
    })();
    r.catch(() => loaded.delete(id));
  }
  loaded.set(id, r); if (loaded.size > 5) loaded.delete(loaded.keys().next().value); return r;
}
/* Once the first page is on screen, quietly get the other examples and the 3D viewer */
async function getAhead() {
  if (navigator.connection?.saveData) return;
  for (const [id] of EXAMPLES) {
    if (loaded.has(id)) continue;
    await ready(id).catch(() => { });
    if (id === 'probe') { const files = {}; await Promise.all(['scene.json', 'scene.bin'].map(async n => { files[n] = URL.createObjectURL(await (await fetch(`/data/probe/${n}`)).blob()); })); early.set(id, files); }
  }
  await import('/model.js');
}
/* A layer is one picture (older captures) or a stack of tiles */
const layer = async (id, name, v, d) => d.tiles ? { h: d.tile, imgs: await Promise.all(Array.from({ length: d.tiles }, (_, i) => photo(urlOf(id, `${name}-${i}.jpg`) + v))) } : { h: Infinity, imgs: [await photo(urlOf(id, `${name}.jpg`) + v)] };
function paint(c, l, p, s) {
  const g = c.getContext('2d');
  l.imgs.forEach((img, i) => { const top = i ? i * l.h : 0, a = Math.max(p.y, top), b = Math.min(p.y + p.h, top + l.h); if (b > a) g.drawImage(img, p.x * s, (a - top) * s, p.w * s, (b - a) * s, 0, Math.round((a - p.y) * s), c.width, Math.ceil((b - a) * s)); });
}
const photo = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
function edgeColour(c) { try { const d = c.getContext('2d').getImageData(c.width >> 1, c.height - 2, 1, 1).data; return `rgb(${[0, 1, 2].map(k => Math.round(d[k] * .78)).join(',')})`; } catch { return '#888'; } }
let turn = 0; // clicking quickly from site to site: only the last one asked for is shown
/* The room takes the site's own colour, the way a photographer picks backdrop paper to suit the product.
   Finds the strongest hue on the page; a black-and-white site leaves the room neutral. */
function roomColour(l, W, H) {
  const c = document.createElement('canvas'); c.width = 40; c.height = Math.max(8, Math.min(200, Math.round(40 * H / W)));
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  l.imgs.forEach((img, i) => { const k = 40 / img.naturalWidth; g.drawImage(img, 0, i ? i * l.h * 40 / W : 0, 40, img.naturalHeight * k); });
  let d; try { d = g.getImageData(0, 0, c.width, c.height).data; } catch { return; }
  const bins = Array.from({ length: 24 }, () => [0, 0, 0]), lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; let all = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = lin(d[i]), q = lin(d[i + 1]), b = lin(d[i + 2]), L = Math.cbrt(.4122 * r + .5363 * q + .0515 * b), M = Math.cbrt(.2119 * r + .6807 * q + .1074 * b), S = Math.cbrt(.0883 * r + .2817 * q + .63 * b);
    const A = 1.978 * L - 2.4286 * M + .4506 * S, B = .0259 * L + .7828 * M - .8087 * S, C = Math.hypot(A, B); if (C < .035) continue;
    const n = Math.floor(((Math.atan2(B, A) / Math.PI * 180 + 360) % 360) / 15), row = Math.floor(i / 160) * W / 40, w = Math.min(C, .1) * (row < 900 ? 3 : 1); /* the top of a site sets its mood */ bins[n][0] += w; bins[n][1] += A * w; bins[n][2] += B * w; all += w;
  }
  const best = bins.reduce((a, b) => b[0] > a[0] ? b : a), root = document.documentElement.style;
  if (all) root.setProperty('--hue', Math.round((Math.atan2(best[2], best[1]) / Math.PI * 180 + 360) % 360));
  root.setProperty('--tint', Math.min(1, (all / (d.length / 4) * 22) ** .6).toFixed(2));
}
/* Soft shadows are drawn once, small, and stretched. Blurring them live would slow every frame down. */
function softShadow(cls, w, h, radius, blur, ink) {
  const pad = blur * 1.6, k = 1 / Math.max(4, blur / 4), c = document.createElement('canvas'); c.width = Math.ceil((w + pad * 2) * k); c.height = Math.ceil((h + pad * 2) * k); c.className = cls;
  c.style.cssText = `left:${-pad}px;top:${-pad}px;width:${w + pad * 2}px;height:${h + pad * 2}px`;
  const g = c.getContext('2d'), far = c.width + 50; g.shadowColor = ink; g.shadowBlur = blur * k * 2; g.shadowOffsetX = far; g.fillStyle = '#000'; g.beginPath();
  const x = pad * k - far, y = pad * k, r = Math.min(radius, w / 2, h / 2) * k; g.roundRect ? g.roundRect(x, y, w * k, h * k, r) : g.rect(x, y, w * k, h * k); g.fill(); scene.append(c); return c;
}
async function open(id, burst = true) {
  const my = ++turn;
  const { data, clips, layers: [l0, l1, l2, over, under] } = await ready(id);
  if (my !== turn) return false;
  scene.replaceChildren(); roomColour(l2, data.width, data.height); site = data; siteId = id; sel = hot = null;
  if (!sites.some(s => s.id === id)) sites.push({ id, title: new URL(data.url).hostname.replace(/^www\./, ''), parts: data.parts.length });
  parts = data.parts.map((d, i) => ({ ...d, y0: d.y, i, kids: [], x0: d.x, cx: d.x + d.w / 2 - data.width / 2, cy: d.y + d.h / 2 - data.height / 2 }));
  for (const p of parts) { p.parent = p.parent < 0 ? null : parts[p.parent]; p.parent?.kids.push(p); }
  let drops = 0;
  parts.forEach((p, i) => {
    if (!p.depth) { p.shadow = softShadow('shadow', p.w, p.h, 0, 34, '#000'); p.tag = div('tag', scene); p.tag.textContent = p.title || p.name; if (p.title) p.tag.classList.add('long'); }
    const n = p.node = div('part', scene, `width:${p.w}px;height:${p.h}px`), src = p.over ? over : p.under ? under : [l0, l1, l2][p.depth], s = data.scale; n.dataset.i = i;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(p.w * s)); c.height = Math.max(1, Math.round(p.h * s));
    paint(c, src, p, s);
    const round = p.filled || /Picture|Button|Card/.test(p.name) ? p.radius : '4px', side = edgeColour(c);
    for (let k = 1, t = p.depth ? 1 : 3; k <= t; k++) div('edge', n, `background:${side};border-radius:${round};transform:translateZ(${-k * 5}px)`);
    const f = div('face', n, `border-radius:${round};overflow:hidden`); f.append(c);
    /* A raised part throws a soft shadow on the one below it. Words are too thin to need one. */
    if (p.depth && p.parent && drops < 90 && (p.filled || /Picture|Button|Card|Panel|Video|Canvas|3D|Text field|Form/.test(p.name))) drops++, p.drop = softShadow('drop', p.w, p.h, parseFloat(p.radius) || 0, 16, '#0a0814');
    p.pic = c; if (p.kids.length) { p.pic = document.createElement('canvas'); p.pic.width = c.width; p.pic.height = Math.min(c.height, Math.round(c.width * .66)); paint(p.pic, l2, { ...p, h: p.pic.height / s }, s); }
    div('ring', n, 'transform:translateZ(1px)');
    Object.assign(p, { x: p.cx, y: p.cy, z: 0, f: 0, k: 1, vx: 0, vy: 0, vz: 0, vf: 0, stiff: 150 - ((i * 37) % 60) });
  });
  showFilms(clips);
  veil = div('', scene); veil.id = 'veil';
  want.tilt = want.spin = cam.tilt = cam.spin = 0; want.zoom = 1; want.px = want.py = 0; plan(); setE(0); targets(); for (const p of parts) { p.x = p.tx; p.y = p.ty; } Object.assign(cam, fit()); list();
  if (burst) setTimeout(() => { if (my === turn && E === 0 && !mode) setE(1, true); }, calm ? 0 : my > 1 ? 250 : 800);
  return true;
}

/* ---------- Motion ---------- */
const cam={tilt:0,spin:0,s:.3,ox:0,oy:0},want={tilt:0,spin:0,zoom:1,px:0,py:0},close={z:1,x:0,y:0};/* close: zoom on the part that is open */let E=0,sel=null,hot=null,spinning=false,raf=0,last=0;
const LIFT=[0,150,280,390],rad=Math.PI/180,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const unview=(x,y,z)=>{const a=cam.tilt*rad,b=cam.spin*rad,y1=y*Math.cos(a)+z*Math.sin(a),z1=-y*Math.sin(a)+z*Math.cos(a);return[x*Math.cos(b)+y1*Math.sin(b),-x*Math.sin(b)+y1*Math.cos(b),z1]};
/* Long pages are laid out in columns, like sheets on a table, so they stay big enough to read */
let cols=1;
function plan(){const tops=parts.filter(p=>!p.depth&&!p.side).sort((a,b)=>a.y0-b.y0),W=site.width,H=tops.reduce((n,p)=>n+p.h,0);
  cols=H>W*3?Math.min(5,Math.max(2,Math.round(Math.sqrt(1.7*H/(W+300))))):1;
  let c=0,y=0;const goal=H/cols,sum=[];for(const p of tops){if(c<cols-1&&y>0&&y+p.h/2>goal){c++;y=0}p.col=c;p.cy0=y+p.h/2;p.row=tops.filter(q=>q.col===c&&q!==p&&q.cy0<p.cy0).length;y+=p.h;sum[c]=y}
  cols=c+1;const tall=Math.max(...sum);for(const p of tops)p.cy0-=tall/2}
function targets(){if(!parts.length)return;const tops=parts.filter(p=>!p.depth&&!p.side).sort((a,b)=>a.y0-b.y0),W=site.width,most=Math.max(...tops.map(p=>p.row));
  for(const p of parts){const d=Math.min(p.depth,3),e=clamp((E-d*.16)/.52,0,1),q=p.parent;
    p.e=e;const up=q&&!p.kids.length&&!p.under?(q.kids.some(k=>k.kids.length)?250:Math.max(0,q.kids.length-1-q.kids.indexOf(p))*Math.min(34,170/q.kids.length)):0;p.tz=d*.8+(p.over?.5:0)+(LIFT[d]+up)*e;
    if(p.side){const l=cols>1?-(cols-1)/2*(W+100+420*e):0;p.tx=p.cx+(p.cx<0?l-140*e:-l+140*e);p.ty=p.cy+(cols>1?(tops[0].cy0-tops[0].h/2)-(tops[0].cy-tops[0].h/2):0)}
    else if(q){p.tx=q.tx+(p.cx-q.cx)*(1+.1*e);p.ty=q.ty+(p.cy-q.cy)*(1+.1*e)}
    else if(cols>1){p.tx=p.cx+(p.col-(cols-1)/2)*(W+100+420*e);p.ty=p.cy0+(p.row-most/2)*95*e}
    else{p.tx=p.cx;p.ty=p.cy+(tops.indexOf(p)-(tops.length-1)/2)*95*e}}}
function fit(){const a=want.tilt*rad,b=want.spin*rad;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const p of parts)for(const sx of[-.5,.5])for(const sy of[-.5,.5]){const X=p.tx+sx*p.w-(!p.depth&&sx<0?330*p.e:0),Y=p.ty+sy*p.h,x=X*Math.cos(b)-Y*Math.sin(b),yy=X*Math.sin(b)+Y*Math.cos(b),y=yy*Math.cos(a)-p.tz*Math.sin(a);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const W=stage.clientWidth,H=stage.clientHeight,room=W>820&&!mode?clamp(E,0,1):0,top=($('#head').offsetHeight+30)*(1-room)+112*room,bot=$('#bar').offsetHeight+34,s=Math.min((W-32)/(x1-x0),Math.max(60,H-top-bot)/(y1-y0))*.95*want.zoom;
  return{s,ox:-(x0+x1)/2*s+room*Math.min(W*.075,Math.max(0,(W-(x1-x0)*s)/2-20))+want.px,oy:-(y0+y1)/2*s+(top-bot)/2+want.py}}
/* Zoom keeps whatever is under the pointer in place */
const EYE=5000,NEAR=EYE/4100; // the eye's distance (perspective in style.css); an open part floats 900 closer
const mid=()=>($('#head').offsetHeight-$('#bar').offsetHeight)/2/NEAR;
function zoomAt(k,cx,cy,p){const r=stage.getBoundingClientRect(),x=cx-r.left-r.width/2,y=cy-r.top-r.height/2;
  if(sel){const z=clamp(close.z*k,1,8),q=z/close.z,n=EYE/(4100-(p?p.depth-sel.depth:0)*22),X=x/n,Y=y/n-mid();close.x=X-(X-close.x)*q;close.y=Y-(Y-close.y)*q;close.z=z;if(z===1)close.x=close.y=0;return go()}
  const a=fit(),z=clamp(want.zoom*k,.5,12),q=z/want.zoom;want.zoom=z;const b=fit();
  /* Find the point of the tilted page under the pointer, then place the bigger page so that point lands there again */
  const t=want.tilt*rad,Z=(p?.tz||0)/Math.cos(t),v=(y*(1-a.s*Z/EYE)-a.oy)/(a.s*(1+y*Math.tan(t)/EYE)),d=v*Math.tan(t)+Z,u=(x*(1-a.s*d/EYE)-a.ox)/a.s;
  want.px+=x*(1-b.s*d/EYE)-b.s*u-b.ox;want.py+=y*(1-b.s*d/EYE)-b.s*v-b.oy;if(z<=1)want.px=want.py=0;go()}
function pan(dx,dy){if(sel){if(close.z>1){close.x+=dx/NEAR;close.y+=dy/NEAR}}else{const w=stage.clientWidth*want.zoom,h=stage.clientHeight*want.zoom;want.px=clamp(want.px+dx,-w,w);want.py=clamp(want.py+dy,-h,h)}go()}
function frame(t){raf=0;if(!parts.length)return;const dt=calm?1:Math.min((t-last)/1000||.016,.1);last=t;
  if(spinning)want.spin+=dt*16;
  scene.classList.toggle('apart',E>.12);stage.classList.toggle('near',!!mode||!!sel||want.zoom>1.15);stage.classList.toggle('over',!mode&&(want.zoom>1.15||(!!sel&&close.z>1.05)));
  targets();const g=fit(),m=calm?1:1-Math.exp(-dt*7);let busy=spinning;
  for(const[k,v]of[['tilt',want.tilt],['spin',want.spin],['s',g.s],['ox',g.ox],['oy',g.oy]]){const d=v-cam[k];cam[k]+=d*m;if(Math.abs(d)>(k==='s'?.0004:.05))busy=true}
  scene.style.transform=`translate3d(${cam.ox}px,${cam.oy}px,0) scale3d(${cam.s},${cam.s},${cam.s}) rotateX(${cam.tilt}deg) rotateZ(${cam.spin}deg)`;
  const W=stage.clientWidth,H=stage.clientHeight,at=z=>unview(-cam.ox/cam.s,(-cam.oy)/cam.s,z/cam.s);
  const inside=p=>{for(;p;p=p.parent)if(p===sel)return true;return false},off=mid(),big=q=>Math.min(W*.86/q.w,Math.max(90,H-$('#head').offsetHeight-$('#bar').offsetHeight-90)/q.h,1.9)/NEAR*close.z;
  for(const p of parts){const on=!!sel&&inside(p);if(on)p.lead=sel;const q=p.lead||p,K=big(q);let x=p.tx,y=p.ty,z=p.tz;if(on)[x,y,z]=unview((-cam.ox+close.x+(p.cx-q.cx)*K)/cam.s,(-cam.oy+off+close.y+(p.cy-q.cy)*K)/cam.s,(900+(p.depth-q.depth)*22)/cam.s);
    if(calm){p.x=x;p.y=y;p.z=z;p.f=+on}else{const n=Math.ceil(dt/.009),h=dt/n,k=on?90:p.stiff,c=on?17:14;for(let i=0;i<n;i++)for(const[a,v,q]of[['x','vx',x],['y','vy',y],['z','vz',z],['f','vf',+on]]){p[v]+=((q-p[a])*k-p[v]*(a==='f'?20:c))*h;p[a]+=p[v]*h}
      if(Math.abs(x-p.x)+Math.abs(y-p.y)+Math.abs(z-p.z)>.3||Math.abs(p.vx)+Math.abs(p.vy)+Math.abs(p.vz)>2||Math.abs(p.f-on)>.002)busy=true}
    const f=clamp(p.f,0,1),k=1+(K/cam.s-1)*f;
    p.node.style.transform=`translate3d(${p.x-p.w/2}px,${p.y-p.h/2}px,${p.z}px) rotateZ(${-cam.spin*f}deg) rotateX(${-cam.tilt*f}deg) scale3d(${k},${k},${k})`;
    if(p.open!==(f>.4)){p.open=f>.4;p.node.classList.toggle('open',p.open)}p.node.classList.toggle('lead',on&&p===sel);
    if(p.drop){const q=p.parent,h=Math.max(0,p.z-q.z),o=clamp(h/60,0,1)*(1-f)*(1-clamp(q.f,0,1));p.drop.style.opacity=o*.36;p.drop.style.transform=`translate3d(${p.x-p.w/2+h*.16}px,${p.y-p.h/2+h*.2}px,${q.z+1.5}px)`}
    if(p.shadow){p.shadow.style.transform=`translate3d(${p.tx-p.w/2+46*p.e}px,${p.ty-p.h/2+58*p.e}px,-90px)`;p.shadow.style.opacity=p.e*DARK;p.tag.style.opacity=clamp(p.e*2-1,0,1);p.tag.style.transform=`translate3d(${p.tx-p.w/2-450}px,${p.ty-(p.title?48:31)}px,-14px)`}}
  veil.style.display=sel?'block':'none';if(sel){const[x,y,z]=at(700);veil.style.transform=`translate3d(${x}px,${y}px,${z}px) rotateZ(${-cam.spin}deg) rotateX(${-cam.tilt}deg) scale(${1/cam.s})`}
  if(busy)go()}
const go=()=>{if(!raf)raf=requestAnimationFrame(frame)};
const label=()=>{const v=mode?model?.E??0:E;boom.textContent=v>.5?'Put together':'Burst apart';pull.value=Math.round(v*100);pull.style.setProperty('--v',v)};
/* long pages lie across the stage so they stay big */
const lean=()=>cols<2&&site.height/site.width>2.1&&stage.clientWidth>stage.clientHeight?-62:-34;
function setE(v,view){E=v;label();if(view){want.zoom=1;want.px=want.py=0;want.tilt=v>.5?54:0;want.spin=v>.5?lean():0}go()}


/* ---------- Side panel. Everything from a site is written as text, never as markup. ---------- */
let tab = 'HTML';
async function copy(b, text) {
  const was = b.dataset.t ??= b.textContent; let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    /* Older way, for browsers that block the first one */
    const t = el('textarea', { value: text }); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch { } t.remove();
  }
  b.textContent = ok ? 'Copied' : 'Not copied'; clearTimeout(b.wait); b.wait = setTimeout(() => { if (/copied/i.test(b.textContent)) b.textContent = was; }, 2200); return ok;
}
const EXAMPLES = [['sample', 'Kite shop'], ['unstack', 'Unstack itself'], ['probe', '3D space probe']], isExample = id => EXAMPLES.some(e => e[0] === id);
/* Sites taken off the list. On your own computer the captures stay in the data folder; online they are gone. */
let gone = new Set(); try { gone = new Set(JSON.parse(localStorage.getItem('unstack-hidden') || '[]')); } catch { }
const keepGone = () => { try { localStorage.setItem('unstack-hidden', JSON.stringify([...gone].slice(-300))); } catch { } };
function forget(ids) {
  for (const id of ids) { loaded.delete(id); if (mine.has(id)) { for (const u of Object.values(mine.get(id))) URL.revokeObjectURL(u); mine.delete(id); } else gone.add(id); }
  keepGone(); sites = sites.filter(s => !ids.includes(s.id));
  if (ids.includes(siteId)) go2('sample'); else if (!sel && !mode) list();
}
function shelf() {
  const chip = (id, title) => { const b = el('button', { textContent: title }); if (id === siteId) b.setAttribute('aria-current', 'true'); b.onclick = () => { side.querySelectorAll('[aria-current]').forEach(x => x.removeAttribute('aria-current')); b.setAttribute('aria-current', 'true'); go2(id, true); }; return b; };
  const own = sites.filter(s => !isExample(s.id)), out = [el('h3', { textContent: 'Examples' }), el('div', { className: 'examples' }, ...EXAMPLES.map(e => { const b = chip(...e); b.prepend(el('img', { src: `/data/${e[0]}/thumb.jpg`, alt: '', width: 104, height: 70 })); return b; }))];
  if (own.length) {
    const all = el('button', { className: 'clear', textContent: 'Clear all' }); all.onclick = () => forget(own.map(s => s.id));
    out.push(el('div', { className: 'head' }, el('h3', { textContent: 'Your sites' }), all), el('div', { className: 'sites' }, ...own.map(s => { const x = el('button', { className: 'x', textContent: '×', title: 'Remove' }); x.setAttribute('aria-label', `Remove ${s.title}`); x.onclick = () => forget([s.id]); return el('span', { className: 'own' }, chip(s.id, s.title), x); })));
  }
  return out;
}
/* A small picture of the part, so the list can be read at a glance */
function thumb(p) {
  const W = p.depth ? 104 : 136, H = p.depth ? 68 : 88, c = el('canvas', { width: W, height: H, className: 'thumb' }), g = c.getContext('2d'), s = p.pic; g.imageSmoothingQuality = 'high';
  if (p.kids.length) { const k = W / s.width; g.drawImage(s, 0, Math.max(0, (H - s.height * k) / 2), W, s.height * k); return c; }
  const k = Math.min(W / s.width, H / s.height, 1.4), wide = s.width * k < W * .55 || s.height * k < H * .3;
  if (wide && !/Picture|Button|Logo/.test(p.name)) { const q = Math.max(W / s.width, H / s.height) , z = Math.min(q, 1.1), w = Math.min(s.width, W / z), h = Math.min(s.height, H / z); g.drawImage(s, 0, 0, w, h, 0, (H - h * z) / 2, w * z, h * z); }
  else g.drawImage(s, (W - s.width * k) / 2, (H - s.height * k) / 2, s.width * k, s.height * k);
  return c;
}
/* Colours for the code box. Built from text nodes, so nothing from a site is ever run as markup. */
function paintCode(pre, text) {
  const out = document.createDocumentFragment(), rx = /(\/\*[\s\S]*?\*\/)|("[^"\n]*"|'[^'\n]*')|(<\/?[A-Za-z][\w-]*|\/?>)|(--[\w-]+|#[0-9a-f]{3,8}\b|\b\d+(?:\.\d+)?(?:px|fr|%|em|rem|s)?\b)|(^\s*[a-z-]+(?=:\s)|\b(?:import|export|function|return)\b)/gm; let at = 0;
  for (const m of text.matchAll(rx)) { if (m.index > at) out.append(text.slice(at, m.index)); out.append(el('i', { className: ['c', 's', 't', 'n', 'k'][m.slice(1).findIndex(Boolean)], textContent: m[0] })); at = m.index + m[0].length; }
  out.append(text.slice(at)); pre.replaceChildren(out);
}
let helpOpen = false;
function help() {
  const d = el('details', { className: 'help', open: helpOpen }, el('summary', { textContent: 'How it works' }), el('ol', {}, ...['Paste a link. A hidden browser opens the page and scrolls to the end.', 'It finds the parts, such as the menu, headings, cards and buttons, and photographs each layer.', 'Pull the layers apart, then click any part for its fonts, colours, spacing and code.', 'Open a part in the playground to change it, or add it to your mashup and build a page.'].map(t => el('li', { textContent: t }))), el('p', { textContent: 'Photos, logos and long texts are swapped for placeholders, because they belong to the site. Scroll to zoom where you point. Drag to turn. Hold Shift and drag to move.' }));
  d.ontoggle = () => { helpOpen = d.open; }; return d;
}
const again = () => { if (isExample(siteId)) return []; const b = el('button', { className: 'again', textContent: 'Capture again' }); b.onclick = () => { $('#url').value = site.url; take(site.url, true); }; return [b]; };
/* Before anything is picked, say that parts can be combined */
function mashRow() { const n = tray.items.length, b = el('button', { className: 'mashrow' }, el('b', { textContent: n ? `Your mashup (${n} part${n > 1 ? 's' : ''})` : 'Mashup' }), el('span', { textContent: n ? 'Arrange them into one page' : 'Build one page from parts of different sites' })); b.onclick = enterMash; return b; }
function list() {
  const tree = el('ul', { className: 'tree' }, ...parts.map(p => { const b = el('button', {}, thumb(p), el('em', { textContent: p.title || p.name }), el('span', { textContent: `${Math.round(p.w)} × ${Math.round(p.h)}` })); b.onclick = () => pick(p); b.onmouseenter = b.onfocus = () => glow(p); b.onmouseleave = b.onblur = () => glow(null); const li = el('li', { className: 'l' + p.depth }, b); li.style.paddingLeft = p.depth * 18 + 'px'; return li; }));
  /* sections come first in the data; show each one with its own parts under it */
  const order = []; const put = p => { order.push(p); p.kids.forEach(put); }; parts.filter(p => !p.parent).sort((a, b) => a.y0 - b.y0).forEach(put);
  tree.replaceChildren(...order.map(p => tree.children[p.i]).map(n => n));
  const names = (site.built || []).filter(b => !/Hosting|Fonts|Server/.test(b.kind)).slice(0, 3).map(b => b.name).join(', ');
  const why = site.cut ? 'This page is extremely long, so only the first part of it is shown.' : names ? `Built with ${names}.` : 'Pick one here or on the stage.';
  const body = { Parts: () => [...burst3d(), ...again(), ...shelf(), mashRow(), help(), el('h3', { className: 'parts', textContent: 'All parts' }), tree], Style: () => styleTab(), 'Built with': () => builtTab() }[view]();
  side.replaceChildren(el('h2', { textContent: `${parts.length} part${parts.length === 1 ? '' : 's'} found` }), el('p', { className: 'why', textContent: why }), views(), ...body); side.scrollTop = 0;
}
/* ---------- Style and Built with ---------- */
let view = 'Parts';
function views() { return el('div', { className: 'views' }, ...['Parts', 'Style', 'Built with'].map(v => { const b = el('button', { textContent: v }); b.setAttribute('aria-pressed', v === view); b.onclick = () => { view = v; list(); }; return b; })); }
const older = what => [el('p', { className: 'miss', textContent: `This site was captured before Unstack could read ${what}.` }), ...again()];
function swatch(h, label) { const i = el('i'), s = el('span', { textContent: label || h }), b = el('button', {}, i, s); i.style.background = h; b.setAttribute('aria-label', 'Copy ' + h); b.onclick = () => copy(s, h); return b; }
function styleTab() {
  const st = site.style; if (!st) return older('its style');
  const slug = f => f.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), quote = f => /^[\w-]+$/.test(f) ? f : `"${f}"`;
  const css = `:root {\n  /* Colours */\n${st.colours.map((c, i) => `  --${c.use}-${st.colours.slice(0, i + 1).filter(x => x.use === c.use).length}: ${c.h};`).join('\n')}\n\n  /* Type */\n${st.fonts.map((f, i) => `  --font-${i + 1}: ${quote(f.name)}, sans-serif;`).join('\n')}\n${[...new Set(st.fonts.flatMap(f => f.sizes.map(z => z.size)))].sort((a, b) => b - a).map(n => `  --size-${n}: ${n}px;`).join('\n')}\n\n  /* Spacing and corners */\n${st.spacing.map(n => `  --space-${n}: ${n}px;`).join('\n')}\n${st.corners.map((c, i) => `  --corner-${i + 1}: ${c === 'Fully round' ? '999px' : c};`).join('\n')}${st.shadows.length ? '\n\n  /* Shadows */\n' + st.shadows.map((x, i) => `  --shadow-${i + 1}: ${x};`).join('\n') : ''}\n}`;
  const go = el('button', { className: 'go', textContent: 'Copy as CSS variables' }); go.onclick = () => copy(go, css);
  const big = Math.max(...st.fonts.flatMap(f => f.sizes.map(z => z.size)), 1); loadFonts((site.fonts || []).filter(u => /^https:\/\/fonts\.googleapis\.com\/css[^\s"'<>]*$/.test(u)));
  const out = [el('div', { className: 'row' }, go), el('h3', { textContent: 'Colours' }), el('div', { className: 'palette' }, ...st.colours.map(c => { const b = swatch(c.h); b.title = `Used for ${c.use}`; return b; })), el('h3', { textContent: 'Type' })];
  for (const f of st.fonts) out.push(el('p', { className: 'font', textContent: f.name }), el('ul', { className: 'sizes' }, ...f.sizes.map(z => { const t = el('b', { textContent: z.tag.match(/^h[1-6]$/) ? 'Heading' : z.tag === 'button' || z.tag === 'a' ? 'Link or button' : 'Text' }); t.style.fontSize = Math.max(12, Math.round(z.size * Math.min(1, 34 / big))) + 'px'; t.style.fontWeight = z.weight; t.style.fontFamily = `"${f.name.replace(/["\\]/g, '')}", "Familjen Grotesk", sans-serif`; return el('li', {}, t, el('span', { textContent: `${z.size}px, ${z.weight}` })); })));
  if (st.spacing.length) out.push(el('h3', { textContent: 'Spacing' }), el('div', { className: 'gaps' }, ...st.spacing.map(n => { const bar = el('i'); bar.style.width = Math.min(n, 120) * .8 + 'px'; return el('div', {}, bar, el('span', { textContent: n + 'px' })); })));
  if (st.corners.length) out.push(el('h3', { textContent: 'Corners' }), el('div', { className: 'corners' }, ...st.corners.map(c => { const i = el('i'); i.style.borderTopLeftRadius = c === 'Fully round' ? '99px' : c; return el('div', {}, i, el('span', { textContent: c })); })));
  return out;
}
function builtTab() {
  if (!site.built) return older('what it was built with');
  if (!site.built.length) return [el('p', { className: 'miss', textContent: 'It left no clear marks. It may be hand-written HTML and CSS, or its tools may be hidden inside its own code.' })];
  const kinds = [...new Set(site.built.map(b => b.kind))];
  return [...kinds.flatMap(k => [el('h3', { textContent: k }), el('ul', { className: 'built' }, ...site.built.filter(b => b.kind === k).map(b => el('li', {}, el('b', { textContent: b.name + (b.version ? ' ' + b.version : '') }), el('span', { textContent: b.why }))))]), el('p', { className: 'miss', textContent: 'Only tools that leave a clear mark are listed. A site can hide others inside its own code.' })];
}

/* ---------- Films: live drawings keep moving on the stage ---------- */
let films = [], filmClock = 0, filmsOn = !calm;
const LIVE = /^(3D scene|Live background|Canvas)$/;
function showFilms(clips) {
  clearInterval(filmClock); films = [];
  for (const c of clips.filter(c => c.sheet)) {
    const over = p => Math.max(0, Math.min(p.x0 + p.w, c.x + c.w) - Math.max(p.x0, c.x)) * Math.max(0, Math.min(p.y0 + p.h, c.y + c.h) - Math.max(p.y0, c.y)), live = parts.filter(p => LIVE.test(p.name) && over(p) > 0);
    /* Scenery shows through several sections; any other drawing has one place of its own */
    for (const p of c.pin ? live.filter(p => p.scenery) : live.filter(p => !p.scenery).sort((a, b) => over(b) / (b.w * b.h) - over(a) / (a.w * a.h)).slice(0, 1)) {
      const s = el('canvas', { width: c.fw, height: c.fh, className: 'film' + (c.pin ? ' soft' : '') }); s.style.cssText = `left:${c.x - p.x0}px;top:${c.y - p.y0}px;width:${c.w}px;height:${c.h}px`; s.hidden = true;
      p.node.querySelector('.face').append(s); (p.films ??= []).push(s); films.push({ c, p, s, g: s.getContext('2d') });
    }
  }
  if (films.length) filmClock = setInterval(rollFilms, 1000 / Math.max(...clips.map(c => c.fps)));
}
function rollFilms() {
  if (raf || document.hidden || mode) return; // never while the stage itself is moving
  const t = performance.now() / 1000;
  for (const { c, p, s, g } of films) {
    const open = sel && (p === sel || p.parent === sel), on = filmsOn && (sel ? open : E > .5); if (s.hidden === on) s.hidden = !on; if (!on) continue;
    /* The last few frames melt into the first ones, so the loop has no jump */
    const lap = Math.min(4, c.n >> 2), len = c.n - lap, i = Math.floor(t * c.fps) % len, put = (n, a) => { g.globalAlpha = a; g.drawImage(c.sheet, n % c.cols * c.fw, Math.floor(n / c.cols) * c.fh, c.fw, c.fh, 0, 0, c.fw, c.fh); };
    if (i === s.at) continue; s.at = i; g.globalAlpha = 1; g.clearRect(0, 0, c.fw, c.fh); if (i < lap) { put(len + i, 1); put(i, (i + 1) / (lap + 1)); } else put(i, 1);
  }
}
/* What to say about a part that a script draws */
function filmRow(p) {
  if (!LIVE.test(p.name)) return [];
  const c = films.find(f => f.p === p)?.c, li = el('li', {}, el('div', {}, el('b', { textContent: c ? 'Moves all the time' : 'Kept as a picture' }), el('span', { textContent: c ? `A ${((c.n - Math.min(4, c.n >> 2)) / c.fps).toFixed(1)} s film of it, played in a loop` : p.scenery && films.some(f => f.c.pin) ? 'Another part of this site shows it moving' : 'It stood still, or was too heavy to film here' })));
  if (c) { const b = el('button'), name = () => { b.textContent = filmsOn ? 'Pause' : 'Play'; b.setAttribute('aria-label', `${b.textContent} the film`); }; name(); b.onclick = () => { filmsOn = !filmsOn; name(); rollFilms(); }; li.append(b); }
  return [el('h3', { textContent: 'Motion' }), el('ul', { className: 'moves' }, li)];
}

/* ---------- Motion: plays a part's own animation on the stage ---------- */
let playing = [];
function play(p, m) {
  playing.forEach(a => a.cancel()); playing = [];
  const ok = /^(transform|opacity|filter|box-shadow|clip-path)$/, clean = f => Object.fromEntries(Object.entries(f).filter(([k]) => ok.test(k)).map(([k, v]) => [k.replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
  let frames = m.frames.map(f => ({ offset: f.offset, ...clean(f) })); if (m.on === 'hover') { const f = clean(m.frames[0]); frames = [{ offset: 0 }, { offset: .3, ...f }, { offset: .7, ...f }, { offset: 1 }]; }
  const all = []; (function add(q) { all.push(q); q.kids.forEach(add); })(p);
  const time = Math.min(Math.max(m.ms, 120), 6000), opts = m.on === 'hover' ? { duration: time * 2 + 900, easing: 'ease' } : { duration: time, easing: m.ease, iterations: m.loop ? Math.max(1, Math.min(4, Math.ceil(3000 / time))) : 1, direction: m.back ? 'alternate' : 'normal', delay: 150, fill: 'backwards' };
  for (const q of all) {
    const f = q.node.querySelector('.face'); f.style.transformOrigin = `${p.cx - (q.cx - q.w / 2)}px ${p.cy - (q.cy - q.h / 2)}px`;
    const own = q === p ? frames : frames.map(({ boxShadow, ...r }) => r); try { playing.push(f.animate(own, opts)); } catch { try { playing.push(f.animate(own, { ...opts, easing: 'ease' })); } catch { } }
  }
}
const WHEN = { load: 'When it appears', hover: 'When you point at it', script: 'Moved by a script', scroll: 'When it scrolls into view', scrub: 'Tied to the scroll' };
function motion(p) {
  if (!p.motion?.length) return [];
  return [el('h3', { textContent: 'Motion' }), el('ul', { className: 'moves' }, ...p.motion.map(m => {
    const li = el('li', {}, el('div', {}, el('b', { textContent: m.text }), el('span', { textContent: WHEN[m.on] + (m.inside ? ', on something inside' : '') }))), act = el('div', { className: 'act' });
    if (m.frames.some(f => f.transform || f.opacity !== undefined || f.filter || f['box-shadow'] || f['clip-path'])) { const b = el('button', { textContent: 'Play' }); b.setAttribute('aria-label', 'Play: ' + m.text); b.onclick = () => play(p, m); act.append(b); }
    /* Copied parts already carry their own CSS animations. Movement from scripts is handed over here, rewritten as CSS */
    if (m.css && m.copy) { const b = el('button', { className: 'plain', textContent: 'Copy CSS' }); b.setAttribute('aria-label', 'Copy as CSS: ' + m.text); b.onclick = () => copy(b, m.css.replaceAll('NAME', p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))); act.append(b); }
    if (act.childElementCount) li.append(act); return li;
  }))];
}

/* What the prompt asks for. The words change; the part's HTML and CSS stay the same. */
const MAKE = { React: 'React component', 'React and Tailwind': 'React component styled with Tailwind CSS', Vue: 'Vue 3 component', Svelte: 'Svelte component', Angular: 'Angular component', 'HTML and CSS': 'piece of plain HTML and CSS', 'HTML and Tailwind': 'piece of HTML styled with Tailwind CSS', Flutter: 'Flutter widget', 'React Native': 'React Native component', SwiftUI: 'SwiftUI view' };
let make = 'React'; try { const m = localStorage.getItem('unstack-make'); if (MAKE[m]) make = m; } catch { }
function promptFor(p, code) {
  const phone = /Flutter|Native|SwiftUI/.test(make), plain = /^HTML/.test(make);
  return [`Turn this ${p.name.toLowerCase()} into a clean, reusable ${MAKE[make]}.`, plain ? '- Keep the text, links and images easy to swap.' : `- Let me pass in the text, links and images${phone ? '' : ' as props'}.`, phone ? '- Make it fit small and large phones, and work with screen readers.' : '- Make it responsive down to 360px and keyboard accessible.', '- Use my own brand colours and wording: ask me for them first.', '- Keep the layout, spacing and hierarchy.', ...(p.motion?.length ? ['- Keep the motion described below, and turn it off for people who prefer less motion.', '', 'Motion:', ...p.motion.map(m => `- ${WHEN[m.on]}${m.inside ? ' (on something inside)' : ''}: ${m.text.toLowerCase()}${m.ease && m.ease !== 'ease' ? `, ${m.ease}` : ''}`)] : []), '', 'Working code to start from:', code].join('\n');
}
/* Captures made before parts could be copied exactly still have their older code */
const olderCode = p => ({ React: p.code.React, HTML: p.code.HTML, CSS: p.code.CSS });
const AI = 'AI prompt', KINDS = ['HTML', 'React', 'Tailwind', 'CSS', AI];
/* The code box, shared by a part's page and the playground. part() gives the part as it is right now. */
function codeBox(p, part, old) {
  const kinds = old ? ['React', 'CSS', 'HTML', AI] : KINDS; if (!kinds.includes(tab)) tab = 'HTML';
  const code = k => old ? old[k] : write(part(), k), text = () => tab === AI ? promptFor(p, old ? `${old.HTML}\n\n${old.CSS}` : code('HTML')) : code(tab), pre = el('pre', { tabIndex: 0 }), hint = el('p', { className: 'miss hint' }), cc = el('button', { className: 'go' });
  const tabs = kinds.map(t => { const b = el('button', { textContent: t }); b.onclick = () => { tab = t; show(); }; return b; });
  const pickMake = el('select', {}, ...Object.keys(MAKE).map(k => el('option', { textContent: k, value: k, selected: k === make }))), menu = el('label', { className: 'make' }, 'Build it in', pickMake);
  pickMake.onchange = () => { make = pickMake.value; try { localStorage.setItem('unstack-make', make); } catch { } show(); };
  /* Very long lines, such as the placeholder picture, are shortened on screen only */
  const brief = t => t.replace(/(data:image\/svg\+xml,)[^"')\s]{40,}/g, '$1…'), fill = () => { const t = text(); tab === AI ? pre.textContent = brief(t) : paintCode(pre, brief(t)); };
  const HINT = { HTML: 'One block that works on its own. Paste it into any page.', React: 'One file that works on its own. Save it as a .jsx file.', Tailwind: 'Needs Tailwind CSS 4 in your project.', CSS: 'Only the styles.', [AI]: 'A ready-made message. Paste it into Claude or ChatGPT, and it will write a finished version of this part.' };
  const show = () => { const ai = tab === AI; tabs.forEach(b => b.setAttribute('aria-pressed', b.textContent === tab)); pre.classList.toggle('words', ai); menu.hidden = !ai; fill(); pre.scrollTop = 0; clearTimeout(cc.wait); cc.textContent = ai ? 'Copy prompt' : 'Copy code'; delete cc.dataset.t; hint.textContent = old && !ai ? 'Placeholder words and pictures are used, so you can add your own.' : HINT[tab]; }; show();
  cc.onclick = async () => { const ok = await copy(cc, text()); if (ok) hint.textContent = tab === AI ? 'Copied. Now paste it into Claude or ChatGPT.' : 'Copied. Paste it into your project.'; else { pre.textContent = text(); getSelection().selectAllChildren(pre); hint.textContent = 'Your browser blocked copying. The text is selected for you: press Ctrl+C, or Cmd+C on a Mac.'; } };
  let wait = 0; return { box: el('div', { className: 'code' }, el('h3', { textContent: 'Code' }), el('div', { className: 'views tabs' }, ...tabs), hint, menu, el('div', { className: 'row' }, cc), pre), refresh() { clearTimeout(wait); wait = setTimeout(fill, 160); } };
}

/* ---------- Playground and mashup ---------- */
const labUi = { top: () => $('#head').offsetHeight + 20, bar: () => $('#bar').offsetHeight + 34, label: () => label(), copy };
/* "Add to mashup", and once pressed, the way there */
function adder(part, first) {
  const add = el('button', { textContent: 'Add to mashup' }), see = el('button', { className: 'clear', hidden: true });
  add.onclick = () => { const ok = addPart(part()); count(); add.textContent = ok ? 'Added' : 'The mashup is full'; clearTimeout(add.wait); add.wait = setTimeout(() => { add.textContent = 'Add to mashup'; }, 1600); see.hidden = false; see.textContent = `See your mashup (${tray.items.length})`; }; see.onclick = () => enterMash(); return el('div', { className: 'add' }, el('div', { className: 'row' }, ...(first ? [first] : []), add), see);
}
const count = () => { const n = tray.items.length, b = $('#mash'); b.hidden = !n; b.textContent = `Mashup (${n})`; };
function enterLab(p, part) {
  if (mode) leaveModel(); mode = 'lab'; scene.style.display = 'none'; host.hidden = false; stage.classList.add('near', 'inlab');
  model = openLab(host, side, part, { ...labUi, back: () => { leaveModel(); pick(p); }, add: adder, code: get => codeBox(p, get) }); label();
}
function enterMash() {
  if (mode) leaveModel(); if (sel) pick(null); mode = 'mash'; scene.style.display = 'none'; host.hidden = false; stage.classList.add('near', 'inmash');
  model = openMash(host, side, { ...labUi, count, back: leaveModel, example: async () => { const [a, b] = await Promise.all(['sample', 'unstack'].map(id => ready(id))); example([[a.data, 'Kite shop', [['Navbar', 0], ['Hero', 0], ['Card', 0], ['Card', 1], ['Card', 2]]], [b.data, 'Unstack', [['Form', 0, 'half'], ['Button', 1]]], [a.data, 'Kite shop', [['Strip', 0]]]]); } }); label();
}
$('#mash').onclick = () => { if (mode !== 'mash') enterMash(); }; count();

function detail(p) {
  const back = el('button', { id: 'back', textContent: 'All parts' }); back.onclick = () => pick(null);
  const dl = el('dl', {}, ...[...p.rows, ...(p.kids.length ? [['Inside', [...new Set(p.kids.map(k => k.name))].join(', ')]] : [])].flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]));
  const drawn = /^(3D scene|Live background|Canvas|Video)$/.test(p.name), part = !drawn && site.grab ? cut(site, p, siteName()) : null, usable = part && !part.big, acts = [];
  if (usable) { const go = el('button', { className: 'go', textContent: 'Open in playground' }); go.onclick = () => enterLab(p, part); acts.push(adder(() => part, go)); }
  const out = [back, el('h2', { textContent: p.title || p.name }), el('p', { className: 'why', textContent: (p.title ? p.name + '. ' : '') + p.why + '.' }), ...(p.name === '3D scene' || p.name === 'Live background' ? burst3d() : []), ...acts, dl, el('div', { className: 'sw' }, ...p.colours.map(h => swatch(h))), ...filmRow(p), ...motion(p)];
  if (usable) out.push(codeBox(p, () => part).box);
  else if (p.code && !p.code.big) out.push(el('p', { className: 'miss hint', textContent: 'This site was captured before parts could be copied exactly. Capture it again for the playground and better code.' }), codeBox(p, null, olderCode(p)).box);
  else out.push(el('p', { className: 'miss', textContent: part?.big || p.code?.big ? 'This part is too large to copy in one go. Open one of the parts inside it.' : drawn && !/Video/.test(p.name) ? 'A script draws this live, dot by dot. It isn’t made of HTML or CSS, so there is no code to copy.' : 'There is no code to copy for this part.' }));
  side.replaceChildren(...out); side.scrollTop = 0;
}
/* ---------- Save picture ---------- */
const siteName = () => siteId === 'sample' ? 'Kite shop' : siteId === 'unstack' ? 'Unstack, taken apart by itself' : siteId === 'probe' ? 'Space probe' : new URL(site.url).hostname.replace(/^www\./, '');
/* Draws the burst again on one big canvas, at any size, from the same positions as the stage */
async function picture() {
  const W = stage.clientWidth, H = stage.clientHeight, k = Math.min(3, 2400 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
  const g = c.getContext('2d'), probe = el('i'), ink = v => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; }; stage.append(probe); g.scale(k, k); g.imageSmoothingQuality = 'high';
  const lit = g.createRadialGradient(W * .56, H * .42, 0, W * .56, H * .42, Math.hypot(W, H) * .55); lit.addColorStop(0, ink('--lit')); lit.addColorStop(1, ink('--bg')); g.fillStyle = lit; g.fillRect(0, 0, W, H); const on = ink('--on'); probe.remove();
  await document.fonts.load('700 40px "Familjen Grotesk"').catch(() => { });
  if (mode) { const shot = await model.shot(); g.drawImage(shot, 0, 0, W, H); }
  else {
    const zoom = want.zoom, px = want.px, py = want.py; want.zoom = 1; want.px = want.py = 0; targets();
    /* The title and buttons aren't in the picture, so the page can use their space */
    const a = want.tilt * rad, b = want.spin * rad; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const at = (X, Y, Z) => { const y = X * Math.sin(b) + Y * Math.cos(b); return [X * Math.cos(b) - Y * Math.sin(b), y * Math.cos(a) - Z * Math.sin(a)]; };
    for (const p of parts) for (const sx of [-.5, .5]) for (const sy of [-.5, .5]) { const [x, y] = at(p.tx + sx * p.w - (!p.depth && sx < 0 ? 330 * p.e : 0), p.ty + sy * p.h, p.tz); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const s = Math.min((W - 60) / (x1 - x0), (H - 130) / (y1 - y0)), ox = W / 2 - (x0 + x1) / 2 * s, oy = (H - 50) / 2 - (y0 + y1) / 2 * s, lay = (X, Y, Z) => { const [x, y] = at(X, Y, Z); g.setTransform(k * s * Math.cos(b), k * s * Math.sin(b) * Math.cos(a), -k * s * Math.sin(b), k * s * Math.cos(b) * Math.cos(a), k * (ox + x * s), k * (oy + y * s)); };
    const jobs = [], round = p => p.filled || /Picture|Button|Card/.test(p.name) ? Math.min(parseFloat(p.radius) || 0, p.w / 2, p.h / 2) : 0, shape = (p, r) => { g.beginPath(); g.roundRect ? g.roundRect(0, 0, p.w, p.h, r) : g.rect(0, 0, p.w, p.h); };
    for (const p of parts) {
      const X = p.tx - p.w / 2, Y = p.ty - p.h / 2, r = round(p);
      if (p.shadow && p.e) { jobs.push([-90, () => { lay(X + 46 * p.e, Y + 58 * p.e, -90); g.globalAlpha = p.e * DARK; g.drawImage(p.shadow, parseFloat(p.shadow.style.left), parseFloat(p.shadow.style.top), parseFloat(p.shadow.style.width), parseFloat(p.shadow.style.height)); }]); jobs.push([-14, () => { lay(X - 30, p.ty, -14); g.globalAlpha = clamp(p.e * 2 - 1, 0, 1); g.fillStyle = on; g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = `700 ${p.title ? 46 : 62}px "Familjen Grotesk",sans-serif`; g.fillText(p.title || p.name, 0, 0, 430); }]); }
      if (p.drop) { const h = Math.max(0, p.tz - p.parent.tz), o = clamp(h / 60, 0, 1) * .36; if (o) jobs.push([p.parent.tz + 1.5, () => { lay(X + h * .16, Y + h * .2, p.parent.tz + 1.5); g.globalAlpha = o; g.drawImage(p.drop, parseFloat(p.drop.style.left), parseFloat(p.drop.style.top), parseFloat(p.drop.style.width), parseFloat(p.drop.style.height)); }]); }
      jobs.push([p.tz, () => { const edge = p.node.querySelector('.edge')?.style.background; if (E > .05) for (let n = p.depth ? 1 : 3; n; n--) { lay(X, Y, p.tz - n * 5); g.globalAlpha = 1; g.fillStyle = edge || '#888'; shape(p, r); g.fill(); } lay(X, Y, p.tz); g.globalAlpha = 1; g.save(); shape(p, r); g.clip(); g.drawImage(p.node.querySelector('.face canvas'), 0, 0, p.w, p.h); if (E > .12) { const l = g.createLinearGradient(0, 0, p.w, p.h); l.addColorStop(0, '#ffffff24'); l.addColorStop(.38, '#ffffff00'); l.addColorStop(.62, '#0a081400'); l.addColorStop(1, '#0a081420'); g.fillStyle = l; g.fillRect(0, 0, p.w, p.h); } g.restore(); }]);
    }
    jobs.sort((x, y) => x[0] - y[0]).forEach(j => j[1]()); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; want.zoom = zoom; want.px = px; want.py = py;
  }
  const m = Math.max(18, W * .025); g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = on; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `700 ${Math.max(18, W * .024)}px "Familjen Grotesk",sans-serif`; g.fillText(siteName(), m, H - m, W * .6); g.textAlign = 'right'; g.font = `500 ${Math.max(12, W * .014)}px "Familjen Grotesk",sans-serif`; g.globalAlpha = .8; g.fillText('unstack-bay.vercel.app', W - m, H - m); return c;
}
$('#save').onclick = async e => {
  const b = e.currentTarget, was = b.innerHTML; if (b.disabled || !parts.length) return; b.disabled = true;
  try {
    if (sel) pick(null); const c = await picture(), blob = await new Promise(r => c.toBlob(r, 'image/png')), name = `unstack-${siteName().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`, file = new File([blob], name, { type: 'image/png' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => { });
    else { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
    b.textContent = 'Saved';
  } catch (err) { console.error(err); b.textContent = 'Not saved'; }
  setTimeout(() => { b.innerHTML = was; b.disabled = false; }, 1500);
};
function glow(p){if(hot===p)return;hot?.node.classList.remove('hi');hot=p;p?.node.classList.add('hi')}
function pick(p){playing.forEach(a=>a.cancel());playing=[];if(p!==sel){close.z=1;close.x=close.y=0}sel=p;glow(null);tip.style.display='none';p?detail(p):list();go()}

/* ---------- The 3D burst ---------- */
let model = null, visit3d = 0;
const host = $('#model');
function burst3d() {
  if (site.painted) return [el('p', { className: 'why', textContent: 'Its live background is painted by code (a shader) on a flat sheet. There are no 3D objects to take apart, so here is the page itself.' })];
  if (!site.model) return site.heavy ? [el('p', { className: 'why', textContent: films.length ? 'Its 3D scene is too heavy to take apart here, so it is shown as pictures and short films.' : parts.some(p => LIVE.test(p.name)) ? 'Its 3D scene is too heavy to take apart here, so it is shown as a picture.' : 'Its 3D scene was too heavy to copy here, so only the page is shown.' })] : [];
  const b = el('button', { className: 'big3d' }, el('b', { textContent: 'Take the 3D scene apart' }), el('span', { textContent: `${site.model.objects} objects found in its Three.js scene` }));
  b.onclick = enterModel; return [b];
}
const pieceName = p => p.name || `${p.shape && p.shape !== 'Buffer' ? p.shape : 'Object'} ${p.i + 1}`;
async function enterModel() {
  if (mode) return; mode = 'model'; const my = ++visit3d; if (sel) pick(null);
  scene.style.display = 'none'; host.hidden = false; stage.classList.add('near', 'in3d', 'busy'); say('Loading the 3D scene…');
  try {
    const opened = await import('/model.js').then(m => m.openModel(host, n => urlOf(siteId, n), i => i >= 0 ? pieceDetail(i) : pieceList(), hover3d, (a, b) => my === visit3d && say(`Loading the 3D scene… ${(a / 1e6).toFixed(1)}${b ? ' of ' + (b / 1e6).toFixed(1) : ''} MB`), () => [$('#head').offsetHeight + 24, $('#bar').offsetHeight + 30]));
    if (my !== visit3d) return opened.close(); // went back, or opened another site, while this was loading
    model = opened; say(''); seek = ''; pieceList(); burstSoon();
  } catch (e) { console.error(e); if (my !== visit3d) return; say('The 3D scene could not be shown in this browser.', true); leaveModel(); }
  stage.classList.remove('busy'); label();
}
function leaveModel() { visit3d++; stage.classList.remove('busy', 'inlab', 'inmash', 'in3d', 'blank'); spinning = false; $('#spin').setAttribute('aria-pressed', false); if (/^Loading the 3D/.test(note.textContent)) say(''); model?.close(); model = null; mode = null; host.hidden = true; scene.style.display = ''; tip.style.display = 'none'; label(); list(); go(); }
function hover3d(i, e) {
  if (i < 0 || !model) { tip.style.display = 'none'; stage.style.cursor = ''; return; }
  const p = model.pieces[i], r = stage.getBoundingClientRect(); stage.style.cursor = 'pointer';
  tip.textContent = pieceName(p); tip.style.display = 'block';
  tip.style.transform = `translate(${clamp(e.clientX - r.left + 14, 0, r.width - 160)}px,${e.clientY - r.top + 16}px)`;
}
let seek = '';
const groupName = g => model.meta.groupNames?.[g] || model.group(g).map(p => p.name).find(Boolean) || 'This group';
const burstSoon = () => setTimeout(() => { if (model && model.E === 0) { model.setE(1); label(); } }, calm ? 0 : 300);
function isolate(g) { seek = ''; model.isolate(g); pieceList(); label(); burstSoon(); }
function pieceList() {
  const back = el('button', { id: 'back', textContent: model.only === null ? 'Back to the page' : 'Back to the whole scene' }); back.onclick = model.only === null ? leaveModel : () => isolate(null);
  const ps = model.pieces.filter(p => p.shown), m = model.meta, tree = el('ul', { className: 'tree' });
  const find = el('input', { id: 'find', type: 'search', placeholder: 'Find an object', value: seek }); find.setAttribute('aria-label', 'Find an object');
  const fill = () => { const q = seek.trim().toLowerCase(), hits = ps.filter(p => !q || pieceName(p).toLowerCase().includes(q)); tree.replaceChildren(...hits.slice(0, 400).map(p => { const b = el('button', {}, el('em', { textContent: pieceName(p) }), el('span', { textContent: `${p.verts.toLocaleString()} points` })); b.onclick = () => { model.pick(p.i); pieceDetail(p.i); }; return el('li', {}, b); })); if (!hits.length) tree.append(el('li', { className: 'miss', textContent: 'No object has that name.' })); };
  find.oninput = () => { seek = find.value; fill(); }; fill();
  /* The groups with the most parts are the fun ones to open on their own */
  const count = new Map(); if (model.only === null) for (const p of ps) if (!p.backdrop) count.set(p.group, (count.get(p.group) || 0) + 1);
  const best = [...count].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const chips = best.length && count.size > 1 ? [el('p', { className: 'why', textContent: 'Open one group on its own:' }), el('div', { className: 'sites' }, ...best.map(([g, n]) => { const b = el('button', { textContent: `${groupName(g)} (${n})` }); b.onclick = () => isolate(g); return b; }))] : [];
  const left = (m.skipped || 0) + model.broken, tinted = ps.filter(p => p.guess).length;
  const notes = [left ? `${left} object${left === 1 ? '' : 's'} couldn’t be copied.` : '', tinted > ps.length * .2 ? 'The site’s own colours couldn’t be read for some objects, so those have stand-in colours.' : ''].filter(Boolean).join(' ');
  side.replaceChildren(back, el('h2', { textContent: `${ps.length} object${ps.length === 1 ? '' : 's'}` }), el('p', { className: 'why', textContent: 'Copied from the site’s Three.js scene. Drag to turn it, scroll to zoom, click an object to look closer. ' + notes }), ...chips, ...(ps.length > 12 ? [find] : []), tree); side.scrollTop = 0;
}
function pieceDetail(i) {
  const p = model.pieces[i], back = el('button', { id: 'back', textContent: 'All objects' }); back.onclick = () => { model.pick(-1); pieceList(); };
  const f = v => +v.toPrecision(3), mates = model.group(p.group).length;
  const rows = [['Type', p.inst ? `${p.kind}, ${p.instances} copies` : p.kind], ['Shape', p.shape && p.shape !== 'Buffer' ? p.shape : 'Custom shape'], ['Material', [p.material.replace(/^Mesh|Node$/g, '')].filter(Boolean).join(', ') || 'Custom'], ['Points', p.verts.toLocaleString()], ['Triangles', p.tris.toLocaleString()], ['Size', `${f(p.dim.x)} × ${f(p.dim.y)} × ${f(p.dim.z)} scene units`], ['Texture', p.tex >= 0 ? 'Yes' : 'None found']];
  const dl = el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]));
  const sw = el('div', { className: 'sw' }, ...[p.guess || p.tex >= 0 ? null : p.color, p.emissive].filter(Boolean).map(h => { const ic = el('i'), s = el('span', { textContent: h }), b = el('button', {}, ic, s); ic.style.background = h; b.onclick = () => copy(s, h); return b; }));
  const grp = []; if (mates > 2 && model.only === null) { const b = el('button', { className: 'big3d' }, el('b', { textContent: 'Open only this group' }), el('span', { textContent: `${groupName(p.group)}, ${mates} objects` })); b.onclick = () => isolate(p.group); grp.push(b); }
  side.replaceChildren(back, el('h2', { textContent: pieceName(p) }), el('p', { className: 'why', textContent: p.backdrop ? 'A backdrop, like a sky or a floor. It stays in place when the scene bursts.' : 'One object from the scene.' }), ...grp, dl, sw, el('p', { className: 'miss', textContent: 'The model belongs to the site’s creator, so it can be looked at here but not downloaded.' })); side.scrollTop = 0;
}

/* ---------- Hands ---------- */
const ptr=new Map();let sliding=false,moved=0,down=null,pinch=0;
const partAt=e=>{const n=e.target.closest?.('.part');return n?parts[n.dataset.i]:null};
stage.addEventListener('pointerdown',e=>{if(mode||e.target.closest('#bar,#by,#mash,#head form'))return;ptr.set(e.pointerId,e);sliding=e.button===2||e.shiftKey;moved=ptr.size>1?99:0;down=partAt(e);stage.setPointerCapture(e.pointerId);pinch=0});
stage.addEventListener('pointermove',e=>{if(mode)return;const o=ptr.get(e.pointerId);
  if(!o){const p=e.target.closest('#bar,#by,#mash,#head form')||sel?null:partAt(e);glow(p);tip.style.display=p?'block':'none';if(p){tip.textContent=p.title||p.name;const r=stage.getBoundingClientRect();tip.style.transform=`translate(${clamp(e.clientX-r.left+14,0,r.width-130)}px,${e.clientY-r.top+16}px)`}return}
  const dx=e.clientX-o.clientX,dy=e.clientY-o.clientY;ptr.set(e.pointerId,e);moved+=Math.abs(dx)+Math.abs(dy);
  if(ptr.size===2){const[a,b]=[...ptr.values()],d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);if(pinch)zoomAt(d/pinch,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,down);pinch=d;pan(dx/2,dy/2)}
  else if(moved>5&&(sel||sliding)){pan(dx,dy);tip.style.display='none'}
  else if(moved>5){want.spin-=dx*.35;want.tilt=clamp(want.tilt-dy*.3,0,82);tip.style.display='none'}go()});
const up=e=>{if(!ptr.delete(e.pointerId))return;if(e.type==='pointerup'&&moved<=5){if(sel)down!==sel&&pick(null);else if(down)pick(down)}down=null;pinch=0};
stage.addEventListener('pointerup',up);stage.addEventListener('pointercancel',up);stage.addEventListener('pointerleave',()=>{if(mode)return;glow(null);tip.style.display='none'});
stage.addEventListener('wheel',e=>{if(mode)return;e.preventDefault();zoomAt(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?30:1),-300,300)*(e.ctrlKey?.01:.0016)),e.clientX,e.clientY,partAt(e))},{passive:false});
stage.addEventListener('contextmenu',e=>e.preventDefault());
pull.oninput=()=>{if(mode){model?.setE(pull.value/100);label();return}const v=pull.value/100;if(sel)pick(null);if(want.tilt<1&&v>.05){want.tilt=54;want.spin=lean()}setE(v)};
boom.onclick=()=>{if(mode){model?.setE(model.E>.5?0:1);label();return}if(sel)pick(null);setE(E>.5?0:1,true)};
$('#spin').onclick=e=>{spinning=!spinning;e.currentTarget.setAttribute('aria-pressed',spinning);model?.spin(spinning);go()};
$('#reset').onclick=()=>{if(mode){spinning=false;$('#spin').setAttribute('aria-pressed',false);model?.spin(false);model?.reset();model?.list?model.list():pieceList();label();return}spinning=false;$('#spin').setAttribute('aria-pressed',false);if(sel)pick(null);cam.spin%=360;setE(E,true)};
addEventListener('keydown',e=>{if(mode){if(e.key==='Escape'){model?.pick(-1);model?.list?model.list():pieceList()}return}if(e.key==='Escape'&&sel)pick(null);if(/INPUT|BUTTON|PRE/.test(e.target.tagName))return;const k={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,6],ArrowDown:[0,-6]}[e.key];if(k){want.spin+=k[0];want.tilt=clamp(want.tilt+k[1],0,82);go()}});
const ro=new ResizeObserver(go);ro.observe(stage);


/* ---------- Paste a link ---------- */
const say = (t, bad) => { note.textContent = t; note.classList.toggle('bad', !!bad); if (waiting) { $('#step').textContent = t; far(t); } };
/* The waiting screen: the step, a bar and the page's first photo. Opening another site puts it away. */
const waitBox = $('#wait'); let waiting = false, done = 0, goal = 0, creep = 0;
function far(t) {
  const n = t.match(/layer (\d+) of (\d+)/); let a = 0;
  if (/^Opening/.test(t)) a = 8; else if (/^Scrolling/.test(t)) a = 22; else if (/too heavy/.test(t)) a = 50; else if (/^Filming/.test(t)) a = 42; else if (/live drawing/.test(t)) a = 38; else if (/3D scene/.test(t)) a = 32; else if (/^Finding/.test(t)) a = 46; else if (/^Reading/.test(t)) a = 88; else if (/^Watching/.test(t)) a = 90; else if (n) a = 50 + 38 * (n[1] - 1) / n[2]; else if (/^Bringing/.test(t)) a = 94;
  if (a > done) { done = a; } goal = Math.min(98, done + (n ? 42 / n[2] : 12));
}
function wait(on, shot) {
  if (shot) { const i = $('#shot'); i.src = 'data:image/jpeg;base64,' + shot; i.hidden = false; return; }
  waiting = on; waitBox.hidden = !on; stage.classList.toggle('waiting', on); clearInterval(creep);
  if (on) { done = 2; goal = 8; $('#shot').hidden = true; $('#shot').removeAttribute('src'); $('#fill').style.transform = 'scaleX(.02)'; creep = setInterval(() => { done += (goal - done) * .03; $('#fill').style.transform = `scaleX(${done / 100})`; }, 250); }
}
const refresh = async () => { const r = await fetch('/api/sites'); stale = r.headers.get('X-Teardown') !== '7'; const old = sites; sites = (await r.json()).filter(s => !gone.has(s.id)); for (const s of old) if (!sites.some(x => x.id === s.id)) sites.push(s); };
let stale = false;
const OLD = 'An older copy of the server is still running. Close every black window, then double-click start.bat once.';
/* A site that is one big 3D scene: its flat picture says little, so go straight to the objects */
const all3d = () => site.model?.objects > 3 && parts.filter(p => !p.depth).length === 1 && parts[0].name === '3D scene';
async function go2(id, asked) { if (asked) wait(false); if (mode) leaveModel(); try { if (!await open(id)) return; say(''); history.replaceState(null, '', '#' + (mine.has(id) ? site.url.replace(/^https:\/\//, '').replace(/\/$/, '') : id)); if (all3d()) await enterModel(); } catch { say('That site could not be shown. Paste its link again.', true); } }
$('#go').onsubmit = e => { e.preventDefault(); if (matchMedia('(pointer:coarse)').matches) $('#url').blur(); /* put the phone's keyboard away */ const url = $('#url').value.trim(); url ? take(url) : $('#url').focus(); };
async function take(url, fresh = false) {
  const b = $('#go button'); if (b.disabled) return; b.disabled = true; await refresh().catch(() => { }); if (stale) { b.disabled = false; return say(OLD, true); } if (mode) leaveModel();
  b.disabled = true; stage.classList.add('busy'); if (sel) pick(null); setE(0, true); wait(true); say('Starting');
  try {
    let id, err, tell = '', job, got = {}, restarts = 0; const full = new Set(), local = /^(localhost|127\.)/.test(location.hostname);
    /* If the connection drops, come back and carry on with the same capture instead of starting again */
    for (let tries = 0; !id && !err; tries++) {
      try {
        const res = await fetch('/api/teardown', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, fresh, ...(tries ? { job: job || '', have: [...full] } : {}) }) });
        if (!res.ok) throw new Error(res.status);
        for (const f of Object.keys(got)) if (!full.has(f)) delete got[f]; // half-received files are sent again
        const rd = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
        for (;;) {
          /* The server says something every second or two. Long silence means it is gone, even if the line still looks open */
          let quiet; const { value, done } = await Promise.race([rd.read(), new Promise((_, no) => { quiet = setTimeout(() => { rd.cancel().catch(() => { }); no(new Error('silent')); }, local ? 180000 : 40000); })]).finally(() => clearTimeout(quiet)); if (done) break;
          buf += value; const lines = buf.split('\n'); buf = lines.pop();
          for (const l of lines) { const m = JSON.parse(l); if (m.job) { if (job && m.job !== job) { if (++restarts > 1) { err = 'That site keeps stopping the free server. It may still work if you run Unstack on your own computer.'; break; } got = {}; full.clear(); } job = m.job; } if (m.shot && waiting) wait(true, m.shot); if (m.say) say(m.say + '…'); if (m.note) tell = m.note; if (m.error) err = m.error; if (m.file) { if (!got[m.file]) say('Bringing it to you…'); (got[m.file] ??= []).push(m.data); if (m.end) full.add(m.file); } if (m.id) id = m.id; }
        }
        if (!id && !err) throw new Error('dropped');
      } catch (e) {
        if (id || err) break;
        if (local || tries >= 6) throw e;
        say('The connection dropped. Picking up where it stopped…'); await new Promise(r => setTimeout(r, 1200));
      }
    }
    if (id && got['site.json']) {
      for (const u of Object.values(mine.get(id) || {})) URL.revokeObjectURL(u);
      const type = { json: 'application/json', jpg: 'image/jpeg', webp: 'image/webp', bin: 'application/octet-stream' };
      mine.set(id, Object.fromEntries(Object.entries(got).map(([n, bits]) => [n, URL.createObjectURL(new Blob(bits.map(b => Uint8Array.from(atob(b), c => c.charCodeAt(0))), { type: type[n.split('.').pop()] }))])));
      sites = sites.filter(s => s.id !== id);
    }
    wait(false); if (id) { loaded.delete(id); if (gone.delete(id)) keepGone(); await refresh(); await go2(id); if (tell) say(tell); } else say(err || 'The connection dropped. Try again.', true);
  } catch { wait(false); say(/^(localhost|127\.)/.test(location.hostname) ? 'The server isn’t answering. Is it still running?' : 'The connection dropped before that site was finished. Try again. If it keeps happening, the site may be too heavy for the free server.', true); }
  wait(false); b.disabled = false; stage.classList.remove('busy');
}
const linked = (location.hash.match(/^#([^/\s]+\.[^\s]+)$/) || [])[1] || '';
await refresh();
await go2(EXAMPLES.find(e => e[0] === location.hash.slice(1))?.[0] || sites.find(s => s.id === location.hash.slice(1))?.id || 'sample');
if (stale) say(OLD, true);
/* A shared or reloaded link remembers which site it was about */
else if (linked) { $('#url').value = linked; say('Press Take apart to open this site.'); }
setTimeout(() => getAhead().catch(() => { }), 1500);
window.teardown = { get parts() { return parts; }, pick, cam, enterModel, leaveModel, get model() { return model; } };

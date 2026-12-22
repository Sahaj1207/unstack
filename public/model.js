/* The 3D burst: rebuilds a captured Three.js scene and pulls its objects apart. View only: nothing here exports the models. */
import * as THREE from 'three';
import { OrbitControls } from '/vendor/OrbitControls.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/* Used only where the site's own colours couldn't be read */
const TINTS = ['#e4572e', '#f2a541', '#f3d34a', '#6bbf59', '#2a9d8f', '#4aa3df', '#5468d4', '#a05fc9', '#e0719c', '#b98b5e', '#d9d4c7', '#7f8fa6'];

export async function openModel(host, at, onPick, onHover, progress = () => { }, room = () => [0, 0]) {
  const meta = await (await fetch(at('scene.json'))).json();
  const res = await fetch(at('scene.bin')), total = +res.headers.get('content-length') || 0, rd = res.body.getReader(), bits = [];
  let got = 0; for (;;) { const { value, done } = await rd.read(); if (done) break; bits.push(value); got += value.length; progress(got, total); }
  const buf = new Uint8Array(got); { let o = 0; for (const b of bits) { buf.set(b, o); o += b.length; } }
  const f32 = ([o, n]) => new Float32Array(buf.buffer, o, n), u32 = ([o, n]) => new Uint32Array(buf.buffer, o, n);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .01, 1e6);
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a5866', 1.5));
  const sun = new THREE.DirectionalLight('#fff6ea', 2.7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#dfe8ff', 1.5); rim.position.set(-4, 2.5, -5); scene.add(rim); // picks the edges out from behind

  const loader = new THREE.TextureLoader();
  const maps = meta.textures.map(t => { const x = loader.load(t.src, () => go()); x.flipY = t.flipY; x.colorSpace = THREE.SRGBColorSpace; if (t.wrap) x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(...t.repeat); x.offset.set(...t.offset); x.anisotropy = 4; return x; });

  /* ---------- Rebuild every object in its original place ---------- */
  const fine = a => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };
  const pieces = []; let broken = meta.broken || 0;
  for (const p of meta.pieces) {
    const xyz = f32(p.pos); if (!fine(xyz) || !fine(p.matrix)) { broken++; continue; } // one bad number would throw the camera off
    const i = pieces.length, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
    if (p.idx) g.setIndex(new THREE.BufferAttribute(u32(p.idx), 1));
    if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(f32(p.uv), 2));
    if (p.col) g.setAttribute('color', new THREE.BufferAttribute(f32(p.col), 3));
    g.computeVertexNormals(); g.computeBoundingBox();
    const guess = p.guess ?? (/Node|Shader/.test(p.material) && p.tex < 0 && !p.col && (!p.color || p.color === '#ffffff'));
    let h = 0; for (const c of (p.name || p.shape || '').replace(/[\d_.]+$/, '') || 'x') h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const mat = new THREE.MeshStandardMaterial({ color: guess ? TINTS[h % TINTS.length] : p.tex >= 0 && p.uv ? (p.color || '#ffffff') : p.color || (p.col ? '#ffffff' : '#c9c6c0'), map: p.tex >= 0 && p.uv ? maps[p.tex] : null, vertexColors: !!p.col, side: THREE.DoubleSide, transparent: p.opacity < 1, opacity: p.opacity, roughness: .7, metalness: 0, flatShading: p.flat, emissive: p.emissive || '#000000' });
    let mesh;
    if (p.inst) { const m = f32(p.inst), t = new THREE.Matrix4(), ok = []; for (let k = 0; k < p.instances; k++) { const s = m.subarray(k * 16, k * 16 + 16); if (fine(s)) ok.push(s); } if (!ok.length) { broken++; continue; } mesh = new THREE.InstancedMesh(g, mat, ok.length); ok.forEach((s, k) => mesh.setMatrixAt(k, t.fromArray(s))); mesh.computeBoundingBox(); }
    else mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.matrix.fromArray(p.matrix); mesh.userData.i = i;
    const holder = new THREE.Group(); holder.add(mesh); scene.add(holder);
    const box = (p.inst ? mesh.boundingBox : g.boundingBox).clone().applyMatrix4(mesh.matrix), dim = box.getSize(V());
    pieces.push({ ...p, i, guess, mesh, holder, mat, box, dim, centre: box.getCenter(V()), size: dim.length(), to: V(), base: p.opacity, shown: true });
  }

  /* ---------- Where everything flies to ---------- */
  let C = V(), R = 1, only = null;
  const golden = i => { const y = 1 - ((i * .618034) % 1) * 2, r = Math.sqrt(1 - y * y), t = i * 2.39996; return V(Math.cos(t) * r, Math.abs(y) * .6 + .25, Math.sin(t) * r); };
  const union = list => list.reduce((b, p) => b.union(p.box), new THREE.Box3());
  function layout() {
    const list = pieces.filter(p => only === null || p.group === only), size = b => b.getSize(V()).length() || 1;
    pieces.forEach(p => { p.shown = only === null || p.group === only; p.holder.visible = p.shown; p.to.set(0, 0, 0); p.backdrop = false; });
    /* Skies and big flat grounds would hide everything else: they stay put and don't set the size of the view */
    const sorted = list.map(p => p.size).sort((a, b) => a - b), usual = sorted[Math.floor(sorted.length * .8)] || 1, full = size(union(list));
    if (list.length > 4) for (const p of list) { const flat = Math.min(p.dim.x, p.dim.y, p.dim.z) < Math.max(p.dim.x, p.dim.y, p.dim.z) * .02; p.backdrop = p.size > usual * 3 && (p.size > full * .6 || flat && p.size > full * .07); }
    const core = list.filter(p => !p.backdrop), use = core.length ? core : list, box = union(use);
    box.getCenter(C); R = size(box);
    const groups = new Map(); for (const p of use) { const g = groups.get(p.group) || { c: V(), n: 0, box: new THREE.Box3() }; g.c.add(p.centre); g.box.union(p.box); g.n++; groups.set(p.group, g); }
    for (const p of use) {
      const g = groups.get(p.group), gc = g.c.clone().divideScalar(g.n), gs = size(g.box), many = groups.size > 1;
      const out = many ? gc.clone().sub(C).multiplyScalar(.35) : V();                 // groups drift apart a little...
      const own = p.centre.clone().sub(gc);                                            // ...and each one comes to pieces around its own middle
      if (own.length() < gs * .03) own.copy(golden(p.i)).multiplyScalar(gs * .22);
      p.to.copy(out).add(own.multiplyScalar(g.n > 1 ? .8 : 0));
      p.to.y += g.n > 1 ? gs * .2 : R * .02 + p.size * (.6 + (p.i % 4) * .5);
    }
  }

  /* ---------- Camera ---------- */
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = .08; controls.zoomToCursor = true; controls.autoRotateSpeed = 1.4;
  const aim = { target: null, pos: null }, dir = V(.55, .6, .85).normalize();
  /* The title and the buttons lie over the picture, so the scene sits in the space between them */
  const shift = () => { const w = host.clientWidth, h = host.clientHeight, [a, b] = room(); camera.setViewOffset(w, h, 0, -Math.round((a - b) / 2), w, h); }, tight = () => { const h = Math.max(1, host.clientHeight), [a, b] = room(); return h / Math.max(h * .5, h - (a + b) * .55); };
  /* Frame what's there at the current burst amount, ignoring a few far strays */
  function frameAll(now) {
    const e = ease(want), list = pieces.filter(p => p.shown && !p.backdrop), use = list.length ? list : pieces.filter(p => p.shown);
    const cut = use.length > 30 ? .05 : 0, lo = [], hi = [];
    for (const k of ['x', 'y', 'z']) { const a = use.map(p => p.box.min[k] + p.to[k] * e).sort((x, y) => x - y), b = use.map(p => p.box.max[k] + p.to[k] * e).sort((x, y) => x - y); lo.push(a[Math.floor(a.length * cut)]); hi.push(b[Math.ceil(b.length * (1 - cut)) - 1]); }
    const a = V(...lo), b = V(...hi), t = a.clone().add(b).multiplyScalar(.5), r = Math.max(a.distanceTo(b) / 2, 1e-6), half = camera.fov / 2 * Math.PI / 180;
    const d = r / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect))) * (use.length > 30 ? .88 : .97) * tight();
    camera.near = d / 2000; camera.far = d * 200; camera.updateProjectionMatrix(); R = r * 2;
    sun.target.position.copy(t); sun.position.copy(t).add(V(3, 5, 4).normalize().multiplyScalar(r * 3)); const sc = sun.shadow.camera; sc.left = sc.bottom = -r * 1.1; sc.right = sc.top = r * 1.1; sc.near = r; sc.far = r * 5; sc.updateProjectionMatrix(); sun.shadow.normalBias = r * .004;
    const from = now ? dir : camera.position.clone().sub(controls.target).normalize(), pos = t.clone().addScaledVector(from, d);
    if (now) { camera.position.copy(pos); controls.target.copy(t); controls.update(); aim.target = aim.pos = null; } else { aim.target = t; aim.pos = pos; }
  }

  /* ---------- Burst, pick, hover ---------- */
  let E = 0, want = 0, sel = -1, hov = -1, raf = 0, last = 0, alive = true;
  const look = () => pieces.forEach(p => {
    const on = sel < 0 || p.i === sel, lit = p.i === sel || (p.i === hov && sel < 0);
    p.mat.transparent = !on || p.base < 1; p.mat.opacity = on ? p.base : .07; p.mat.depthWrite = on;
    p.mat.emissive.set(lit && sel < 0 ? '#4a3208' : p.emissive || '#000000'); p.mat.needsUpdate = p.was !== on; p.was = on;
  });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hit = e => {
    const r = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
    const over = l => ray.intersectObjects(l.map(p => p.mesh), false)[0];
    const l = pieces.filter(p => p.shown && (sel < 0 || p.i === sel)), h = over(l.filter(p => !p.backdrop)) || (sel < 0 ? over(l.filter(p => p.backdrop)) : null);
    return h ? h.object.userData.i : -1;
  };
  const el = renderer.domElement; let downAt = null, tick = 0;
  el.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; aim.target = aim.pos = null; });
  el.addEventListener('pointerup', e => { if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return; const i = hit(e); if (i === sel) return; pick(i); onPick(i); });
  el.addEventListener('pointermove', e => { if (e.buttons || performance.now() - tick < 40) return; tick = performance.now(); const i = hit(e); if (i !== hov) { hov = i; look(); go(); } onHover(i, e); });
  el.addEventListener('pointerleave', () => { if (hov >= 0) { hov = -1; look(); go(); } onHover(-1); });
  el.addEventListener('wheel', () => { aim.target = aim.pos = null; }, { passive: true });
  controls.addEventListener('change', () => go());

  const place = p => p.centre.clone().addScaledVector(p.to, ease(want));
  function pick(i) {
    sel = i; hov = -1; look();
    if (i >= 0) { const p = pieces[i]; aim.target = place(p); aim.pos = aim.target.clone().addScaledVector(camera.position.clone().sub(controls.target).normalize(), p.size * 1.9 * Math.max(1, 1.15 / camera.aspect)); } else frameAll();
    go();
  }
  const ro = new ResizeObserver(() => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; shift(); go(); });
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function frame(t) {
    raf = 0; if (!alive) return;
    const dt = Math.min((t - last) / 1000 || .016, .05); last = t; let busy = controls.autoRotate; const k = calm ? 1 : 1 - Math.exp(-dt * 4.5);
    E += (want - E) * k; if (Math.abs(want - E) > .0005) busy = true; else E = want;
    for (const p of pieces) if (p.shown) p.holder.position.copy(p.to).multiplyScalar(ease(E));
    if (aim.target) { controls.target.lerp(aim.target, k); if (aim.pos) camera.position.lerp(aim.pos, k); if (controls.target.distanceTo(aim.target) + (aim.pos ? camera.position.distanceTo(aim.pos) : 0) < R * .0005) aim.target = aim.pos = null; else busy = true; }
    if (controls.update()) busy = true;
    renderer.render(scene, camera);
    if (busy) go();
  }
  const go = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };
  camera.aspect = Math.max(.2, host.clientWidth / Math.max(1, host.clientHeight)); layout(); frameAll(true); ro.observe(host); go();

  return {
    meta, pieces, broken, camera,
    get E() { return want; }, get only() { return only; },
    group: g => pieces.filter(p => p.group === g),
    setE(v) { want = clamp01(v); if (sel >= 0) pick(sel); else frameAll(); go(); },
    spin(on) { controls.autoRotate = on; go(); },
    isolate(g) { only = g; sel = -1; E = want = 0; layout(); look(); frameAll(true); go(); },
    reset() { sel = -1; look(); frameAll(true); go(); },
    pick,
    /* A picture of what is on screen now */
    shot() { camera.clearViewOffset(); renderer.render(scene, camera); const p = createImageBitmap(renderer.domElement); shift(); return p.finally(go); },
    close() { alive = false; ro.disconnect(); controls.dispose(); maps.forEach(m => m.dispose()); pieces.forEach(p => { p.mesh.geometry.dispose(); p.mat.dispose(); }); renderer.dispose(); renderer.forceContextLoss(); el.remove(); },
  };
}
const ease = e => e * e * (3 - 2 * e), clamp01 = v => Math.max(0, Math.min(1, v));

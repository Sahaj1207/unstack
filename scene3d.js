/* Reads the real 3D scene out of a Three.js website.
   Three.js announces every scene and renderer it creates to window.__THREE_DEVTOOLS__ (that's how its
   browser extension works). We listen there, then copy each visible mesh: shape, position, colour, texture. */

/* Runs before the site's own scripts */
export function hook() {
  const scenes = new Set(), t = new EventTarget();
  window.__tdScenes = scenes;
  t.addEventListener('observe', e => {
    const o = e.detail;
    if (o?.isScene) scenes.add(o);
    else if (o && typeof o.render === 'function' && o.domElement) {
      const draw = o.render;
      o.render = function (scene, camera) { if (scene?.isScene) { scenes.add(scene); window.__tdLast = { scene, camera, t: performance.now() }; } return draw.apply(this, arguments); };
    }
  });
  try { Object.defineProperty(window, '__THREE_DEVTOOLS__', { value: t, configurable: true, writable: true }); } catch { }
}

/* How many visible meshes the site has made so far (used to wait for loading to finish) */
export function census() {
  let n = 0, v = 0, solid = 0;
  for (const s of window.__tdScenes || []) s.traverseVisible?.(o => { if (o.isMesh && o.geometry?.attributes?.position) { n++; v += o.geometry.attributes.position.count; const m = [o.material].flat()[0]; if (!(m?.isShaderMaterial && (/^Plane/.test(o.geometry.type) || (o.geometry.index?.count || o.geometry.attributes.position.count) <= 6) && !Object.values(m.uniforms || {}).some(u => u?.value?.isTexture))) solid++; } });
  return { scenes: window.__tdScenes?.size || 0, meshes: n, solid, verts: v, three: !!window.__THREE__ };
}

/* Copies the scene into one binary buffer (kept on window, fetched in slices) plus a description */
export function extract({ maxVerts, maxTex, texSize }) {
  const count = s => { let n = 0; s.traverseVisible?.(o => { if (o.isMesh) n++; }); return n; };
  const all = [...(window.__tdScenes || [])].filter(s => count(s) > 0).sort((a, b) => count(b) - count(a));
  const last = window.__tdLast?.scene;
  const scene = last && count(last) >= Math.min(3, count(all[0] || last)) ? last : all[0];
  if (!scene) return null;
  scene.updateMatrixWorld(true);

  const chunks = [], pieces = [], textures = [], texIds = new Map();
  let size = 0, verts = 0, skipped = 0, broken = 0;
  const put = arr => { const off = size; chunks.push(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)); size += arr.byteLength; return [off, arr.length]; };
  const vec = (attr, n, k) => { const out = new Float32Array(n * k), g = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = attr[g[j]](i); return out; };
  const hex = c => c?.isColor ? '#' + c.getHexString() : null;

  /* Newer Three.js materials describe colour as a graph of nodes. Walk it for the first texture or plain colour. */
  const graphs = new Map();
  function graph(m) {
    if (graphs.has(m.uuid)) return graphs.get(m.uuid);
    const out = { tex: null, color: null }, seen = new Set(), q = [m.colorNode, m.emissiveNode, m.fragmentNode, m.outputNode].filter(Boolean).map(n => [n, 0]);
    while (q.length && seen.size < 600 && !(out.tex && out.color)) {
      const [n, d] = q.shift(); if (!n || typeof n !== 'object' || seen.has(n) || d > 14) continue; seen.add(n);
      const v = n.isNode ? n.value : null;
      if (!out.tex && v?.isTexture && v.image && !v.isDepthTexture && !v.isRenderTargetTexture) out.tex = v;
      if (!out.color && v?.isColor && Math.max(v.r, v.g, v.b) > .02) out.color = v;
      let keys; try { keys = Object.keys(n); } catch { continue; }
      for (const k of keys) { if (k === 'parent' || k === 'parents' || k === 'renderer') continue; let c; try { c = n[k]; } catch { continue; } if (c?.isNode) q.push([c, d + 1]); else if (Array.isArray(c) && c.length < 40) for (const x of c) if (x?.isNode) q.push([x, d + 1]); }
    }
    graphs.set(m.uuid, out); return out;
  }
  /* Compressed and raw-data textures can't be drawn on a canvas directly, so unpack them first */
  function unpack(tx) {
    const img = tx.image, level = tx.mipmaps?.[0] || img;
    if (tx.isCompressedTexture && level?.data) {
      const c = document.createElement('canvas'); c.width = level.width; c.height = level.height;
      const gl = c.getContext('webgl2', { preserveDrawingBuffer: true }); if (!gl) return null;
      for (const e of ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_etc1', 'WEBGL_compressed_texture_astc', 'EXT_texture_compression_bptc', 'WEBGL_compressed_texture_pvrtc']) gl.getExtension(e);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.compressedTexImage2D(gl.TEXTURE_2D, 0, tx.format, level.width, level.height, 0, new Uint8Array(level.data.buffer, level.data.byteOffset, level.data.byteLength));
      const bad = gl.getError(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nout vec2 u;void main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2);u=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float;in vec2 u;uniform sampler2D t;out vec4 o;void main(){o=vec4(texture(t,u).rgb,1.);}'));
      gl.linkProgram(pr); gl.useProgram(pr); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const flat = document.createElement('canvas'); flat.width = c.width; flat.height = c.height; flat.getContext('2d').drawImage(c, 0, 0);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return bad ? null : flat;
    }
    if (img.data) {
      const n = img.width * img.height, k = img.data.length / n; if (!(img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray) || k < 3) return null;
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'), id = g.createImageData(c.width, c.height);
      for (let i = 0; i < n; i++) { id.data[i * 4] = img.data[i * k]; id.data[i * 4 + 1] = img.data[i * k + 1]; id.data[i * 4 + 2] = img.data[i * k + 2]; id.data[i * 4 + 3] = 255; }
      g.putImageData(id, 0, 0); return c;
    }
    return img;
  }
  function texture(m) {
    let tx = m.map || m.emissiveMap || (m.isNodeMaterial ? graph(m).tex : null) || null;
    if (!tx && m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture && u.value.image) { tx = u.value; break; }
    if (!tx?.image || textures.length >= maxTex) return -1;
    if (texIds.has(tx.uuid)) return texIds.get(tx.uuid);
    try {
      const img = unpack(tx), w = img?.videoWidth || img?.width, h = img?.videoHeight || img?.height;
      if (!w || !h) { texIds.set(tx.uuid, -1); return -1; }
      const k = Math.min(1, texSize / Math.max(w, h)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      textures.push({ src: (w * h <= 65536 ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .88)), flipY: tx.flipY !== false, srgb: /srgb/i.test(tx.colorSpace || '') || tx.encoding === 3001, repeat: [tx.repeat?.x ?? 1, tx.repeat?.y ?? 1], offset: [tx.offset?.x ?? 0, tx.offset?.y ?? 0], wrap: tx.wrapS === 1000 });
      texIds.set(tx.uuid, textures.length - 1); return textures.length - 1;
    } catch { texIds.set(tx.uuid, -1); return -1; }
  }
  /* Name a piece by itself, or by the nearest named group above it */
  const label = o => { for (let p = o; p && p !== scene; p = p.parent) if (p.name && !/^(mesh|object|group|scene|node)?[_\s.-]*\d*$/i.test(p.name)) return p.name; return ''; };
  const top = o => { let p = o; while (p.parent && p.parent !== scene) p = p.parent; return p.uuid; };
  const groups = new Map();

  scene.traverseVisible(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || m.visible === false || (m.transparent && m.opacity < .02) || m.colorWrite === false) return;
    const g = o.geometry, pos = g.attributes.position, n = pos.count;
    if (!n || verts + n > maxVerts) { skipped++; return; }
    const xyz = vec(pos, n, 3); for (let i = 0; i < xyz.length; i++) if (!Number.isFinite(xyz[i])) { broken++; return; }
    if (!o.matrixWorld.elements.every(Number.isFinite)) { broken++; return; }
    verts += n;
    const tex = texture(m), uvA = g.attributes.uv, colA = g.attributes.color;
    let color = hex(m.color), emissive = hex(m.emissive);
    if (m.isNodeMaterial && (!color || color === '#ffffff')) { const c = graph(m).color; if (c && tex < 0) color = hex(c); }
    if (!color && m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isColor) { color = hex(u.value); break; }
    const p = {
      name: label(o), guess: tex < 0 && !colA && !!(m.isNodeMaterial || m.isShaderMaterial) && (!color || color === '#ffffff'), kind: o.isInstancedMesh ? 'Instanced mesh' : o.isSkinnedMesh ? 'Animated mesh' : 'Mesh',
      shape: (g.type || '').replace(/(Buffer)?Geometry$/, ''), material: (m.type || '').replace(/Material$/, ''),
      verts: n, tris: Math.round((g.index ? g.index.count : n) / 3), group: top(o),
      matrix: [...o.matrixWorld.elements], color, emissive: emissive !== '#000000' ? emissive : null,
      opacity: m.transparent ? m.opacity : 1, double: m.side === 2, flat: !!m.flatShading, basic: /Basic|Toon|Shader/.test(m.type || '') && tex >= 0,
      tex, pos: put(xyz),
    };
    if (g.index) p.idx = put(Uint32Array.from(g.index.array.subarray?.(0, g.index.count) ?? g.index.array));
    if (tex >= 0 && uvA) p.uv = put(vec(uvA, n, 2));
    if (colA && colA.itemSize >= 3 && m.vertexColors) p.col = put(vec(colA, n, 3));
    if (o.isInstancedMesh) { const c = Math.min(o.count, 4000); p.inst = put(new Float32Array(o.instanceMatrix.array.subarray(0, c * 16))); p.instances = c; }
    groups.set(p.group, (groups.get(p.group) || 0) + 1);
    pieces.push(p);
  });
  if (!pieces.length) return null;

  const bin = new Uint8Array(size); let at = 0; for (const c of chunks) { bin.set(c, at); at += c.length; }
  let s = ''; for (let i = 0; i < bin.length; i += 0x8000) s += String.fromCharCode.apply(null, bin.subarray(i, i + 0x8000));
  window.__tdBin = btoa(s);
  const ids = [...groups.keys()], groupNames = ids.map(id => scene.children.find(c => c.uuid === id)?.name || ''); pieces.forEach(p => p.group = ids.indexOf(p.group));
  return { pieces, textures, verts, skipped, broken, groupNames, bytes: size, b64: window.__tdBin.length, revision: window.__THREE__ || '', background: hex(scene.background) };
}

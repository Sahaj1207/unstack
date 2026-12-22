/* Vercel build: gather the static files */
import { cp, mkdir } from 'node:fs/promises';
await cp('public', 'dist', { recursive: true });
for (const name of ['sample', 'unstack', 'probe']) await cp('data/' + name, 'dist/data/' + name, { recursive: true });
await mkdir('dist/vendor', { recursive: true });
for (const [a, b] of [['three/build/three.module.js', 'three.module.js'], ['three/build/three.core.js', 'three.core.js'], ['three/examples/jsm/controls/OrbitControls.js', 'OrbitControls.js']]) await cp('node_modules/' + a, 'dist/vendor/' + b);

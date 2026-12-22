/* After npm install: get the hidden browser. Vercel brings its own small one. */
import { spawnSync } from 'node:child_process';
if (!process.env.VERCEL) process.exit(spawnSync('npx', ['playwright', 'install', 'chromium'], { stdio: 'inherit', shell: true }).status ?? 1);

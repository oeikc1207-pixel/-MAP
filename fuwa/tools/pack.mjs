// 渡す ZIP を作る: release/fuwa-room-日付.zip。同じ日に2回目なら -2 を付け、前の ZIP は消さない
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
execFileSync('node', ['tools/build.mjs'], { stdio: 'inherit' });
const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }); fs.mkdirSync('release', { recursive: true });
let name = `fuwa-room-${day}`; for (let i = 2; fs.existsSync(`release/${name}.zip`); i++) name = `fuwa-room-${day}-${i}`;
const root = path.resolve('release'), dir = path.join(root, name); fs.mkdirSync(dir);
fs.copyFileSync('dist/room.html', path.join(dir, 'index.html')); for (const f of ['README.md', 'CHANGES.md', 'package.json', 'package-lock.json']) fs.copyFileSync(f, path.join(dir, f)); for (const d of ['src', 'tools', 'assets']) fs.cpSync(d, path.join(dir, d), { recursive: true });
execFileSync('zip', ['-r', '-q', '-X', `${name}.zip`, name], { cwd: root }); fs.rmSync(dir, { recursive: true });
console.log(`release/${name}.zip`, (fs.statSync(`release/${name}.zip`).size / 1e6).toFixed(2), 'MB');

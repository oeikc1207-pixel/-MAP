// src と assets を1枚の HTML にまとめる（ダブルクリックで開ける）
import fs from 'node:fs'; import { build } from 'esbuild';
for (const [entry, page, out] of [['src/main.js', 'src/page.html', 'dist/index.html'], ['src/room/room.js', 'src/room/room.html', 'dist/room.html']]) {
if (!fs.existsSync(entry)) continue;
const r = await build({ entryPoints: [entry], bundle: true, minify: !process.argv.includes('--dev'), format: 'esm', write: false, loader: { '.bin': 'binary' }, target: 'es2022' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync(out, fs.readFileSync(page, 'utf8').replace('/*APP*/', () => js));
console.log(out, (fs.statSync(out).size / 1e6).toFixed(2), 'MB');
}

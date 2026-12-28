// src と assets を1枚の HTML にまとめる（ダブルクリックで開ける）
import fs from 'node:fs'; import { build } from 'esbuild';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: !process.argv.includes('--dev'), format: 'esm', write: false, loader: { '.bin': 'binary' }, target: 'es2022' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/index.html', fs.readFileSync('src/page.html', 'utf8').replace('/*APP*/', () => js));
console.log('dist/index.html', (fs.statSync('dist/index.html').size / 1e6).toFixed(2), 'MB');

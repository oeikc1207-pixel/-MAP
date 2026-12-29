// src と assets を1枚の HTML にまとめる（ダブルクリックで開ける）
import fs from 'node:fs'; import { build } from 'esbuild';
// 家具の一覧を作る: src/room/items/ に置いたファイルを全部集める（_ で始まる物はのぞく）
export function listItems() { const dir = 'src/room/items', f = fs.readdirSync(dir).filter(n => n.endsWith('.js') && !n.startsWith('_')).sort(), id = n => n.slice(0, -3).replace(/\W/g, '_'); fs.writeFileSync(dir + '/_list.js', `// 自動で作られるファイル。手で直さない（tools/build.mjs）\n${f.map(n => `import ${id(n)} from './${n}';`).join('\n')}\nexport default [${f.map(id).join(', ')}].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));\n`); return f; }
listItems();
console.log(await (await import('./roomlod.mjs')).roomLod());
for (const [entry, page, out] of [['src/main.js', 'src/page.html', 'dist/index.html'], ['src/room/room.js', 'src/room/room.html', 'dist/room.html']]) {
if (!fs.existsSync(entry)) continue;
const r = await build({ entryPoints: [entry], bundle: true, minify: !process.argv.includes('--dev'), format: 'esm', write: false, loader: { '.bin': 'binary' }, target: 'es2022' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync(out, fs.readFileSync(page, 'utf8').replace('/*APP*/', () => js));
console.log(out, (fs.statSync(out).size / 1e6).toFixed(2), 'MB');
}

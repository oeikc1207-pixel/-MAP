// 画像を撮る: node tools/shot.mjs 出力先 view[:枚数][:本数] ...   環境変数 SIZE=900x960 DPR=1
import { createRequire } from 'node:module'; import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, ...views] = process.argv.slice(2), [w, h] = (process.env.SIZE || '900x960').split('x').map(Number);
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await br.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +(process.env.DPR || 1) });
pg.on('console', m => /error|warn/i.test(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && console.log(m.type(), m.text().slice(0, 1500))); pg.on('pageerror', e => console.log('ERR', e.message));
await pg.goto('file://' + path.resolve('dist/index.html') + '#noauto'); await pg.waitForFunction('window.fuwa', null, { timeout: 60000 }).catch(() => {});
await pg.addStyleTag({ content: 'nav,#info,#wait{display:none}' }); if (process.env.EVAL) await pg.evaluate(process.env.EVAL);
for (const v of views) { const [n, k = 8, f = 0] = v.split(':'), t = Date.now(); const s = await pg.evaluate(([n, k, f]) => { fuwa.setView(n); fuwa.setForce(+f); return fuwa.render(+k); }, [n, k, f]); await pg.screenshot({ path: path.join(dir, `${process.env.TAG || ''}${n}.png`), timeout: 120000 }); console.log(n, JSON.stringify(s), ((Date.now() - t) / 1000).toFixed(1) + 's'); }
await br.close();

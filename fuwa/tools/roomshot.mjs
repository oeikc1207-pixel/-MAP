// 部屋の画像を撮る: node tools/roomshot.mjs 出力先 名前=時間帯,視点 ...   SIZE=900x900 PHONE=1
import { createRequire } from 'node:module'; import path from 'node:path';
const { chromium, devices } = createRequire(import.meta.url)('playwright'), [dir, ...jobs] = process.argv.slice(2), [w, h] = (process.env.SIZE || '900x900').split('x').map(Number);
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const cx = await br.newContext(process.env.PHONE ? { ...devices['Pixel 7'], defaultBrowserType: undefined } : { viewport: { width: w, height: h }, deviceScaleFactor: +(process.env.DPR || 1) }), pg = await cx.newPage();
pg.on('console', m => /error|warn/i.test(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && console.log(m.type(), m.text().slice(0, 1800))); pg.on('pageerror', e => console.log('ERR', e.stack.slice(0, 600)));
await pg.goto('file://' + path.resolve('dist/room.html') + '#noauto'); await pg.waitForFunction('window.room', null, { timeout: 60000 }).catch(() => {});
if (!process.env.PHONE) await pg.addStyleTag({ content: 'nav{display:none}' }); if (process.env.EVAL) await pg.evaluate(process.env.EVAL);
for (const j of jobs) { const [n, v] = j.split('='), [hour, view] = v.split(','); const t = Date.now(); await pg.evaluate(([hour, view]) => { room.setHour(hour); room.views[view]?.() ?? 0; room.draw(3.2); }, [hour, view]); await pg.screenshot({ path: path.join(dir, `${n}.png`), timeout: 120000 }); console.log(n, ((Date.now() - t) / 1000).toFixed(1) + 's'); }
await br.close();

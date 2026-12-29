// 画面を離れたら全部止めて、戻ったら今の時刻で再開する。真っ黒のまま固まらないようにする
// 止める理由は、いくつか重なることがある（画面が隠れた、外から止められた、大きさが0、WebGLが切れた）。全部なくなったら動く
export function makePower({ canvas, renderer, run, halt, onBack, onLost, onRestore }) {
  const why = new Set(); let lostAt = 0, timer = 0, since = 0;
  const set = (k, off) => { const was = why.size; off ? why.add(k) : why.delete(k); if (!was && why.size) { since = performance.now(); halt(); } if (was && !why.size) { onBack((performance.now() - since) / 1000); run(); } };
  const seen = () => set('hidden', document.hidden); document.addEventListener('visibilitychange', seen); addEventListener('pageshow', seen); addEventListener('pagehide', () => set('hidden', true)); document.addEventListener('freeze', () => set('hidden', true)); document.addEventListener('resume', seen);
  // 別のページに埋めこまれて、スクロールで見えなくなった時や、大きさが0になった時も止める
  const size = () => set('size', innerWidth < 2 || innerHeight < 2); addEventListener('resize', size); if (window.ResizeObserver) new ResizeObserver(size).observe(document.documentElement); if (window.IntersectionObserver) new IntersectionObserver(e => set('away', !e[e.length - 1].isIntersecting && innerWidth > 1)).observe(canvas); size();
  // スマホが裏で WebGL を取り上げることがある。戻ったら作り直し、戻らなければ1回だけ開き直す
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lostAt = performance.now(); set('lost', true); onLost(); clearTimeout(timer); const check = () => { if (!why.has('lost')) return; if (document.hidden) { timer = setTimeout(check, 2000); return; } let n = 9; try { n = +(sessionStorage.getItem('fuwa-reload') || 0); sessionStorage.setItem('fuwa-reload', n + 1); } catch { n = 9; } if (n < 2) location.reload(); }; timer = setTimeout(check, 6000); });
  canvas.addEventListener('webglcontextrestored', () => { clearTimeout(timer); onRestore(); set('lost', false); });
  // 外から: window.fuwaRoom.pause() / resume()、または postMessage('fuwa:pause') / ('fuwa:resume')
  const api = { pause: () => set('outside', true), resume: () => set('outside', false), get running() { return !why.size; }, get why() { return [...why]; } }; addEventListener('message', e => { if (e.data === 'fuwa:pause') api.pause(); if (e.data === 'fuwa:resume') api.resume(); }); window.fuwaRoom = api; void renderer; return api;
}

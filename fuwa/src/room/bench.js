// どこが重いかを、その端末で測る。右上の fps を押すと始まる。条件を1つずつ変えて、1コマの時間を比べる
export function makeBench({ el, renderer, setCase, info, onEnd }) {
  const CASES = [['ふつう', {}], ['細かさ半分', { scale: 0.5 }], ['ふちのなめらかさなし', { samples: 0 }], ['毛なし', { fur: false }], ['ふわなし', { fuwa: false }], ['部屋なし', { room: false }], ['いちばん軽い形', { far: true }], ['もう一度ふつう', {}]], WARM = 14, N = 60;
  let on = false, k = 0, n = 0, ms = [], js = [], rows = [];
  const show = t => { el.replaceChildren(); const p = document.createElement('pre'); p.textContent = t; el.append(p); el.hidden = false; }, mid = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const close = document.createElement('button'); close.textContent = '閉じる'; close.addEventListener('click', () => { el.hidden = true; });
  return { get on() { return on; }, start() { if (on) return; on = true; k = n = 0; rows = []; ms = []; js = []; setCase(CASES[0][1]); show('測ってるところ… 20秒くらい、さわらずに待ってね'); },
    // 1コマごとに呼ぶ。raw: 前のコマからの時間, cpu: 計算にかかった時間
    step(raw, cpu) { if (!on) return; if (++n > WARM) { ms.push(raw); js.push(cpu); } if (n < WARM + N && !(n > WARM + 12 && ms.reduce((a, b) => a + b, 0) > 4000)) return; const avg = ms.reduce((a, b) => a + b, 0) / ms.length; rows.push(`${CASES[k][0]}\n   ${avg.toFixed(1)}ms（${(1000 / avg).toFixed(0)}fps） 遅いコマ ${[...ms].sort((a, b) => b - a)[Math.floor(ms.length * 0.05)].toFixed(0)}ms 計算 ${mid(js).toFixed(1)}ms`); n = 0; ms = []; js = []; if (++k < CASES.length) { setCase(CASES[k][1]); return; } on = false; setCase({}); onEnd(); let gpu = ''; try { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); gpu = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; } catch { gpu = ''; } show(`測り終わったよ。この画面をスクショして送ってね\n\n${rows.join('\n')}\n\n${info()}\n${gpu}`); el.append(close); } };
}

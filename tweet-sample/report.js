import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { DAY, JST, estimatePosts } from './sample.js'

const require = createRequire(import.meta.url)
const fmt = n => Math.round(n).toLocaleString('ja-JP')
const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n)
const countBy = (items, keysOf) => {
  const map = new Map()
  for (const item of items) for (const k of new Set(keysOf(item))) map.set(k, (map.get(k) ?? 0) + 1)
  return map
}

let tokenizer
const loadTokenizer = () => tokenizer ??= new Promise((ok, ng) => {
  const dicPath = join(dirname(require.resolve('kuromoji/package.json')), 'dict')
  require('kuromoji').builder({ dicPath }).build((err, t) => (err ? ng(err) : ok(t)))
})
const SKIP = new Set(['こと', 'もの', 'ところ', '感じ', '自分', '今日', '明日', '昨日', 'the', 'and', 'you', 'for', 'that', 'this', 'with', 'amp'])

export async function countWords(posts) {
  const t = await loadTokenizer()
  return countBy(posts, p => t
    .tokenize(p.text.normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+|@\w+|&\w+;/g, ' '))
    .filter(x => x.pos === '名詞' && ['一般', '固有名詞', 'サ変接続'].includes(x.pos_detail_1))
    .map(x => x.surface_form)
    .filter(w => /^[\p{L}ー]{2,}$/u.test(w) && !SKIP.has(w)))
}

const bars = (rows, width = 24) => {
  const max = Math.max(...rows.map(r => r[1]), 1e-9)
  return rows.map(([label, v, note = '']) => `  ${label} ${'█'.repeat(Math.round(v / max * width)).padEnd(width)} ${note}`).join('\n')
}

// actual: 全件が手元にあるとき（デモとアーカイブ）だけ渡す。推定との答え合わせに使う
export async function report(user, year, months, actual) {
  const posts = months.flatMap(m => m.posts), complete = months.every(m => m.complete)
  if (!posts.length) return `@${user} の${year}年の投稿は見つからなかった`
  const { month, weekday, hour } = estimatePosts(months)
  const about = m => (months[m].complete ? '' : '約') + fmt(month[m])
  const total = month.reduce((a, b) => a + b), out = []
  const section = (title, body) => out.push('', `■ ${title}`, body)

  out.push(`@${user} の${year}年`, complete
    ? `投稿 ${fmt(total)}件（全部取れた）`
    : `投稿 約${fmt(total)}件（推定。集めたのは${fmt(posts.length)}件）` + (actual ? ` / 実際は${fmt(actual.length)}件` : ''))

  section('月別の投稿数', bars(months.map((m, i) => {
    const real = actual && !m.complete && actual.filter(p => p.time >= m.from && p.time < m.to).length
    return [`${String(i + 1).padStart(2)}月`, month[i], about(i) + (real ? `（実際 ${fmt(real)}）` : '')]
  })))
  const all = hour.reduce((a, b) => a + b)
  section('時間帯（日本時間）', bars(hour.map((n, h) => [`${String(h).padStart(2)}時`, n, `${(n / all * 100).toFixed(1)}%`])))
  section('曜日ごとの1日あたり投稿数', bars([1, 2, 3, 4, 5, 6, 0].map(d => {
    const scale = total / (months.reduce((s, m) => s + m.to - m.from, 0) / DAY) / (weekday.reduce((a, b) => a + b) / 7)
    return ['日月火水木金土'[d], weekday[d], (complete ? '' : '約') + (weekday[d] * scale).toFixed(1)]
  })))

  const base = complete ? '全投稿' : `集めた${fmt(posts.length)}件`
  const words = top(await countWords(posts), 10)
  section(`よく使う単語（${base}のうち何投稿に出たか）`, words.map(([w, n], i) => `  ${i + 1}. ${w} ${n}`).join('\n') || '  なし')
  if (actual && !complete) {
    const truth = new Set(top(await countWords(actual), 10).map(([w]) => w))
    out.push(`  → 全件で数えたトップ10と${words.filter(([w]) => truth.has(w)).length}個一致`)
  }
  const replies = countBy(posts, p => (p.reply && p.reply.toLowerCase() !== user.toLowerCase() ? [p.reply.toLowerCase()] : []))
  section(`よくリプする相手（${base}のうち）`, top(replies, 5).map(([w, n], i) => `  ${i + 1}. @${w} ${n}`).join('\n') || '  なし')

  if (complete) {
    const days = countBy(posts, p => [Math.floor((p.time + JST) / DAY)]), sorted = [...days.keys()].sort((a, b) => a - b)
    let run = 0, best = 0
    sorted.forEach((d, i) => { run = d - sorted[i - 1] === 1 ? run + 1 : 1; best = Math.max(best, run) })
    const perDay = new Map()
    for (const p of posts) { const d = Math.floor((p.time + JST) / DAY); perDay.set(d, (perDay.get(d) ?? 0) + 1) }
    const [[d, n]] = top(perDay, 1), date = new Date(d * DAY)
    section('記録', `  一番投稿した日 ${date.getUTCMonth() + 1}/${date.getUTCDate()}（${n}件）\n  最長連続 ${best}日`)
  } else {
    section('記録', '  一番投稿した日と連続日数は、全部は取れてないから出さない')
  }
  return out.join('\n')
}

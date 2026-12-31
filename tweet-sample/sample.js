// 期間をいくつかの区間に分け、各区間の新しい方から少しずつ集める。
// source(from, to, cursor) は [from, to) の投稿を新しい順に1ページ返す: { posts, next }
export const HOUR = 3600e3, DAY = 24 * HOUR
export const JST = 9 * HOUR

// 1ページ20件なので、13区間×1ページで約250件。月末の250件だけを取るより、月内の波を拾える
export const LIMIT = 250, WINDOWS = 13

export const monthRange = (year, m) => [Date.UTC(year, m, 1) - JST, Date.UTC(year, m + 1, 1) - JST]

export async function sampleRange(source, from, to, { limit = LIMIT, windows = WINDOWS } = {}) {
  const at = i => Math.floor((from + (to - from) * i / windows) / 1000) * 1000
  const wins = Array.from({ length: windows }, (_, i) => (
    { from: at(i), to: at(i + 1), posts: [], cursor: null, tried: false, done: false }))
  const seen = new Set()

  while (true) {
    const open = wins.filter(w => !w.done)
    const enough = seen.size >= limit && wins.every(w => w.tried)
    if (!open.length || enough) break
    // まだ見ていない区間、次に件数が少ない区間を優先する
    const w = open.reduce((a, b) => (rank(b) < rank(a) ? b : a))
    const page = await source(w.from, w.to, w.cursor)
    const fresh = page.posts.filter(p => p.time >= w.from && p.time < w.to && !seen.has(p.id))
    fresh.forEach(p => seen.add(p.id))
    w.posts.push(...fresh)
    w.done = !fresh.length || !page.next || page.next === w.cursor
    w.cursor = page.next
    w.tried = true
  }

  return {
    from, to,
    complete: wins.every(w => w.done),
    posts: wins.flatMap(w => w.posts),
    // seenFrom: ここから to までは取りこぼしなく見た。途中で止めた区間は、一番古い投稿の時刻
    windows: wins.map(w => ({ from: w.from, to: w.to, seenFrom: w.done ? w.from : Math.min(...w.posts.map(p => p.time)) })),
  }
}

const rank = w => (w.tried ? w.posts.length : -1)

// 投稿ペースを「区間 × 時刻」の掛け算とみなし、見た時間の長さで割って求める。
// 夜ばかり見た区間でも、多いのは時刻のせいなのか、よくつぶやく時期だからなのかを分けられる。
// 見た時間は実際の件数、見ていない時間だけこのペースで埋める。
export function estimatePosts(months) {
  const windows = months.flatMap((m, i) => m.windows.map(w => ({ ...w, month: i })))
  const cells = new Map()
  const cell = (w, time) => {
    const d = new Date(time + JST), day = d.getUTCDay(), h = d.getUTCHours(), key = [w, day, h].join()
    if (!cells.has(key)) cells.set(key, { w, day, h, count: 0, seen: 0, unseen: 0 })
    return cells.get(key)
  }
  const addHours = (w, from, to, key) => {
    for (let t = from; t < to;) {
      const next = Math.min((Math.floor(t / HOUR) + 1) * HOUR, to)
      cell(w, t)[key] += (next - t) / HOUR
      t = next
    }
  }
  const month = months.map(() => 0), hour = Array(24).fill(0)

  windows.forEach(({ from, to, seenFrom, month: m }, w) => {
    addHours(w, from, seenFrom, 'unseen')
    addHours(w, seenFrom, to, 'seen')
    for (const p of months[m].posts) {
      if (p.time < from || p.time >= to) continue
      const c = cell(w, p.time)
      month[m]++
      hour[c.h]++
      // 範囲の端を決めた投稿は、ペースの計算では数えない（数えると高く出る）
      if (seenFrom === from || p.time !== seenFrom) c.count++
    }
  })

  const list = [...cells.values()], sum = (key, n) => {
    const out = Array(n).fill(0)
    return [out, (c, v) => { out[c[key]] += v }]
  }
  let mean = list.reduce((s, c) => s + c.count, 0) / list.reduce((s, c) => s + c.seen, 0)
  let level = windows.map(() => mean), shape = Array(24).fill(1)
  // 区間ごとの差は、平均に少し寄せておく（PRIOR 件ぶん）。狭い区間のたまたまの波に振り回されない
  const PRIOR = 1
  for (let loop = 0; loop < 60; loop++) {
    const [n1, addN1] = sum('w', windows.length), [e1, addE1] = sum('w', windows.length)
    for (const c of list) { addN1(c, c.count); addE1(c, c.seen * shape[c.h]) }
    level = level.map((_, w) => (n1[w] + PRIOR) / (e1[w] + PRIOR / mean))
    mean = level.reduce((a, b) => a + b) / level.length
    const [n2, addN2] = sum('h', 24), [e2, addE2] = sum('h', 24)
    for (const c of list) { addN2(c, c.count); addE2(c, c.seen * level[c.w]) }
    shape = shape.map((_, h) => (e2[h] ? n2[h] / e2[h] : 1))
    const avg = shape.reduce((a, b) => a + b) / 24
    shape = shape.map(v => v / avg)
  }
  for (const c of list) {
    const n = c.unseen * level[c.w] * shape[c.h]
    month[windows[c.w].month] += n
    hour[c.h] += n
  }

  // 曜日: 区間どうしを同じ重みにして、時刻の影響を除いた1日あたりのペースを比べる
  const [weight, addWeight] = sum('w', windows.length)
  for (const c of list) addWeight(c, c.seen * shape[c.h])
  const [n, addN] = sum('day', 7), [e, addE] = sum('day', 7)
  for (const c of list) if (weight[c.w]) { addN(c, c.count / weight[c.w]); addE(c, c.seen * shape[c.h] / weight[c.w]) }
  return { month: month.map(Math.round), hour, weekday: n.map((v, d) => (e[d] ? v / e[d] * 24 : 0)) }
}

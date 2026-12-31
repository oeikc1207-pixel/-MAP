import { readFileSync } from 'node:fs'
import { DAY, HOUR, JST } from './sample.js'

const sleep = ms => new Promise(done => setTimeout(done, ms))

// ---- TwittrAPI ----
export function twittrapi(user, key, { base = 'https://api.twittrapi.com', wait = 1000 } = {}) {
  const stats = { calls: 0 }
  async function source(from, to, cursor) {
    const url = new URL('/search', base)
    url.search = new URLSearchParams({
      searchItem: `from:${user} since_time:${from / 1000} until_time:${to / 1000}`,
      category: 'Latest', count: '20', format: 'simple', ...(cursor && { cursor }),
    })
    for (let n = 0; ; n++) {
      const r = await fetch(url, { headers: { 'X-API-KEY': key }, signal: AbortSignal.timeout(40000) }).catch(e => e)
      if (r.ok) {
        stats.calls++
        return parse(await r.json(), user)
      }
      // 409 は混雑（課金なし）、429 は呼びすぎ。どちらも待てば通る
      const retry = r instanceof Error || r.status === 409 || r.status === 429 || r.status >= 500
      if (!retry || n >= 9) {
        const why = r instanceof Error ? r.message : `HTTP ${r.status} ${(await r.text()).slice(0, 300)}`
        throw Error(`TwittrAPIの検索に失敗: ${why}`)
      }
      const after = Number(r.headers?.get('Retry-After')) * 1000
      await sleep(after || Math.min(wait * 2 ** n, 20 * wait))
    }
  }
  return Object.assign(source, { stats })
}

function parse(body, user) {
  if (!Array.isArray(body?.data)) throw Error('TwittrAPIの応答が想定と違う: ' + JSON.stringify(body).slice(0, 300))
  const posts = body.data
    .filter(t => t.author?.username?.toLowerCase() === user.toLowerCase() && !t.retweetOf)
    .map(t => ({
      id: String(t.id), time: Date.parse(t.createdAt), text: String(t.text ?? ''),
      reply: t.replyTo?.username ?? null,
    }))
  if (posts.some(p => !p.time)) throw Error('投稿日時を読めない: ' + JSON.stringify(body.data[0]).slice(0, 300))
  return { posts, next: body.nextCursor ?? null }
}

// ---- 手元にある投稿の配列を、APIと同じ20件ずつの形で返す ----
export function memory(all) {
  const sorted = [...all].sort((a, b) => b.time - a.time)
  const stats = { calls: 0 }
  return Object.assign(async (from, to, cursor) => {
    stats.calls++
    const start = Number(cursor ?? 0)
    const hit = sorted.filter(p => p.time >= from && p.time < to)
    return { posts: hit.slice(start, start + 20), next: hit.length > start + 20 ? String(start + 20) : null }
  }, { stats })
}

// ---- X の「データのアーカイブ」に入っている tweets.js ----
export function readArchive(path) {
  const raw = readFileSync(path, 'utf8')
  return JSON.parse(raw.slice(raw.indexOf('[')))
    .map(x => x.tweet ?? x)
    .filter(t => !t.full_text.startsWith('RT @'))
    .map(t => ({ id: t.id_str, time: Date.parse(t.created_at), text: t.full_text, reply: t.in_reply_to_screen_name ?? null }))
}

// ---- 架空の多投ユーザー。乱数の種を固定し、毎回同じ結果にする ----
export function fakeUser(year, perDay = 60, seed = 1) {
  const rnd = () => { // mulberry32
    seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  const choose = list => list[Math.floor(rnd() ** 2 * list.length)] // 前にあるほど出やすい
  // 朝と昼に小さい山、夜に大きい山、深夜はほぼ寝ている
  const hours = [6, 3, 1, .3, .2, .2, .5, 2, 4, 3, 2, 3, 5, 4, 2, 2, 3, 4, 5, 6, 7, 9, 10, 9]
  const top = Math.max(...hours)
  const topics = ['ラーメン', '課題', '線形代数', '電車', '実験', '猫', 'ゲーム', '睡眠', 'レポート', 'バイト']
  const season = { 3: '桜', 6: '期末試験', 7: '花火', 9: '紅葉', 11: 'クリスマス' }
  const shapes = [w => `${w}のこと考えてた`, w => `今日の${w}、最高だった`, w => `${w}が終わらない`, w => `また${w}か`]
  const friends = ['alice_demo', 'bob_demo', 'carol_demo', 'dave_demo']
  // 週末は多め。日ごとの波と、ときどき来る「数日間つぶやきまくる期間」
  let boost = 1
  const daily = Array.from({ length: 367 }, (_, day) => {
    const weekend = [0, 6].includes(new Date(Date.UTC(year, 0, 1 + day)).getUTCDay()) ? 1.6 : 1
    if (rnd() < .08) boost = 2.2
    else if (rnd() < .3) boost = 1
    return weekend * boost * (.4 + 1.2 * rnd())
  })
  const peak = Math.max(...daily), begin = Date.UTC(year, 0, 1) - JST
  const posts = []
  for (let time = begin, id = 1; ; id++) {
    const month = new Date(time + JST).getUTCMonth()
    const rate = perDay * (1 + .6 * Math.sin(month * 1.3)) // 月ごとに投稿ペースが変わる
    time += -Math.log(1 - rnd()) * DAY / (rate * peak * top * 24 / hours.reduce((a, b) => a + b))
    if (time >= Date.UTC(year + 1, 0, 1) - JST) return posts
    if (rnd() > hours[Math.floor(((time + JST) % DAY) / HOUR)] / top * daily[Math.floor((time - begin) / DAY)] / peak) continue
    const m = new Date(time + JST).getUTCMonth()
    const topic = season[m] && rnd() < .3 ? season[m] : choose(topics)
    posts.push({ id: String(id), time: Math.floor(time / 1000) * 1000, text: choose(shapes)(topic), reply: rnd() < .4 ? choose(friends) : null })
  }
}

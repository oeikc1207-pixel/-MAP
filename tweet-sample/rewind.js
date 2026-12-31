#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { JST, monthRange, sampleRange } from './sample.js'
import { fakeUser, memory, readArchive, twittrapi } from './sources.js'
import { report } from './report.js'

const USAGE = `使い方
  node rewind.js --demo                     架空の多投ユーザーで試す（通信なし）
  node rewind.js --archive path/tweets.js   自分のXアーカイブで試す（通信なし）
  TWITTRAPI_KEY=... node rewind.js ユーザー名
オプション
  --year 2026   集計する年（省略すると今年）`

async function main() {
  const { values: opt, positionals } = parseArgs({
    allowPositionals: true,
    options: { demo: { type: 'boolean' }, archive: { type: 'string' }, year: { type: 'string' } },
  })
  const now = Date.now(), year = Number(opt.year ?? new Date(now + JST).getUTCFullYear())
  if (!Number.isInteger(year)) throw Error('--year は 2026 のように書いて')
  const user = opt.demo ? 'demo_user' : opt.archive ? 'me' : positionals[0]?.replace(/^@/, '')
  if (!user) return console.log(USAGE)
  if (!/^\w{1,15}$/.test(user)) throw Error('ユーザー名は半角英数字と _ で15文字以内')

  let source, actual, cacheFile
  if (opt.demo || opt.archive) {
    const [start] = monthRange(year, 0), [, end] = monthRange(year, 11)
    actual = (opt.demo ? fakeUser(year) : readArchive(opt.archive)).filter(p => p.time >= start && p.time < Math.min(end, opt.demo ? end : now))
    source = memory(actual)
  } else {
    if (!process.env.TWITTRAPI_KEY) throw Error('環境変数 TWITTRAPI_KEY がない\n\n' + USAGE)
    source = twittrapi(user, process.env.TWITTRAPI_KEY)
    mkdirSync(new URL('data/', import.meta.url), { recursive: true })
    cacheFile = new URL(`data/${user.toLowerCase()}-${year}.json`, import.meta.url)
  }

  // 月ごとに保存し、途中で落ちても続きから取る。まだ終わっていない月は毎回取り直す
  const cache = cacheFile && existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {}
  const ranges = Array.from({ length: 12 }, (_, m) => monthRange(year, m))
    .map(([from, to]) => [from, opt.demo ? to : Math.min(to, Math.floor(now / 1000) * 1000)])
    .filter(([from, to]) => from < to)
  const months = [], queue = [...ranges.keys()]
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let m; (m = queue.shift()) !== undefined;) {
      const [from, to] = ranges[m]
      months[m] = cache[m]?.to === to ? cache[m] : await sampleRange(source, from, to)
      cache[m] = months[m]
      if (cacheFile) {
        writeFileSync(cacheFile, JSON.stringify(cache))
        console.error(`${m + 1}月 ${months[m].posts.length}件`)
      }
    }
  }))

  console.log(await report(user, year, months, actual))
  console.log(`\n検索の呼び出し ${source.stats.calls}回`)
}

main().catch(e => { console.error(e.message); process.exitCode = 1 })

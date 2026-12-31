import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { estimatePosts, monthRange, sampleRange } from './sample.js'
import { fakeUser, memory, readArchive, twittrapi } from './sources.js'
import { countWords } from './report.js'

const sampleYear = (all, year = 2026) => Promise.all(
  Array.from({ length: 12 }, (_, m) => sampleRange(memory(all), ...monthRange(year, m))))

test('少ない人は1件も落とさず全部取る', async () => {
  const all = fakeUser(2026, 2, 7), months = await sampleYear(all) // どの月も250件未満になる量
  assert.ok(months.every(m => m.complete))
  assert.deepEqual(new Set(months.flatMap(m => m.posts.map(p => p.id))), new Set(all.map(p => p.id)))
  assert.equal(estimatePosts(months).month.reduce((a, b) => a + b), all.length)
})

test('多い人は月250件前後で止まり、重複しない', async () => {
  for (const m of await sampleYear(fakeUser(2026, 100, 8))) {
    assert.ok(m.posts.length >= 250 && m.posts.length < 270, `${m.posts.length}件`)
    assert.equal(new Set(m.posts.map(p => p.id)).size, m.posts.length)
    assert.equal(m.complete, false)
  }
})

// 区間数などを決めるときに使った乱数の種とは別の種で確かめる
test('推定は実際の件数に近い', async () => {
  let monthError = 0, yearError = 0, n = 0
  for (const seed of [11, 12, 13, 14]) for (const perDay of [40, 120]) {
    const all = fakeUser(2026, perDay, seed), { month } = estimatePosts(await sampleYear(all))
    month.forEach((v, m) => {
      const [a, b] = monthRange(2026, m), real = all.filter(p => p.time >= a && p.time < b).length
      monthError += Math.abs(v - real) / real / 12
    })
    yearError += Math.abs(month.reduce((a, b) => a + b) - all.length) / all.length
    n++
  }
  console.log(`月の平均誤差 ${(monthError / n * 100).toFixed(1)}% / 年の平均誤差 ${(yearError / n * 100).toFixed(1)}%`)
  assert.ok(monthError / n < .15)
  assert.ok(yearError / n < .08)
})

test('投稿ゼロの月があっても落ちない', async () => {
  const [from] = monthRange(2026, 5)
  const { month } = estimatePosts(await sampleYear([{ id: '1', time: from + 1000, text: 'a', reply: null }]))
  assert.deepEqual(month, [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0])
})

test('TwittrAPI: 混雑は待って再試行、ページ送り、他人の投稿とリポストは除外', async t => {
  const seen = []
  const tweet = (id, username, extra) => ({ id, createdAt: '2026-03-05T01:00:00.000Z', text: 'hi', author: { username }, ...extra })
  const server = createServer((req, res) => {
    const q = new URL(req.url, 'http://x').searchParams
    seen.push({ q, key: req.headers['x-api-key'] })
    if (seen.length === 1) return res.writeHead(409).end('busy')
    res.end(JSON.stringify(q.get('cursor')
      ? { data: [tweet('4', 'taro')], nextCursor: null }
      : { data: [tweet('1', 'Taro', { replyTo: { username: 'hanako' } }), tweet('2', 'other'), tweet('3', 'taro', { retweetOf: {} })], nextCursor: 'NEXT' }))
  }).listen(0)
  t.after(() => server.close())
  await new Promise(done => server.once('listening', done))
  const source = twittrapi('taro', 'KEY', { base: `http://127.0.0.1:${server.address().port}`, wait: 1 })
  const first = await source(1000, 2000, null)
  assert.deepEqual(first, { posts: [{ id: '1', time: Date.UTC(2026, 2, 5, 1), text: 'hi', reply: 'hanako' }], next: 'NEXT' })
  assert.deepEqual((await source(1000, 2000, first.next)).posts.map(p => p.id), ['4'])
  assert.equal(seen[0].q.get('searchItem'), 'from:taro since_time:1 until_time:2')
  assert.equal(seen[0].q.get('category'), 'Latest')
  assert.equal(seen[0].key, 'KEY')
  assert.equal(source.stats.calls, 2)
})

test('アーカイブの tweets.js を読み、リポストを除く', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'archive-')), 'tweets.js')
  const row = (id_str, full_text) => ({ tweet: { id_str, full_text, created_at: 'Thu Mar 05 01:00:00 +0000 2026', in_reply_to_screen_name: 'hanako' } })
  writeFileSync(path, 'window.YTD.tweets.part0 = ' + JSON.stringify([row('1', '課題 [終わらない]'), row('2', 'RT @a: x')]))
  assert.deepEqual(readArchive(path), [{ id: '1', time: Date.UTC(2026, 2, 5, 1), text: '課題 [終わらない]', reply: 'hanako' }])
})

test('単語は名詞だけを、1投稿につき1回数える', async () => {
  const words = await countWords([{ text: '猫が好き。ラーメンとラーメン https://example.com @foo' }, { text: 'ラーメン食べる' }])
  assert.equal(words.get('ラーメン'), 2)
  assert.ok(!words.has('好き') && !words.has('example') && !words.has('foo'))
})

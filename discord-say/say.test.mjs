import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLimiter, offeredVoices, prepare, synthWav, toWav } from './say.mjs'

test('prepare accepts a tagged line and keeps the picked model', () => {
  const line = prepare('  <happy>やったー！</happy> [laughing]  ', { model: 'flash' })
  assert.deepEqual(line, { ok: true, text: '<happy>やったー！</happy> [laughing]', model: 'flash', switchedToStereo: false })
})

test('prepare sends position tags to Waffle Stereo', () => {
  const line = prepare('<left:near><whispering>こっちだよ</whispering></left:near>', { model: 'mono' })
  assert.equal(line.model, 'stereo')
  assert.equal(line.switchedToStereo, true)
})

test('prepare rejects empty, long and adult-tag lines', () => {
  assert.equal(prepare('   ').reason, 'empty')
  assert.equal(prepare('あ'.repeat(201)).reason, 'too_long')
  assert.equal(prepare('あ'.repeat(200)).ok, true)
  assert.equal(prepare('<aroused>…</aroused>').reason, 'adult_tag')
  assert.equal(prepare('ねえ [panting]').reason, 'adult_tag')
})

test('toWav writes a header that matches the audio', () => {
  const pcm = Buffer.alloc(48_000 * 2 * 2) // one second, stereo
  const wav = toWav(pcm, { channels: 2 })
  assert.equal(wav.length, pcm.length + 44)
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.readUInt16LE(22), 2)
  assert.equal(wav.readUInt32LE(24), 48_000)
  assert.equal(wav.readUInt32LE(28), 192_000)
  assert.equal(wav.readUInt32LE(40), pcm.length)
})

test('offeredVoices hides cloned and nsfw voices unless listed', () => {
  const voices = [
    { id: 'builtin_voice_070', name: 'Chinatsu', nsfw: false },
    { id: 'builtin_voice_099', name: 'After dark', nsfw: true },
    { id: 'variant_abc', name: 'A teammate', nsfw: false },
    { id: '84a2fd34', name: 'House mascot', nsfw: false },
  ]
  assert.deepEqual(offeredVoices(voices, []).map((v) => v.name), ['Chinatsu'])
  assert.deepEqual(offeredVoices(voices, [' 84a2fd34 ']).map((v) => v.name), ['Chinatsu', 'House mascot'])
})

test('limiter enforces the wait and the daily count, and refunds', () => {
  let t = 1_000_000_000_000
  const limiter = createLimiter({ perDay: 2, cooldownMs: 10_000, now: () => t })
  assert.equal(limiter.take('a').ok, true)
  assert.deepEqual(limiter.take('a'), { ok: false, reason: 'cooldown', waitSeconds: 10 })
  assert.equal(limiter.take('b').ok, true, 'another person is not affected')
  t += 10_000
  assert.equal(limiter.take('a').ok, true)
  t += 10_000
  assert.equal(limiter.take('a').reason, 'daily_limit')
  limiter.refund('a')
  assert.equal(limiter.take('a').ok, true, 'a failed line does not count')
  t += 86_400_000
  assert.equal(limiter.take('a').ok, true, 'a new day starts from zero')
})

test('Waffle returns audio for a line', { skip: !process.env.ANIWAFFLE_API_KEY }, async () => {
  const { wav, channels } = await synthWav('<happy>こんにちは！</happy>', process.env.DEFAULT_VOICE_ID || 'builtin_voice_051', 'flash')
  assert.equal(channels, 1)
  assert.ok(wav.length > 44 + 48_000, 'at least half a second')
})

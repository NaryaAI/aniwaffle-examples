import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApiError, offeredVoices, prepare, toWav, waffle } from './say.mjs'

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

test('offeredVoices hides cloned and nsfw voices', () => {
  const voices = [
    { id: 'builtin_voice_070', name: 'Chinatsu', nsfw: false },
    { id: 'builtin_voice_099', name: 'After dark', nsfw: true },
    { id: 'variant_abc', name: 'A teammate', nsfw: false },
    { id: '84a2fd34', name: 'House mascot', nsfw: false },
  ]
  assert.deepEqual(offeredVoices(voices).map((v) => v.name), ['Chinatsu'])
})

test('HTTP errors carry status only, never raw bodies or headers', async () => {
  const api = waffle({ key: 'private', api: 'https://example.org' }, async () =>
    Response.json({ code: 'private', detail: 'private' }, { status: 403 }))
  for (const invoke of [() => api.listVoices(), () => api.synthWav('a', 'b', 'mono', '123')]) {
    await assert.rejects(invoke, (err) =>
      err instanceof ApiError && err.status === 403 && !err.stack.includes('private') && !JSON.stringify(err).includes('private'))
  }
})

test('synthesis uses interaction id for retries, preserves stereo PCM and never follows redirects', async () => {
  const pcm = Buffer.from([1, 2, 3, 4])
  const api = waffle({ api: 'https://example.org' }, async (url, opts) => {
    assert.equal(url, 'https://example.org/v1/tts')
    assert.equal(opts.headers['Idempotency-Key'], 'discord-say-123')
    assert.equal(opts.redirect, 'error')
    assert.equal(JSON.parse(opts.body).model, 'waffle:0.1-stereo-preview')
    return new Response(pcm, { headers: { 'X-Audio-Channels': '2' } })
  })
  const { wav, channels } = await api.synthWav('a', 'b', 'stereo', '123')
  assert.equal(channels, 2)
  assert.deepEqual(wav.subarray(44), pcm)
})

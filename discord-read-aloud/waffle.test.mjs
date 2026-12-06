import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { StreamType, createAudioResource } from '@discordjs/voice'
import { readableText, synth, toStereo } from './waffle.mjs'

test('readableText cleans chat for reading', () => {
  assert.equal(readableText('見て https://example.com/a?b=1 すごい'), '見て URL すごい')
  assert.equal(readableText('<:pepe:123456> やあ <a:dance:42>'), 'やあ')
  assert.equal(readableText('```js\nx()\n```'), 'コード')
  assert.equal(readableText('犯人は||ヤス||'), '犯人はネタバレ')
  assert.equal(readableText('', true), '添付ファイル')
  assert.equal(readableText(''), '')
  assert.equal(readableText('<whispering>ないしょだよ</whispering>'), '<whispering>ないしょだよ</whispering>')
})

test('readableText drops tags before cutting long text', () => {
  const long = `<happy>${'あ'.repeat(150)}</happy>`
  assert.equal(readableText(long), `${'あ'.repeat(100)}、以下略`)
})

test('toStereo duplicates each sample', () => {
  const mono = Buffer.from([1, 2, 3, 4])
  assert.deepEqual([...toStereo(mono)], [1, 2, 1, 2, 3, 4, 3, 4])
})

test('Waffle audio encodes to Opus for Discord', { skip: !process.env.ANIWAFFLE_API_KEY }, async () => {
  const pcm = await synth('<happy>こんにちは、読み上げテストです！</happy>', process.env.DEFAULT_VOICE_ID || 'builtin_voice_051')
  assert.ok(pcm.length > 48_000 * 4 * 0.5, 'at least half a second of 48 kHz stereo')
  const resource = createAudioResource(Readable.from([pcm]), { inputType: StreamType.Raw })
  await once(resource.playStream, 'readable')
  const packet = resource.read()
  assert.ok(Buffer.isBuffer(packet) && packet.length > 0, 'an Opus packet')
})

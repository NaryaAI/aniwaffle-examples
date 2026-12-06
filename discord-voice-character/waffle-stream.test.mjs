import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { StreamType, createAudioResource } from '@discordjs/voice'
import { endsSentence, openSpans, openSpeech, spokenText, toStereo } from './waffle-stream.mjs'

test('flushes only at a sentence end with every span closed', () => {
  assert.equal(openSpans('<happy>やった'), 1)
  assert.equal(openSpans('<happy><whispering>ね</whispering></happy>'), 0)
  assert.equal(openSpans('<left:near>ほら</left:near>[laughing]'), 0)
  assert.ok(endsSentence('すごい！'))
  assert.ok(endsSentence('ほんと？ '))
  assert.ok(!endsSentence('<happy>すごい！</happy'))
})

test('upmixes mono to stereo and strips tags for chat', () => {
  assert.deepEqual([...toStereo(Buffer.from([1, 2, 3, 4]))], [1, 2, 1, 2, 3, 4, 3, 4])
  assert.equal(spokenText('<happy>やった！</happy> [laughing]<whispering>ないしょ</whispering>'), 'やった！ ないしょ')
})

test('streams Waffle speech into Discord Opus', { skip: !process.env.ANIWAFFLE_API_KEY }, async () => {
  const started = Date.now()
  const speech = openSpeech({ voiceId: process.env.VOICE_ID || 'builtin_voice_051', model: process.env.ANIWAFFLE_MODEL || 'waffle:0.1-preview' })
  for (const piece of ['<happy>やっほー', '、来てくれたんだ！</happy>', '<whispering>ねえ', '、ちょっと耳かして。</whispering>']) speech.write(piece)
  speech.end()
  const resource = createAudioResource(speech.audio, { inputType: StreamType.Raw })
  await once(resource.playStream, 'readable')
  console.log(`first audio ${(await speech.firstAudio) - started} ms`)
  assert.ok(resource.read()?.length > 0, 'an Opus packet')
  let packets = 1
  for await (const _ of resource.playStream) packets++
  assert.ok(packets > 100, `at least 2 s of 20 ms packets, got ${packets}`)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { settings } from './config.mjs'
import { handle } from './interaction.mjs'
import { createLimiter } from './quota.mjs'
import { ApiError } from './say.mjs'

const env = { ANIWAFFLE_API_KEY: 'fake', DISCORD_TOKEN: 'fake', SAY_CHANNEL_ID: '123456789012345678' }
test('environment alone works and invalid configuration fails closed', () => {
  assert.equal(settings(env).quota.globalPerDay, 100)
  for (const key of [...Object.keys(env), 'QUOTA_DB']) {
    assert.throws(() => settings({ ...env, [key]: '' }), new RegExp(key))
  }
  for (const key of ['MAX_CHARS', 'LINES_PER_DAY', 'GLOBAL_LINES_PER_DAY', 'COOLDOWN_SECONDS', 'ANIWAFFLE_URL']) {
    assert.throws(() => settings({ ...env, [key]: 'invalid-private-value' }), { message: 'Invalid ' + key })
  }
})

function fixture(t) {
  const config = settings(env)
  const limiter = createLimiter({ ...config.quota, path: ':memory:', perDay: 1, cooldownMs: 0 })
  t.after(() => limiter.close())
  const messages = []
  const logs = []
  const interaction = {
    id: '123', commandName: 'say', user: { id: 'user' }, channelId: config.channel,
    isAutocomplete: () => false, isChatInputCommand: () => true,
    options: { getString: key => key === 'line' ? 'Hello' : null },
    deferReply() { this.deferred = true },
    respond: (message) => messages.push(message),
    editReply: (message) => messages.push(message),
    reply: (message) => messages.push(message),
  }
  const api = {
    async listVoices() { return [{ id: config.voice, name: 'Chinatsu' }] },
    async synthWav() { return { wav: Buffer.alloc(48), channels: 1 } },
  }
  const run = () => handle(interaction, { config, limiter, api, log: (line) => logs.push(line) })
  return { interaction, api, run, logs, messages, limiter }
}

test('off-channel commands and autocomplete never read the catalog or generate audio', async (t) => {
  const f = fixture(t)
  f.interaction.channelId = 'other'
  let calls = 0
  f.api.listVoices = () => { calls++ }
  await f.run()
  f.interaction.isAutocomplete = () => true
  await f.run()
  assert.equal(calls, 0)
  assert.deepEqual(f.messages[1], [])
  assert.equal(f.limiter.take('user', 'new').ok, true)
})

test('defer precedes catalog calls and neither logs nor replies include upstream errors', async (t) => {
  const f = fixture(t)
  let deferred = false
  f.api.listVoices = async () => { deferred = f.interaction.deferred; throw new Error('private') }
  await f.run()
  assert.equal(deferred, true)
  assert.deepEqual(f.logs, ['say.voices_failed'])
  assert.equal(f.messages.length, 1)
  assert.doesNotMatch(JSON.stringify(f.messages), /private/)
  assert.equal(f.limiter.take('user', 'new').ok, true)
})

test('known API rejections refund the member, upload failures and timeouts do not', async (t) => {
  for (const stage of ['rejection', 'upload', 'timeout']) {
    const f = fixture(t)
    if (stage === 'upload') f.interaction.editReply = () => { throw new Error('private') }
    else f.api.synthWav = async () => { throw stage === 'timeout' ? new Error('private') : new ApiError(400) }
    await f.run()
    assert.doesNotMatch(JSON.stringify([f.messages, f.logs]), /private/)
    assert.equal(f.limiter.take('user', 'next').ok, stage === 'rejection')
  }
})

test('success attaches a WAV and a second command stops before synthesis', async (t) => {
  const f = fixture(t)
  await f.run()
  assert.equal(f.messages[0].files[0].name, 'aniwaffle.wav')
  assert.deepEqual(f.messages[0].allowedMentions, { parse: [] })
  f.interaction.id = 'next'
  await f.run()
  assert.match(f.messages[1].content, /00:00 UTC/)
  assert.equal(f.messages[1].files, undefined)
})

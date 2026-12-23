// The parts of the /say bot that do not touch Discord: checking a line, calling Waffle, wrapping the audio.

export const MODELS = {
  mono: 'waffle:0.1-preview',
  flash: 'waffle:0.1-flash-preview',
  stereo: 'waffle:0.1-stereo-preview',
}

const POSITION_TAG = /<(center|left:near|left:far|right:near|right:far)>/
// A public server is not the place for the adult tags, whatever the workspace allows.
const ADULT_TAG = /<\/?aroused>|\[(panting|licking)\]/i

/**
 * Checks a line before it costs anything. Returns { ok, text, model } or { ok: false, reason }.
 * A line with position tags is sent to Waffle Stereo even if another model was picked,
 * because the other models reject those tags.
 */
export function prepare(input, { model = 'mono', maxChars = 200 } = {}) {
  const text = String(input ?? '').trim()
  if (!text) return { ok: false, reason: 'empty' }
  if ([...text].length > maxChars) return { ok: false, reason: 'too_long', maxChars }
  if (ADULT_TAG.test(text)) return { ok: false, reason: 'adult_tag' }
  const picked = POSITION_TAG.test(text) ? 'stereo' : model
  return { ok: true, text, model: picked, switchedToStereo: picked !== model }
}

/** Wraps 16-bit PCM in a WAV header so Discord shows it with a player. */
export function toWav(pcm, { channels = 1, sampleRate = 24_000 } = {}) {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * channels * 2, 28)
  header.writeUInt16LE(channels * 2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

export function offeredVoices(voices) {
  return voices.filter((v) => v.id.startsWith('builtin_') && !v.nsfw)
}

// Never put an upstream response body, request URL or credentials in an error.
export class ApiError extends Error {
  constructor(status) {
    super('Aniwaffle request failed')
    this.status = status
  }
}

export function waffle({ api, key }, request = fetch) {
  let cache
  let pending
  async function call(path, options) {
    const res = await request(api + path, {
      ...options,
      redirect: 'error',
      headers: { Authorization: `Bearer ${key}`, ...options.headers },
    })
    if (!res.ok) {
      await res.body?.cancel().catch(() => {})
      throw new ApiError(res.status)
    }
    return res
  }

  async function load() {
    const res = await call('/v1/voices', { signal: AbortSignal.timeout(2000) })
    const voices = offeredVoices((await res.json()).voices)
    cache = { voices, expires: Date.now() + 600_000 }
    return voices
  }

  return {
    listVoices() {
      if (cache?.expires > Date.now()) return cache.voices
      pending ??= load().finally(() => { pending = undefined })
      return pending
    },
    async synthWav(text, voiceId, model, interactionId) {
      const res = await call('/v1/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `discord-say-${interactionId}` },
        body: JSON.stringify({ text, voice_id: voiceId, output_format: 'pcm_24000', model: MODELS[model] }),
        signal: AbortSignal.timeout(60_000),
      })
      const pcm = Buffer.from(await res.arrayBuffer())
      const channels = res.headers.get('X-Audio-Channels') === '2' ? 2 : 1
      return { wav: toWav(pcm, { channels }), channels }
    },
  }
}

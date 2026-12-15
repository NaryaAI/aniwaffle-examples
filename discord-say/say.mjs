// The parts of the /say bot that do not touch Discord: checking a line, calling Waffle, wrapping the audio.

const API = (process.env.ANIWAFFLE_URL || 'https://aniwaffle.com').replace(/\/+$/, '')
const KEY = process.env.ANIWAFFLE_API_KEY

export const MODELS = {
  mono: 'waffle:0.1-preview',
  flash: 'waffle:0.1-flash-preview',
  stereo: 'waffle:0.1-stereo-preview',
}

const POSITION_TAG = /<(center|left:near|left:far|right:near|right:far)>/
// A public server is not the place for the adult tags, whatever the workspace allows.
const ADULT_TAG = /<\/?aroused>|\[(panting|licking)\]/i

const auth = () => ({ Authorization: `Bearer ${KEY}` })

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

/** One finished line as a WAV file. */
export async function synthWav(text, voiceId, model) {
  const res = await fetch(`${API}/v1/tts`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice_id: voiceId, output_format: 'pcm_48000', model: MODELS[model] }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const error = new Error(body.detail || body.code || `Aniwaffle ${res.status}`)
    error.code = body.code
    error.status = res.status
    throw error
  }
  const pcm = Buffer.from(await res.arrayBuffer())
  const channels = res.headers.get('X-Audio-Channels') === '2' ? 2 : 1
  return { wav: toWav(pcm, { channels }), channels, ms: Number(res.headers.get('X-Audio-Duration-Ms')) || 0 }
}

/** Wraps 16-bit PCM in a WAV header so Discord shows it with a player. */
export function toWav(pcm, { channels = 1, sampleRate = 48_000 } = {}) {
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

let voiceCache = { at: 0, list: [] }

/** The workspace's voices (built-in and cloned), cached for 10 minutes. */
export async function listVoices() {
  if (Date.now() - voiceCache.at > 600_000) {
    const res = await fetch(`${API}/v1/voices`, { headers: auth() })
    if (!res.ok) throw new Error(`Aniwaffle ${res.status}: ${await res.text()}`)
    voiceCache = { at: Date.now(), list: (await res.json()).voices }
  }
  return voiceCache.list
}

/**
 * The voices members may pick. The key's workspace can also hold voices the team cloned,
 * and those must not show up in a public server, so only built-in voices that are not
 * marked nsfw are offered, plus any ids listed in EXTRA_VOICE_IDS.
 */
export function offeredVoices(voices, extraIds = (process.env.EXTRA_VOICE_IDS || '').split(',')) {
  const extra = new Set(extraIds.map((id) => id.trim()).filter(Boolean))
  return voices.filter((v) => extra.has(v.id) || (v.id.startsWith('builtin_') && !v.nsfw))
}

/**
 * Keeps one person from spending the server's credits: a short wait between lines
 * and a daily count. Kept in memory, so a restart clears it.
 */
export function createLimiter({ perDay = 20, cooldownMs = 10_000, now = Date.now } = {}) {
  const users = new Map()
  const day = (t) => Math.floor(t / 86_400_000)
  return {
    /** Returns { ok: true } and counts the line, or { ok: false, reason, waitSeconds? }. */
    take(userId) {
      const t = now()
      let u = users.get(userId)
      if (!u || u.day !== day(t)) u = { day: day(t), count: 0, last: 0 }
      if (t - u.last < cooldownMs) {
        return { ok: false, reason: 'cooldown', waitSeconds: Math.ceil((cooldownMs - (t - u.last)) / 1000) }
      }
      if (u.count >= perDay) return { ok: false, reason: 'daily_limit', perDay }
      users.set(userId, { ...u, count: u.count + 1, last: t })
      return { ok: true, left: perDay - u.count - 1 }
    },
    /** Gives a line back when the generation failed. */
    refund(userId) {
      const u = users.get(userId)
      if (u && u.count > 0) users.set(userId, { ...u, count: u.count - 1, last: 0 })
    },
  }
}

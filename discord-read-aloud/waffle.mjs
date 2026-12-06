// Aniwaffle (Waffle TTS) calls and the text clean-up the Discord bot needs.

const API = (process.env.ANIWAFFLE_URL || 'https://aniwaffle.com').replace(/\/+$/, '')
const KEY = process.env.ANIWAFFLE_API_KEY
const MODEL = process.env.ANIWAFFLE_MODEL || undefined
const MAX_CHARS = Number(process.env.MAX_CHARS || 100)

const auth = () => ({ Authorization: `Bearer ${KEY}` })

/** Speech as 48 kHz 16-bit stereo PCM, the raw format Discord voice plays. */
export async function synth(text, voiceId) {
  const res = await fetch(`${API}/v1/tts`, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice_id: voiceId, output_format: 'pcm_48000', ...(MODEL && { model: MODEL }) }),
  })
  if (!res.ok) throw new Error(`Aniwaffle ${res.status}: ${await res.text()}`)
  const pcm = Buffer.from(await res.arrayBuffer())
  // Waffle Stereo returns two channels; Mono and Flash return one.
  return res.headers.get('X-Audio-Channels') === '2' ? pcm : toStereo(pcm)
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

/** Duplicates each 16-bit mono sample into left and right. */
export function toStereo(mono) {
  const out = Buffer.alloc(mono.length * 2)
  for (let i = 0; i + 1 < mono.length; i += 2) {
    mono.copy(out, i * 2, i, i + 2)
    mono.copy(out, i * 2 + 2, i, i + 2)
  }
  return out
}

/**
 * What to read aloud for a message. `content` should already have mentions
 * resolved to names (discord.js `message.cleanContent`). Waffle tags such as
 * `<whispering>…</whispering>` pass through, so users can direct the voice.
 */
export function readableText(content, hasAttachments = false) {
  let text = content
    .replace(/```[\s\S]*?```/g, 'コード')
    .replace(/https?:\/\/\S+/g, 'URL')
    .replace(/<a?:\w+:\d+>/g, '') // custom emoji
    .replace(/\|\|[\s\S]*?\|\|/g, 'ネタバレ')
    .trim()
  if (!text && hasAttachments) text = '添付ファイル'
  if ([...text].length > MAX_CHARS) {
    // Cutting could split a tag pair, which the API rejects, so drop tags first.
    text = [...text.replace(/<[^>]*>/g, '')].slice(0, MAX_CHARS).join('') + '、以下略'
  }
  return text
}

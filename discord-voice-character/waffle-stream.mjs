import { PassThrough } from 'node:stream'
import WebSocket from 'ws'

const wsBase = (process.env.ANIWAFFLE_URL || 'https://aniwaffle.com').replace(/^http/, 'ws')

/**
 * Opens one Waffle streaming request. Write text as your LLM produces it;
 * `audio` is 48 kHz stereo 16-bit PCM, ready for @discordjs/voice StreamType.Raw.
 */
export function openSpeech({ voiceId, model }) {
  const audio = new PassThrough()
  const ws = new WebSocket(`${wsBase}/v1/tts/stream`, {
    headers: { Authorization: `Bearer ${process.env.ANIWAFFLE_API_KEY}` },
  })
  const queue = []
  const send = (event) => ws.readyState === WebSocket.OPEN ? ws.send(JSON.stringify(event)) : queue.push(event)
  ws.once('open', () => queue.splice(0).forEach((event) => ws.send(JSON.stringify(event))))

  let markFirstAudio
  const firstAudio = new Promise((resolve) => { markFirstAudio = resolve })
  let odd = Buffer.alloc(0) // mono chunks can split a 16-bit sample
  let done = false

  ws.on('message', (data) => {
    const event = JSON.parse(data)
    if (event.event === 'audio') {
      markFirstAudio(Date.now())
      const bytes = Buffer.from(event.audio, 'base64')
      if (event.channels === 2) return audio.write(bytes)
      const mono = Buffer.concat([odd, bytes])
      const even = mono.length & ~1
      odd = mono.subarray(even)
      audio.write(toStereo(mono.subarray(0, even)))
    } else if (event.event === 'finish') {
      done = true
      audio.end()
      ws.close()
    } else if (event.event === 'error') {
      done = true
      audio.destroy(new Error(`Aniwaffle ${event.code}: ${event.detail ?? ''}`))
      ws.close()
    }
  })
  ws.on('error', (error) => { done = true; audio.destroy(error) })
  ws.on('close', () => { if (!done) audio.destroy(new Error('Aniwaffle stream closed early')) })

  send({ event: 'start', request: { voice_id: voiceId, model, output_format: 'pcm_48000', realtime: true } })

  let sent = ''
  return {
    audio,
    firstAudio,
    /** Forward an LLM delta. Generation starts at each sentence end whose tags are closed. */
    write(text) {
      if (!text) return
      sent += text
      send({ event: 'text', text })
      if (endsSentence(sent) && openSpans(sent) === 0) send({ event: 'flush' })
    },
    end() { send({ event: 'stop' }) },
    cancel() { done = true; ws.close(); audio.end() },
  }
}

export const endsSentence = (text) => /[。！？!?…♪\n]\s*$/.test(text)

/** Paired Waffle spans still open at the end of `text`; flush only at 0. */
export function openSpans(text) {
  let depth = 0
  for (const [, closing] of text.matchAll(/<(\/?)[a-z][a-z:]*>/g)) depth += closing ? -1 : 1
  return depth
}

export function toStereo(mono) {
  const stereo = Buffer.alloc(mono.length * 2)
  for (let i = 0; i < mono.length; i += 2) {
    mono.copy(stereo, i * 2, i, i + 2)
    mono.copy(stereo, i * 2 + 2, i, i + 2)
  }
  return stereo
}

/** The words without tags, for the text channel. */
export const spokenText = (text) => text.replace(/<\/?[a-z][a-z:]*>|\[[a-z]+\]/g, '').replace(/[ \t]{2,}/g, ' ').trim()

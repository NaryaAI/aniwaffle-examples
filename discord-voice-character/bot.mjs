import { readFile } from 'node:fs/promises'
import {
  AudioPlayerStatus, StreamType, VoiceConnectionStatus,
  createAudioPlayer, createAudioResource, getVoiceConnection, joinVoiceChannel,
} from '@discordjs/voice'
import { Client, Events, GatewayIntentBits } from 'discord.js'
import OpenAI from 'openai'
import { waffleTagRules } from './prompt.mjs'
import { openSpeech, spokenText } from './waffle-stream.mjs'

if (!process.env.LLM_MODEL) throw new Error('Set LLM_MODEL in .env')
const voiceId = process.env.VOICE_ID || 'builtin_voice_051'
const model = process.env.ANIWAFFLE_MODEL || 'waffle:0.1-preview'
const character = await readFile(new URL('./character.md', import.meta.url), 'utf8')
const system = `${character.trim()}\n\n${waffleTagRules({ stereo: model.includes('stereo') })}`
const llm = new OpenAI() // OPENAI_API_KEY + OPENAI_BASE_URL: any OpenAI-compatible API

const guilds = new Map() // guild id → { player, history, chain }

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
})

client.once(Events.ClientReady, () => console.log(`Logged in as ${client.user.tag}. Mention it from a voice channel.`))

client.on(Events.MessageCreate, (message) => {
  if (message.author.bot || !message.inGuild() || !message.mentions.users.has(client.user.id)) return
  const channel = message.member?.voice.channel
  if (!channel) return void message.reply('ボイスチャンネルに入ってから話しかけてね。')
  const g = join(channel)
  g.chain = g.chain.then(() => reply(message, g)).catch((error) => {
    console.error(error)
    message.react('⚠️').catch(() => {})
  })
})

function join(channel) {
  let g = guilds.get(channel.guild.id)
  if (!g) {
    // The reply streams in sentence by sentence; play silence between sentences instead of stopping.
    const player = createAudioPlayer({ behaviors: { maxMissedFrames: Infinity } })
    player.on('error', (error) => console.error(error))
    g = { player, history: [], chain: Promise.resolve() }
    guilds.set(channel.guild.id, g)
  }
  const current = getVoiceConnection(channel.guild.id)
  if (current?.joinConfig.channelId === channel.id) return g
  const connection = joinVoiceChannel({
    channelId: channel.id, guildId: channel.guild.id, adapterCreator: channel.guild.voiceAdapterCreator,
  })
  if (!current) {
    connection.subscribe(g.player)
    // ponytail: no reconnect; mention the bot again to bring it back.
    connection.on(VoiceConnectionStatus.Disconnected, () => connection.destroy())
  }
  return g
}

async function reply(message, g) {
  const started = Date.now()
  const said = message.cleanContent.replaceAll(`@${message.guild.members.me.displayName}`, '').trim()
  g.history.push({ role: 'user', content: `${message.member.displayName}: ${said}` })

  const speech = openSpeech({ voiceId, model })
  const finished = new Promise((resolve) => g.player.once(AudioPlayerStatus.Idle, resolve))
  g.player.play(createAudioResource(speech.audio, { inputType: StreamType.Raw }))

  let text = ''
  let firstToken
  try {
    const stream = await llm.chat.completions.create({
      model: process.env.LLM_MODEL,
      messages: [{ role: 'system', content: system }, ...g.history],
      stream: true,
    })
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content
      if (!delta) continue
      firstToken ??= Date.now()
      text += delta
      speech.write(delta)
    }
    speech.end()
  } catch (error) {
    g.history.pop()
    speech.cancel()
    throw error
  }

  g.history.push({ role: 'assistant', content: text })
  g.history.splice(0, g.history.length - 20)
  speech.firstAudio.then((at) => console.log(`LLM first token ${firstToken - started} ms · first audio ${at - started} ms`))
  await message.reply({ content: spokenText(text) || '…', allowedMentions: { repliedUser: false } })
  await finished
}

client.login(process.env.DISCORD_TOKEN)

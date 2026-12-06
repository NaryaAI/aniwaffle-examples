// Aniwaffle 読み上げ bot: reads a text channel aloud in a voice channel with Waffle voices.

import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js'
import {
  AudioPlayerStatus,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  getVoiceConnection,
  joinVoiceChannel,
} from '@discordjs/voice'
import { listVoices, readableText, synth } from './waffle.mjs'

const DEFAULT_VOICE = process.env.DEFAULT_VOICE_ID || 'builtin_voice_051'
const VOICES_FILE = new URL('./user-voices.json', import.meta.url)

let userVoices = {}
try {
  userVoices = JSON.parse(readFileSync(VOICES_FILE, 'utf8'))
} catch {}

/** guildId → { textChannelId, player, chain } */
const guilds = new Map()

const commands = [
  {
    name: 'join',
    description: 'Join your voice channel and read this channel aloud',
    description_localizations: { ja: 'ボイスチャンネルに参加して、このチャンネルを読み上げます' },
  },
  {
    name: 'leave',
    description: 'Stop reading and leave the voice channel',
    description_localizations: { ja: '読み上げを終了します' },
  },
  {
    name: 'voice',
    description: 'Choose the voice that reads your messages',
    description_localizations: { ja: '自分のメッセージを読み上げる声を選びます' },
    options: [{ type: 3, name: 'name', description: 'Voice', description_localizations: { ja: '声' }, required: true, autocomplete: true }],
  },
]

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
})

client.once(Events.ClientReady, async () => {
  await client.application.commands.set(commands)
  console.log(`Ready as ${client.user.tag}`)
})

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isAutocomplete()) {
      const query = interaction.options.getFocused().toLowerCase()
      const voices = await listVoices()
      const matches = voices.filter((v) => `${v.name} ${v.id}`.toLowerCase().includes(query))
      return interaction.respond(matches.slice(0, 25).map((v) => ({ name: v.name.slice(0, 100), value: v.id })))
    }
    if (!interaction.isChatInputCommand() || !interaction.inGuild()) return
    if (interaction.commandName === 'join') return await join(interaction)
    if (interaction.commandName === 'leave') {
      getVoiceConnection(interaction.guildId)?.destroy()
      guilds.delete(interaction.guildId)
      return await interaction.reply('👋')
    }
    if (interaction.commandName === 'voice') {
      const wanted = interaction.options.getString('name', true)
      const voice = (await listVoices()).find((v) => v.id === wanted || v.name === wanted)
      if (!voice) return await interaction.reply({ content: `Voice not found: ${wanted}`, flags: MessageFlags.Ephemeral })
      userVoices[interaction.user.id] = voice.id
      writeFileSync(VOICES_FILE, JSON.stringify(userVoices, null, 2))
      return await interaction.reply({ content: `🎙️ ${voice.name}`, flags: MessageFlags.Ephemeral })
    }
  } catch (error) {
    console.error(error)
    if (interaction.isRepliable() && !interaction.replied) {
      await interaction.reply({ content: `⚠️ ${error.message}`, flags: MessageFlags.Ephemeral }).catch(() => {})
    }
  }
})

async function join(interaction) {
  const channel = interaction.member.voice?.channel
  if (!channel) {
    return interaction.reply({ content: 'Join a voice channel first.', flags: MessageFlags.Ephemeral })
  }
  const guildId = interaction.guildId
  const connection = joinVoiceChannel({ channelId: channel.id, guildId, adapterCreator: interaction.guild.voiceAdapterCreator })
  let g = guilds.get(guildId)
  if (!g) {
    g = { player: createAudioPlayer(), chain: Promise.resolve() }
    guilds.set(guildId, g)
    // ponytail: no reconnect logic; if the bot is kicked or moved, run /join again.
    connection.on(VoiceConnectionStatus.Disconnected, () => {
      connection.destroy()
      guilds.delete(guildId)
    })
  }
  g.textChannelId = interaction.channelId
  connection.subscribe(g.player)
  await interaction.reply(`🔊 ${channel}`)
}

client.on(Events.MessageCreate, (message) => {
  const g = message.guildId && guilds.get(message.guildId)
  if (!g || message.author.bot || message.channelId !== g.textChannelId) return
  const text = readableText(message.cleanContent, message.attachments.size > 0)
  if (!text) return
  // Synthesize now, play in order: the next line is ready when the current one ends.
  const audio = synth(text, userVoices[message.author.id] ?? DEFAULT_VOICE)
  audio.catch(() => {})
  g.chain = g.chain
    .then(async () => {
      const pcm = await audio
      const finished = once(g.player, AudioPlayerStatus.Idle)
      g.player.play(createAudioResource(Readable.from([pcm]), { inputType: StreamType.Raw }))
      await finished
    })
    .catch((error) => {
      console.error(error)
      message.react('⚠️').catch(() => {})
    })
})

client.login(process.env.DISCORD_TOKEN)

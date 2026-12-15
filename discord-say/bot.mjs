// Aniwaffle /say bot: type a line, get it back as a voice clip in the channel.

import { AttachmentBuilder, Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js'
import { createLimiter, listVoices, offeredVoices, prepare, synthWav } from './say.mjs'

const DEFAULT_VOICE = process.env.DEFAULT_VOICE_ID || 'builtin_voice_051'
const MAX_CHARS = Number(process.env.MAX_CHARS || 200)
// Leave empty to allow /say everywhere the bot can post.
const CHANNEL_ID = process.env.SAY_CHANNEL_ID || ''
const limiter = createLimiter({
  perDay: Number(process.env.LINES_PER_DAY || 20),
  cooldownMs: Number(process.env.COOLDOWN_SECONDS || 10) * 1000,
})

const ja = (interaction) => interaction.locale === 'ja'

const commands = [
  {
    name: 'say',
    description: 'Hear a line in an Aniwaffle voice',
    description_localizations: { ja: 'セリフをAniwaffleの声で聞く' },
    options: [
      {
        type: 3,
        name: 'line',
        description: 'The line. Tags work: <happy>…</happy>, <whispering>…</whispering>, [laughing]',
        description_localizations: { ja: 'セリフ。タグも使えます：<happy>…</happy>、<whispering>…</whispering>、[laughing]' },
        required: true,
        max_length: 400,
      },
      { type: 3, name: 'voice', description: 'Voice', description_localizations: { ja: '声' }, autocomplete: true },
      {
        type: 3,
        name: 'model',
        description: 'Mono (default), Flash (fastest) or Stereo (headphones)',
        description_localizations: { ja: 'Mono（標準）、Flash（最速）、Stereo（ヘッドホン向け）' },
        choices: [
          { name: 'Mono', value: 'mono' },
          { name: 'Flash', value: 'flash' },
          { name: 'Stereo', value: 'stereo' },
        ],
      },
    ],
  },
]

const client = new Client({ intents: [GatewayIntentBits.Guilds] })

client.once(Events.ClientReady, async () => {
  await client.application.commands.set(commands)
  console.log(`Ready as ${client.user.tag}`)
})

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isAutocomplete()) {
      const query = interaction.options.getFocused().toLowerCase()
      const voices = offeredVoices(await listVoices())
      const matches = voices.filter((v) => `${v.name} ${v.id}`.toLowerCase().includes(query))
      return await interaction.respond(matches.slice(0, 25).map((v) => ({ name: v.name.slice(0, 100), value: v.id })))
    }
    if (!interaction.isChatInputCommand() || interaction.commandName !== 'say') return
    await say(interaction)
  } catch (error) {
    console.error(error)
    const content = `⚠️ ${error.message}`
    if (interaction.isRepliable()) {
      await (interaction.deferred || interaction.replied
        ? interaction.editReply({ content })
        : interaction.reply({ content, flags: MessageFlags.Ephemeral })
      ).catch(() => {})
    }
  }
})

async function say(interaction) {
  const tell = (en, jp) => interaction.reply({ content: ja(interaction) ? jp : en, flags: MessageFlags.Ephemeral })

  if (CHANNEL_ID && interaction.channelId !== CHANNEL_ID) {
    return tell(`Try it in <#${CHANNEL_ID}>.`, `<#${CHANNEL_ID}> で試してください。`)
  }
  const line = prepare(interaction.options.getString('line', true), {
    model: interaction.options.getString('model') || 'mono',
    maxChars: MAX_CHARS,
  })
  if (!line.ok) {
    if (line.reason === 'too_long') {
      return tell(`Keep it under ${MAX_CHARS} characters.`, `${MAX_CHARS}文字以内でお願いします。`)
    }
    if (line.reason === 'adult_tag') {
      return tell('That tag is not available in this server.', 'そのタグはこのサーバーでは使えません。')
    }
    return tell('Type a line to hear it.', 'セリフを入力してください。')
  }

  const wanted = interaction.options.getString('voice') || DEFAULT_VOICE
  const voice = offeredVoices(await listVoices()).find((v) => v.id === wanted || v.name === wanted)
  if (!voice) return tell(`Voice not found: ${wanted}`, `声が見つかりません：${wanted}`)

  const turn = limiter.take(interaction.user.id)
  if (!turn.ok) {
    return turn.reason === 'cooldown'
      ? tell(`One moment. Try again in ${turn.waitSeconds}s.`, `少し待ってね。あと${turn.waitSeconds}秒で試せます。`)
      : tell(`That's ${turn.perDay} lines for today. Come back tomorrow!`, `今日は${turn.perDay}回まで。また明日！`)
  }

  await interaction.deferReply()
  try {
    const { wav, channels } = await synthWav(line.text, voice.id, line.model)
    const label = `${voice.name} · ${line.model[0].toUpperCase()}${line.model.slice(1)}${channels === 2 ? ' 🎧' : ''}`
    await interaction.editReply({
      // The line goes back in a code block so anyone can copy it, tags included.
      content: `🎙️ ${label}\n\`\`\`\n${line.text.replaceAll('```', "'''")}\n\`\`\``,
      files: [new AttachmentBuilder(wav, { name: 'aniwaffle.wav' })],
      allowedMentions: { parse: [] },
    })
  } catch (error) {
    limiter.refund(interaction.user.id)
    throw error
  }
}

client.login(process.env.DISCORD_TOKEN)

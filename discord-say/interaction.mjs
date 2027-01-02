import { AttachmentBuilder, MessageFlags } from 'discord.js'
import { ApiError, prepare } from './say.mjs'

export async function handle(interaction, { config, limiter, api, log = console.error }) {
  if (interaction.commandName !== 'say') return
  const localize = (en, jp) => interaction.locale === 'ja' ? jp : en
  const tell = (en, jp) => {
    const message = { content: localize(en, jp), allowedMentions: { parse: [] } }
    if (interaction.deferred || interaction.replied) return interaction.editReply(message)
    return interaction.reply({ ...message, flags: MessageFlags.Ephemeral })
  }

  let stage = 'input'
  try {
    if (interaction.channelId !== config.channel) {
      if (interaction.isAutocomplete()) return await interaction.respond([])
      if (interaction.isChatInputCommand()) {
        await tell('Use /say in the designated channel.', '指定のチャンネルで /say を使ってください。')
      }
      return
    }
    if (interaction.isAutocomplete()) {
      stage = 'autocomplete'
      const query = interaction.options.getFocused().toLowerCase()
      const voices = await api.listVoices()
      const matches = voices.filter((v) => `${v.name} ${v.id}`.toLowerCase().includes(query))
      return await interaction.respond(matches.slice(0, 25).map((v) => ({ name: v.name.slice(0, 100), value: v.id })))
    }
    if (!interaction.isChatInputCommand()) return

    const line = prepare(interaction.options.getString('line', true), {
      model: interaction.options.getString('model') || 'mono',
      maxChars: config.maxChars,
    })
    if (!line.ok) {
      if (line.reason === 'too_long') {
        return await tell(`Use at most ${config.maxChars} characters.`, `${config.maxChars}文字以内でお願いします。`)
      }
      if (line.reason === 'adult_tag') {
        return await tell('That tag is unavailable.', 'そのタグはこのサーバーでは使えません。')
      }
      return await tell('Type a line to hear it.', 'セリフを入力してください。')
    }

    stage = 'acknowledge'
    await interaction.deferReply()
    stage = 'voices'
    const wanted = interaction.options.getString('voice') || config.voice
    const voice = (await api.listVoices()).find((v) => v.id === wanted || v.name === wanted)
    if (!voice) return await tell('Choose a voice from the list.', 'リストから声を選んでください。')

    stage = 'quota'
    const turn = limiter.take(interaction.user.id, interaction.id)
    if (!turn.ok) {
      if (turn.reason === 'duplicate') return
      if (turn.reason === 'cooldown') return await tell(`Try again in ${turn.waitSeconds}s.`, `あと${turn.waitSeconds}秒で試せます。`)
      if (turn.reason === 'global_limit') {
        log('say.global_limit')
        return await tell('The bot has reached its daily limit. Try after 00:00 UTC.', '本日の全体の上限に達しました。UTC 0時にリセットされます。')
      }
      return await tell(`You've used your ${turn.perDay} lines. Try after 00:00 UTC.`, `本日の${turn.perDay}回分を使い切りました。UTC 0時にリセットされます。`)
    }

    stage = 'synthesis'
    const { wav, channels } = await api.synthWav(line.text, voice.id, line.model, interaction.id)
    stage = 'upload'
    const label = `${voice.name} · ${line.model === 'asmr' ? 'ASMR' : line.model[0].toUpperCase() + line.model.slice(1)}${channels === 2 ? ' 🎧' : ''}`
    const fence = '```'
    await interaction.editReply({
      content: `🎙️ ${label}\n${fence}\n${line.text.replaceAll(fence, "'''")}\n${fence}`,
      files: [new AttachmentBuilder(wav, { name: 'aniwaffle.wav' })],
      allowedMentions: { parse: [] },
    })
    console.log('say.delivered')
  } catch (error) {
    const status = error instanceof ApiError && Number.isInteger(error.status) ? error.status : undefined
    log(`say.${stage}_failed${status ? ' http=' + status : ''}`)
    if (stage === 'synthesis' && status >= 400 && status < 500) {
      try { limiter.refund(interaction.id) } catch { log('say.refund_failed') }
    }
    try {
      if (interaction.isAutocomplete()) await interaction.respond([])
      else await tell('Could not send a clip. Please try again later.', '音声を送信できませんでした。しばらくしてからお試しください。')
    } catch {
      log('say.reply_failed')
    }
  }
}

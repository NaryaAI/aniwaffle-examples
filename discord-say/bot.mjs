import { Client, Events, GatewayIntentBits } from 'discord.js'
import { command } from './command.mjs'
import { settings } from './config.mjs'
import { handle } from './interaction.mjs'
import { createLimiter } from './quota.mjs'
import { waffle } from './say.mjs'

// Errors from Discord can include webhook URLs, interaction tokens and bodies.
// Log only fixed event names. Fatal failures must restart the worker.
function fatal(event) {
  console.error(event)
  process.exit(1)
}
process.on('uncaughtException', () => fatal('say.uncaught_exception'))
process.on('unhandledRejection', () => fatal('say.unhandled_rejection'))

let config
try {
  config = settings(process.env)
} catch (error) {
  // settings() names the invalid variable without including its value.
  fatal(error.message)
}

let limiter
try {
  limiter = createLimiter(config.quota)
} catch {
  fatal('say.quota_database_unavailable')
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] })
const api = waffle(config)
client.on(Events.Error, () => console.error('say.discord_error'))
client.on(Events.ShardError, () => console.error('say.shard_error'))
client.on(Events.Invalidated, () => fatal('say.session_invalidated'))
client.once(Events.ClientReady, async () => {
  try {
    // Upsert only /say. Keep any unrelated application commands intact.
    await client.application.commands.create(command)
    console.log('say.ready')
  } catch {
    fatal('say.command_registration_failed')
  }
})
client.on(Events.InteractionCreate, (interaction) => handle(interaction, { config, limiter, api }))

try {
  if (!(await api.listVoices()).some((voice) => voice.id === config.voice)) {
    fatal('say.default_voice_unavailable')
  }
} catch {
  fatal('say.voice_catalog_unavailable')
}
await client.login(config.token).catch(() => fatal('say.discord_login_failed'))

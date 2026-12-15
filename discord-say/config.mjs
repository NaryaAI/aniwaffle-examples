function integer(env, name, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const raw = env[name] ?? String(fallback)
  const value = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`Invalid ${name}`)
  }
  return value
}

export function settings(env) {
  for (const key of ['DISCORD_TOKEN', 'ANIWAFFLE_API_KEY', 'SAY_CHANNEL_ID']) {
    if (!env[key]?.trim()) throw new Error(`Missing ${key}`)
  }
  if (!/^\d{17,20}$/.test(env.SAY_CHANNEL_ID)) throw new Error('Invalid SAY_CHANNEL_ID')
  const api = (env.ANIWAFFLE_URL || 'https://aniwaffle.com').replace(/\/+$/, '')
  if (!['https://aniwaffle.com', 'https://jp.aniwaffle.com'].includes(api)) throw new Error('Invalid ANIWAFFLE_URL')
  const path = env.QUOTA_DB ?? './say.sqlite'
  if (!path.trim() || path === ':memory:' || path.startsWith('file:')) throw new Error('Invalid QUOTA_DB')
  return {
    api,
    token: env.DISCORD_TOKEN.trim(),
    key: env.ANIWAFFLE_API_KEY.trim(),
    channel: env.SAY_CHANNEL_ID,
    voice: env.DEFAULT_VOICE_ID || 'builtin_voice_070',
    maxChars: integer(env, 'MAX_CHARS', 200, 1, 200),
    quota: {
      path,
      perDay: integer(env, 'LINES_PER_DAY', 20),
      globalPerDay: integer(env, 'GLOBAL_LINES_PER_DAY', 100),
      cooldownMs: integer(env, 'COOLDOWN_SECONDS', 10, 0, 86_400) * 1000,
    },
  }
}

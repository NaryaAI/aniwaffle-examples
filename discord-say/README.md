# Run the Discord `/say` bot

This bot listens for one slash command in one text channel. It sends the line to [Aniwaffle](https://aniwaffle.com?utm_source=github&utm_medium=referral&utm_campaign=integration-discord-say-en), wraps the returned 48 kHz PCM in a WAV file, and posts it with the text. Only the operator needs an API key.

## 1. Prepare Discord

1. Create a dedicated application in the [Discord Developer Portal](https://discord.com/developers/applications). On **Bot**, generate a token and save it privately. Leave privileged intents off.
2. Under **Installation**, enable **Guild Install** with the `bot` and `applications.commands` scopes. Grant **View Channel**, **Send Messages**, and **Attach Files**. Use the install link to add the bot to your server.
3. In Discord, enable **User Settings → Advanced → Developer Mode**. Right-click the target text channel and select **Copy Channel ID**. Check that channel overrides allow the three bot permissions.
4. Create a dedicated [Aniwaffle API key](https://aniwaffle.com/app/keys?utm_source=github&utm_medium=referral&utm_campaign=integration-discord-say-en). The selected workspace pays for clips.

## 2. Choose one host

Run a single copy per Discord token. Stop any local copy before starting a hosted worker.

### Local

Use Node.js 24 LTS (minimum 22.13 for built-in SQLite). From the repository root, run

```sh
cd discord-say
npm ci --ignore-scripts
cp .env.example .env
```

Fill in the three required values below in `.env`, then run `npm start`. You can also inject all values through the environment and omit the file. Keep tokens, local databases and logs out of Git. Rotate credentials immediately if published.

### Render

Use the [Blueprint](../render.yaml) or create a single **Background Worker** on a paid plan. Select the reviewed `main` branch, set the root to `discord-say`, build with `npm ci --ignore-scripts`, and start with `npm start`. Set Node.js 24 and enter the required values in the worker's Environment settings. Keep PR previews off and deploy reviewed changes manually.

Mount a persistent disk at `/var/data` and set `QUOTA_DB=/var/data/say.sqlite`. A disk keeps counters through redeploys and makes Render stop the old worker before starting its replacement.

## 3. Send a line

Wait for `say.ready` in the log, then try this in your channel.

```text
/say line: <happy>Welcome to the booth!</happy>
```

Choose a voice with autocomplete or leave it blank for Chinatsu. Only built-in voices without the mature flag are offered. Position tags select Stereo automatically. See [performance tags](https://aniwaffle.com/docs/emotion-tags?utm_source=github&utm_medium=referral&utm_campaign=integration-discord-say-en). The original text is public in the channel, so leave out sensitive information.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DISCORD_TOKEN` | Required | Private Discord bot token |
| `ANIWAFFLE_API_KEY` | Required | Private workspace key |
| `SAY_CHANNEL_ID` | Required | Numeric Discord channel ID |
| `DEFAULT_VOICE_ID` | `builtin_voice_070` | Built-in voice used when `voice` is blank |
| `ANIWAFFLE_URL` | `https://aniwaffle.com` | Also accepts `https://jp.aniwaffle.com` |
| `MAX_CHARS` | 200 | Characters per line, from 1 to 200 including tags |
| `LINES_PER_DAY` | 20 | Daily lines per Discord user |
| `GLOBAL_LINES_PER_DAY` | 100 | Daily synthesis attempts across all users |
| `COOLDOWN_SECONDS` | 10 | Seconds between lines per member, from 0 to 86400 |
| `QUOTA_DB` | `./say.sqlite` | SQLite file in an existing writable directory |

Limits reset at midnight UTC. Cooldowns continue across midnight. Every outgoing synthesis attempt consumes one shared slot. An explicit HTTP 4xx rejection restores the member's slot. Timeouts and failed Discord uploads still count because generation may have completed. This limits requests, and actual charges vary with usage.

The database stores Discord user IDs, interaction IDs, timestamps and rejection flags. It never stores the text or audio. Old rows are pruned on the next attempt once daily limits and cooldowns no longer need them.

## Troubleshooting

- **Command missing** — Check the installation scopes, the channel's application command permissions and the `say.ready` log.
- **No voice clip** — Check the API key, workspace balance and Attach Files permission. Shorten long stereo lines if the file is too large.
- **Worker exits** — Check the named setting or the writable database path. Logs use fixed event names and HTTP status codes to keep upstream errors private.

Run `npm test` in this directory for the offline test suite.

# Discord /say

Type a line in Discord and get it back as a voice clip, in a [Waffle](https://aniwaffle.com) voice.

```
/say line:<whispering>ないしょだよ</whispering> voice:茉希
```

The bot replies in the channel with a playable audio file and the line in a code block, so anyone can copy it, tags included. Nobody needs to be in a voice channel, and members do not need their own Aniwaffle account: the server's key pays for the clips.

- **Tags work as written:** `<happy>…</happy>`, `<whispering>…</whispering>`, `[laughing]`. See [Emotion tags](https://aniwaffle.com/docs/emotion-tags).
- **Stereo:** pick `model: Stereo`, or just write a position tag such as `<left:near>…</left:near>` and the bot switches to Waffle Stereo for that line. The reply is marked 🎧.
- **Limits:** a longest line, a short wait between lines and a daily count per person, so one member cannot spend the server's credits.

## 日本語

Discord でセリフを入力すると、Waffle の声の音声クリップが返ってくる bot です。チャンネルにそのまま再生できる音声ファイルと、コピーしやすいようにコードブロックに入ったセリフ（タグ付き）が投稿されます。ボイスチャンネルに入る必要はありません。音声はサーバー側の API キーで生成するので、メンバーは Aniwaffle のアカウントがなくても試せます。

- タグはそのまま使えます：`<happy>…</happy>`、`<whispering>…</whispering>`、`[laughing]`
- `model: Stereo` を選ぶか、`<left:near>…</left:near>` のような位置タグを書くと、Waffle Stereo で立体音響になります（ヘッドホン推奨）。
- 1 回の文字数、連続実行の間隔、1 日の回数に上限があります。

## Run it

Node.js 20.6 or later.

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create an application. On **Bot**, select **Reset Token** and copy the token. No privileged intents are needed.
2. Invite the bot with this URL, replacing `APP_ID` with the Application ID from **General Information**:

   ```
   https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot+applications.commands&permissions=34816
   ```

   It asks for: send messages and attach files.
3. Create an Aniwaffle key in [API keys](https://aniwaffle.com/app/keys).
4. Start it:

   ```bash
   npm install
   cp .env.example .env   # Discord token and Aniwaffle key
   npm start
   ```

## Settings (.env)

| Variable | Default | What it does |
| --- | --- | --- |
| `DISCORD_TOKEN` | | The bot token |
| `ANIWAFFLE_API_KEY` | | The Aniwaffle key that pays for the clips |
| `ANIWAFFLE_URL` | `https://aniwaffle.com` | In Japan, `https://jp.aniwaffle.com` |
| `DEFAULT_VOICE_ID` | `builtin_voice_051` | The voice when `voice` is left out |
| `SAY_CHANNEL_ID` | everywhere | Only answer `/say` in this channel |
| `EXTRA_VOICE_IDS` | none | Comma-separated voice IDs to offer besides the built-in ones |
| `MAX_CHARS` | `200` | Longest line |
| `LINES_PER_DAY` | `20` | Lines per person per day |
| `COOLDOWN_SECONDS` | `10` | Wait per person between lines |

Each clip uses Aniwaffle credits for the characters in the line. The daily count is kept in memory, so restarting the bot resets it.

## How it works

- **`say.mjs`** checks the line (`prepare`), calls `POST /v1/tts` with `pcm_48000`, and wraps the PCM in a WAV header (`toWav`), using the `X-Audio-Channels` response header to tell mono from stereo. `createLimiter` holds the per-person wait and daily count.
- **`bot.mjs`** registers `/say`, with voice autocomplete from `GET /v1/voices`, and posts the clip. It only needs the `Guilds` intent because it never reads messages.
- Only built-in voices that are not marked `nsfw` are offered. The key's workspace may also hold voices your team cloned, and members of a public server should not be able to pick those; list any you do want in `EXTRA_VOICE_IDS`.
- The adult-only tags are refused before any request is made, since the clip is posted in a shared channel.

## What a production bot adds

A daily count that survives a restart, a per-server budget, and an MP3 or AAC upload for long lines (a 20 second stereo WAV is about 4 MB).

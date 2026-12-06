# Discord voice character

Your AI character, talking in a Discord voice channel with a [Waffle](https://aniwaffle.com) voice.

Mention the bot from inside a voice channel. It joins, your LLM writes the reply with Waffle performance tags, and the reply is spoken sentence by sentence while the LLM is still writing. The words also appear as a reply in the text channel.

```
@まき やっほー、今日なにしてた？
```

## 日本語

ボイスチャンネルに入った状態で bot にメンションすると、bot が参加して、LLM の返事を Waffle の声で話します。LLM が書き終わるのを待たず、一文ずつ話し始めます。LLM は Waffle のタグ（`<happy>`、`<whispering>`、`[laughing]` など）を自分で書くので、セリフが「読み上げ」ではなく「演技」になります。`ANIWAFFLE_MODEL=waffle:0.1-stereo-preview` にすると、左右の耳元でささやくような立体音響になります（ヘッドホン推奨）。

自分の bot に組み込むときは `waffle-stream.mjs`（LLM の出力 → Waffle ストリーミング → Discord）と `prompt.mjs`（タグの書き方を LLM に教えるプロンプト）をそのまま使えます。

## Run it

Node.js 20.6 or later.

1. In the [Discord Developer Portal](https://discord.com/developers/applications), create an application. On **Bot**, select **Reset Token**, copy the token, and turn on **Message Content Intent**.
2. Invite the bot with this URL, replacing `APP_ID` with the Application ID from **General Information**:

   ```
   https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot&permissions=3214400
   ```

   It asks for: view channels, send messages, read message history, add reactions, connect and speak.
3. Create an Aniwaffle key in [API keys](https://aniwaffle.com/app/keys), and get a key for any OpenAI-compatible LLM API.
4. Start it:

   ```bash
   npm install
   cp .env.example .env   # Discord token, Aniwaffle key, LLM key and model
   npm start
   ```

Edit `character.md` to change who the character is. Pick a voice with `VOICE_ID` (built-in or one you cloned, from `GET /v1/voices`). To make it leave, disconnect it from the voice channel in Discord.

## How it works

```
mention → LLM (stream) ──text deltas──▶ Waffle /v1/tts/stream ──PCM──▶ Discord voice
                         flush at each      realtime, pcm_48000         StreamType.Raw
                         finished sentence
```

- **`waffle-stream.mjs`** opens one WebSocket per reply before the LLM starts, so the connection is ready when the first words arrive. It forwards every LLM delta as a `text` event and sends `flush` at each sentence end whose tags are closed, so speech starts after the first sentence instead of the whole reply. Mono audio is upmixed to the 48 kHz stereo Discord expects; Waffle Stereo passes through as real stereo.
- **`prompt.mjs`** teaches the LLM the Waffle tags and asks it to close every tag before a sentence ends, so each sentence can be spoken as soon as it is written.
- **`bot.mjs`** creates the audio player with `maxMissedFrames: Infinity`. A streamed reply has gaps while the LLM writes the next sentence; with the default (5 frames, 100 ms) the player stops at the first gap.

Every request on the streaming endpoint uses [realtime priority](https://aniwaffle.com/docs/models#realtime). In Japan, set `ANIWAFFLE_URL=https://jp.aniwaffle.com`. For the shortest wait, use `waffle:0.1-flash-preview`.

## What a production bot adds

Voice input (this example listens to text mentions only), interrupting the character when someone talks over it, per-server memory that survives a restart, and reconnecting after a dropped voice connection.

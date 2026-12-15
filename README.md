# Aniwaffle examples

Runnable examples for [Aniwaffle](https://aniwaffle.com), the Waffle TTS API for expressive anime-style character voices. Each folder runs on its own.

[Aniwaffle](https://aniwaffle.com)（Waffle TTS）のサンプル集です。フォルダごとに単体で動きます。

| Example | What it shows |
| --- | --- |
| [`discord-voice-character`](discord-voice-character) | Your AI character talking in a Discord voice channel. The LLM writes its reply with Waffle performance tags, and the reply streams into the channel sentence by sentence. |
| [`discord-read-aloud`](discord-read-aloud) | A Discord 読み上げ bot: reads a text channel aloud in a voice channel, with a voice per member. |
| [`discord-say`](discord-say) | A `/say` slash command: type a line, tags included, and get it back as a voice clip in the channel. No voice channel needed. |

## Run one

```bash
cd discord-voice-character
npm install
cp .env.example .env   # fill in your keys
npm start
```

Create an API key in [API keys](https://aniwaffle.com/app/keys). Aniwaffle is in early access, so new accounts need an invitation: request one on [aniwaffle.com](https://aniwaffle.com). See the [docs](https://aniwaffle.com/docs) for the API.

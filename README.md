# Discord `/say` with Aniwaffle

Turn a line of text into a voice clip right inside Discord. Pick a character voice, add an expression, and press Enter. The bot posts a playable WAV and the original line in the same text channel.

```text
/say line: <happy>やった！一番乗りだ！</happy>
/say line: <whispering>Keep this between us.</whispering>
/say line: <left:near>こっちだよ。</left:near>
```

The last example switches to stereo automatically. Try it with headphones.

**[Set up your bot](discord-say/README.md)** · [Get an Aniwaffle key](https://aniwaffle.com/app/keys?utm_source=github&utm_medium=referral&utm_campaign=integration-discord-say-en) · [Browse performance tags](https://aniwaffle.com/docs/emotion-tags?utm_source=github&utm_medium=referral&utm_campaign=integration-discord-say-en)

## Using the command

In the configured channel, type `/say` and select the command. Fill in `line`. The other two fields are optional.

| Field | What to enter |
| --- | --- |
| `line` | Up to 200 characters, including tags. Everyone in the channel can see this text. |
| `voice` | Type to search built-in voices. Leave blank for Chinatsu (千夏) by default. |
| `model` | Mono for everyday speech, Flash for speed, or Stereo for spatial audio. |

Members can listen without joining a voice channel or creating an Aniwaffle account. The bot owner's workspace pays for synthesis. The default limits are 20 lines per member a day, 10 seconds between lines, and 100 synthesis attempts a day across the bot.

## 日本語

指定のテキストチャンネルで `/say` を選び、`line` にセリフを入力すると、音声と元のセリフが投稿されます。`voice` で声を検索でき、省略時は千夏の声で読み上げます。`<left:near>` などの位置タグを使うと、自動でステレオに切り替わります。

メンバーはボイスチャンネルへの参加もアカウント登録も不要です。音声生成の料金はボットを運用するワークスペースに請求されます。[導入手順](discord-say/README.md) · [感情タグ](https://aniwaffle.com/docs/ja/emotion-tags?utm_source=github&utm_medium=referral&utm_campaign=integration-discord-say-ja)

## More examples

[Try Nagi in AIAvatarKit](aiavatarkit-nagi/README.md). Map face cues to voice styles with Python. Includes a Japanese guide and a test that works without an API key.

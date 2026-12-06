# Aniwaffle 読み上げ bot

Discord のテキストチャンネルを、[Aniwaffle](https://aniwaffle.com)（Waffle TTS）の声でボイスチャンネルに読み上げる bot です。自分のサーバーで動かし、Aniwaffle の API キーは自分のものを使います。

- 人ごとに声を選べます（`/voice`）。ワークスペースでクローンした声も使えます。
- メッセージに Waffle のタグを書くと、そのとおりに演じます：`<whispering>ないしょだよ</whispering>`、`<happy>やったー！</happy>`
- Waffle Stereo を使うと、ボイスチャンネルでそのまま立体音響になります：`<left:near>こっちだよ</left:near>`（ヘッドホン推奨）

## 使い方

| コマンド | 内容 |
| --- | --- |
| `/join` | 自分がいるボイスチャンネルに参加し、コマンドを打ったチャンネルを読み上げます |
| `/voice` | 自分のメッセージを読む声を選びます |
| `/leave` | 読み上げを終了します |

URL は「URL」、コードブロックは「コード」、ネタバレは「ネタバレ」と読みます。長いメッセージは 100 文字で「以下略」になります。

## セットアップ

Node.js 20.6 以上が必要です。

1. [Discord Developer Portal](https://discord.com/developers/applications) で **New Application** を作ります。
2. **Bot** タブで **Reset Token** を押してトークンをコピーし、**Message Content Intent** をオンにします。
3. 次の URL の `APP_ID` を **General Information** の Application ID に置き換えて開き、サーバーに招待します。

   ```
   https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot+applications.commands&permissions=3212352
   ```

   権限はチャンネルを見る・メッセージ履歴を読む・リアクション・接続・発言です。
4. [Aniwaffle の API keys](https://aniwaffle.com/app/keys) でキーを作ります。
5. 起動します。

   ```bash
   npm install
   cp .env.example .env   # DISCORD_TOKEN と ANIWAFFLE_API_KEY を書く
   npm start
   ```

## 設定（.env）

| 変数 | 既定値 | 内容 |
| --- | --- | --- |
| `DISCORD_TOKEN` | | bot のトークン |
| `ANIWAFFLE_API_KEY` | | Aniwaffle の API キー |
| `DEFAULT_VOICE_ID` | `builtin_voice_051`（茉希） | `/voice` を選んでいない人の声 |
| `ANIWAFFLE_MODEL` | Waffle Mono | `waffle:0.1-flash-preview`（速い）、`waffle:0.1-stereo-preview`（立体音響） |
| `MAX_CHARS` | `100` | 1 メッセージで読む最大文字数 |

読み上げた文字数ぶん Aniwaffle のクレジットを使います。料金は[こちら](https://aniwaffle.com/docs/api-reference)。

---

## English

A Discord bot that reads a text channel aloud in a voice channel with Aniwaffle (Waffle TTS) voices. Self-hosted, with your own Aniwaffle API key.

- `/join` joins your voice channel and reads the channel you typed it in; `/voice` picks your voice (built-in or cloned); `/leave` stops.
- Waffle tags in a message direct the delivery: `<whispering>…</whispering>`, `<happy>…</happy>`. With `ANIWAFFLE_MODEL=waffle:0.1-stereo-preview`, position tags such as `<left:near>…</left:near>` play in stereo in the voice channel.
- Setup: create a Discord application, copy the bot token, turn on **Message Content Intent**, invite it with the URL above, create a key at [aniwaffle.com/app/keys](https://aniwaffle.com/app/keys), then `npm install`, fill in `.env` from `.env.example`, and `npm start`.


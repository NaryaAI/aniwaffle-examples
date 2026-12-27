# AIAvatarKit で表情に合わせて凪の声を変える

同じ「やっと帰ってきた。」でも、笑っている時と怒っている時で声を変えてみましょう。顔の指定を一文ごとに読み、Aniwaffle の演技タグを付けて WAV に保存します。マイク、Unity、LLM は不要です。

This server-side Python example maps a face cue to an Aniwaffle voice style. Run the offline test first. Live commands spend credits and save WAV files locally. Use a test key only on your own machine or server.

## 1. キーなしで動作を確認する

[サンプル集](https://github.com/NaryaAI/aniwaffle-examples) を「Code」→「Download ZIP」からダウンロードして展開し、展開したフォルダでターミナルを開きます。初回はネット接続が必要です。PyTorch なども入るため、インストールには時間と空き容量が必要です。

[uv](https://docs.astral.sh/uv/) をお使いなら、以下の方法が簡単です。Python 3.12 が PATH にない場合も使えます。

```sh
cd aiavatarkit-nagi
uv venv --python 3.12 .venv
uv pip install -r requirements.txt
source .venv/bin/activate
python test_nagi.py
```

Windows PowerShell では `source .venv/bin/activate` の代わりに `.venv\Scripts\Activate.ps1` を実行します。

<details>
<summary>uv を使わず、Python 3.12 と pip で実行する方法</summary>


Python 3.12 を使用します。リポジトリのルートから実行してください。フォルダを直接開いた場合は最初の行を省きます。

```sh
cd aiavatarkit-nagi
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python test_nagi.py
```

Windows では仮想環境の作成に `py -3.12 -m venv .venv`、有効化に `.venv\Scripts\Activate.ps1` を使えます。

</details>

テストは通信せず、模擬応答で4種類の表情、WAV 形式、エラー処理を検証します。最後に PASS と表示されます。音声は生成しません。

## 2. 4つの音声を聴く

[Aniwaffle でテスト用のキーを作成](https://aniwaffle.com/app/keys?utm_source=github&utm_medium=referral&utm_campaign=integration-aiavatarkit-nagi-ja)し、次のコマンドの入力待ちで貼り付けてください。入力は表示されません。サーバーでは環境変数 `ANIWAFFLE_API_KEY` も使用できます。キーをコード、ブラウザ、配布するアプリに含めないでください。

```sh
python nagi.py --live --preview
```

1回の実行で最大4件の合成料金がかかります。日本リージョンの Flash と凪を指定し、24 kHz、16 bit、モノラルで保存します。表示されたフォルダの WAV ファイルをプレーヤーで開いて聴き比べてください。固定の試聴文のみ、再実行時に保存済みの音声を再利用します。

| ファイル | 表情 | 演技タグ |
| --- | --- | --- |
| Neutral.wav | 通常 | なし |
| Joy.wav | 喜び | `<happy>` |
| Angry.wav | 怒り | `<angry>` |
| Sorrow.wav | 悲しみ | `<sad>` |

自分の台詞を **1件だけ** 試すには、下のコマンドを使います。4件の試聴を先に実行する必要はありません。毎回1件分の合成料金がかかり、新しいフォルダに WAV を1つ保存します。表情は Neutral、Joy、Angry、Sorrow から選び、台詞はタグなしで100文字以内にしてください。個人情報は入力しないでください。

```sh
python nagi.py --live --face Sorrow --line '明日も、ここで待ってるね。'
```

## 3. 自分のキャラクターに接続する

表情を決める側で、一文ごとに同じ顔の指定を描画側と音声側に渡します。顔と台詞は分けてください。以下はサーバー内の async 関数で使う例です。

```python
import os
from nagi import make_tts

async def speak():
    tts = make_tts(os.environ["ANIWAFFLE_API_KEY"])
    try:
        return await tts.synthesize("会えてうれしい！", {"styled_text": "[face:Joy]"})
    finally:
        await tts.close()
```

返り値は文全体の WAV バイト列です。再生や口の動き、割り込み処理はアプリ側で制御します。会話を続ける場合は同じインスタンスを再利用し、終了時に閉じてください。一般の会話をこのサンプルの試聴キャッシュに入れないでください。

400 の場合は台詞とタグ、401 はキー、402 は残高、403 はモデルとプラン、429 は同時実行数を確認してください。自動再試行は行いません。標準モデルを明示する `--mono` はプランによって回数や利用時間に制限があります。[音声 API](https://aniwaffle.com/docs/ja/api-tts?utm_source=github&utm_medium=referral&utm_campaign=integration-aiavatarkit-nagi-ja) と [料金](https://aniwaffle.com/docs/ja/api-reference?utm_source=github&utm_medium=referral&utm_campaign=integration-aiavatarkit-nagi-ja#billing) もご覧ください。

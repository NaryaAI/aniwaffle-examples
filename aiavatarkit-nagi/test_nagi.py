import os, tempfile
from pathlib import Path
from contextlib import chdir, redirect_stdout, redirect_stderr
from unittest.mock import patch
import nagi
import asyncio, httpx, io, json, wave
from nagi import make_tts, LINE, PREVIEWS, FLASH, VOICE


async def run():
    t = make_tts("test-only")
    sent = []

    def send(req):
        sent.append(json.loads(req.content))
        return reply

    await t.http_client.aclose()
    t.http_client = httpx.AsyncClient(transport=httpx.MockTransport(send))
    try:
        for face, tag in zip(PREVIEWS, ["", "happy", "angry", "sad"]):
            reply = httpx.Response(
                200,
                headers={"Content-Type": "audio/pcm;rate=24000;channels=1"},
                content=bytes(48000),
            )
            wav = await t.synthesize(
                "<happy>" + LINE, {"styled_text": "[face:" + face + "]"}
            )
            assert sent[-1] == dict(
                model=FLASH,
                voice_id=VOICE,
                output_format="pcm_24000",
                text=f"<{tag}>{LINE}</{tag}>" if tag else LINE,
            )
            with wave.open(io.BytesIO(wav)) as w:
                assert w.getparams()[:4] == (1, 2, 24000, 24000)
        assert await t.synthesize("</happy>") == b""
        try:
            await t.synthesize("<unknown>oops")
        except ValueError:
            pass
        else:
            raise AssertionError()
        assert len(sent) == 4
        for code, mime, data in [
            (s, "application/json", b'{"error":"private"}')
            for s in [302, 400, 401, 402, 403, 429, 500, 200]
        ] + [
            (200, "audio/pcm", b""),
            (200, "audio/pcm", b"1"),
            (200, "audio/pcm;rate=48000", b"00"),
            (200, "audio/pcm;channels=2", b"00"),
            (200, "audio/pcm", b"{}"),
        ]:
            reply = httpx.Response(code, headers={"Content-Type": mime}, content=data)
            try:
                await t.synthesize(LINE)
            except (RuntimeError, ValueError) as e:
                assert not any(s in str(e) for s in ("private", "test-only", LINE))
            else:
                raise AssertionError((code, mime))
        print(
            "PASS: 4 face/PCM/WAV cases, 2 tag guards, 13 bad HTTP/audio responses. Mock network only."
        )
    finally:
        await t.close()


async def check_cli():
    sent = []

    def send(req):
        sent.append(json.loads(req.content))
        return httpx.Response(200, headers={"Content-Type": "audio/pcm"}, content=bytes(48000))

    original = httpx.AsyncClient

    def mocked(*args, **kwargs):
        return original(*args, **kwargs, transport=httpx.MockTransport(send))

    with (
        tempfile.TemporaryDirectory() as folder,
        chdir(folder),
        patch.dict(os.environ, {"ANIWAFFLE_API_KEY": "test-only"}),
        patch.object(httpx, "AsyncClient", mocked),
        redirect_stdout(io.StringIO()),
        redirect_stderr(io.StringIO()),
    ):
        preview = nagi.parse_args(["--live", "--preview"])
        await nagi.main(preview)
        assert len(sent) == 4 and len(list(Path("previews").rglob("*.wav"))) == 4
        await nagi.main(preview)
        assert len(sent) == 4
        custom = ["--live", "--face", "Sorrow", "--line", "明日も、ここで待ってるね。"]
        await nagi.main(nagi.parse_args(custom))
        assert len(sent) == 5 and sent[-1]["text"] == f"<sad>{custom[-1]}</sad>"
        assert len(list(Path(".").glob("check-*/Sorrow.wav"))) == 1
        for argv in [custom + ["--preview"], ["--live"], custom[:-1] + ["<happy>"], custom[1:]]:
            try:
                nagi.parse_args(argv)
            except SystemExit as exc:
                assert exc.code == 2
            else:
                raise AssertionError("Invalid arguments accepted")
    print("PASS: 4 new previews, 0 repeat calls, 1 custom line, 4 rejected commands.")


if __name__ == "__main__":
    asyncio.run(run())
    asyncio.run(check_cli())

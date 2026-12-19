"""AIAvatarKit server-side example. Only --live contacts the API from this script."""

import getpass, sys
import argparse, asyncio, io, os, re, wave, hashlib, tempfile
from pathlib import Path
import httpx
from aiavatar.sts.tts import create_instant_synthesizer

MOODS = {
    "Joy": "happy",
    "Fun": "happy",
    "Angry": "angry",
    "Sorrow": "sad",
    "Surprised": "surprised",
}
PREVIEWS = ("Neutral", "Joy", "Angry", "Sorrow")
LINE = "やっと帰ってきた。"
FLASH = "waffle:0.1-flash-preview"
MONO = "waffle:0.1-preview"
VOICE = "builtin_voice_062"


def render(text, info=None):
    # The app supplies the face. Don't trust markup split across LLM sentences.
    text = re.sub(
        r"</?(?:happy|angry|sad|surprised|afraid|disgusted|embarrassed|whispering|shouting)>",
        "",
        text,
        flags=re.I,
    ).strip()
    if not text:
        return ""
    if "<" in text or "[" in text or "\\" in text:
        raise ValueError("Remove unsupported markup and pass the face separately.")
    face = re.search(
        r'(?:<face\s+name=["\x27]|\[face:)(\w+)',
        (info or {}).get("styled_text", ""),
        re.I,
    )
    mood = MOODS.get(face[1].title()) if face else None
    return f"<{mood}>{text}</{mood}>" if mood else text


def decode(response):
    response.raise_for_status()
    content = response.content
    mime = response.headers.get("content-type", "").lower().replace(" ", "").split(";")
    if mime[0] != "audio/pcm" or any(
        x.startswith(("rate=", "channels=")) and x not in ("rate=24000", "channels=1")
        for x in mime[1:]
    ):
        raise ValueError("Expected 24 kHz mono PCM.")
    if (
        response.headers.get("x-audio-format", "pcm_24000") != "pcm_24000"
        or response.headers.get("x-audio-channels", "1") != "1"
    ):
        raise ValueError("Audio metadata mismatch.")
    if (
        not content
        or len(content) % 2
        or content.startswith(b"RIFF")
        or content.lstrip().startswith((b"{", b"["))
        and content.rstrip().endswith((b"}", b"]"))
    ):
        raise ValueError("Malformed PCM body.")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        w.writeframes(content)
    return buf.getvalue()


def make_tts(key, model=FLASH):
    if not key.strip() or model not in (FLASH, MONO):
        raise ValueError("Check the server key and model.")

    def request(text, style_info, language):
        return httpx.Request(
            "POST",
            "https://jp.aniwaffle.com/v1/tts",
            headers={"Authorization": "Bearer " + key},
            json={
                "model": model,
                "text": render(text, style_info),
                "voice_id": VOICE,
                "output_format": "pcm_24000",
            },
        )

    tts = create_instant_synthesizer(
        request_maker=request,
        response_parser=decode,
        follow_redirects=False,
        timeout=30,
    )
    generate = tts.generate

    async def safe_generate(text, style_info=None, language=None):
        if not render(text, style_info):
            return b""
        try:
            return await generate(text, style_info, language)
        except httpx.HTTPStatusError as e:
            hint = {
                400: "Check text and tags.",
                401: "Check server credentials.",
                402: "Check credit balance.",
                403: "Check model and plan.",
                429: "Pause before retrying.",
            }
            status = e.response.status_code
            raise RuntimeError(
                f"HTTP {status}. " + hint.get(status, "Stop and check the service.")
            ) from None
        except httpx.RequestError:
            raise RuntimeError("Transport failed. Check connectivity.") from None

    tts.generate = safe_generate
    return tts


async def main(args):
    model = MONO if args.mono else FLASH
    cache_key = hashlib.sha256(
        f"{model}|{VOICE}|{LINE}|{MOODS}|24000".encode()
    ).hexdigest()[:16]
    dest = (
        Path("previews") / cache_key
        if args.preview
        else Path(tempfile.mkdtemp(prefix="check-", dir="."))
    )
    dest.mkdir(parents=True, exist_ok=True)
    key = os.environ.get("ANIWAFFLE_API_KEY", "").strip()
    if not key and sys.stdin.isatty():
        key = getpass.getpass("Aniwaffle API key (hidden): ").strip()
    if not key:
        raise SystemExit("Provide ANIWAFFLE_API_KEY on the server.")
    tts = make_tts(key, model)
    try:
        for face in (PREVIEWS if args.preview else (args.face,)):
            path = dest / (face + ".wav")
            # Cache only this fixed, versioned line. Never cache user conversations.
            if args.preview and path.exists():
                try:
                    with wave.open(str(path)) as f:
                        if (
                            f.getparams()[:3] == (1, 2, 24000)
                            and f.getnframes() > 0
                            and len(f.readframes(f.getnframes())) == f.getnframes() * 2
                        ):
                            print(face, path, "cached")
                            continue
                except (wave.Error, EOFError):
                    pass
            text = LINE if args.preview else args.line
            data = await tts.synthesize(
                text, {"styled_text": f'<face name="{face}" />'}
            )
            if not data:
                raise ValueError("No spoken text.")
            path.write_bytes(data)
            print(face, path, "saved")
    finally:
        await tts.close()


def parse_args(argv=None):
    p = argparse.ArgumentParser(
        description="Up to four billable API calls. Use only a test workspace."
    )
    p.add_argument("--live", action="store_true", required=True)
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "--preview",
        action="store_true",
        help="Up to four calls. Reuse fixed Nagi previews.",
    )
    mode.add_argument("--line", help="One custom line, one call. No preview cache.")
    p.add_argument("--face", choices=PREVIEWS, help="Required with --line.")
    p.add_argument(
        "--mono",
        action="store_true",
        help="Explicit standard Mono, may use limited trials.",
    )
    args = p.parse_args(argv)
    if args.preview and args.face:
        p.error("--face is only for --line.")
    if args.line is not None:
        if not args.face:
            p.error("Choose a --face for your line.")
        args.line = args.line.strip()
        if not 1 <= len(args.line) <= 100 or any(c in args.line for c in "<[\\\r\n"):
            p.error("Use one plain spoken line (1 to 100 characters), without tags.")
    return args


if __name__ == "__main__":
    args = parse_args()
    try:
        asyncio.run(main(args))
    except (RuntimeError, ValueError) as exc:
        raise SystemExit(str(exc)) from None

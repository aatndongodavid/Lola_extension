# /// script
# requires-python = ">=3.10"
# dependencies = ["yt-dlp[default]"]
# ///
"""Télécharge une vidéo à partir de son lien (YouTube et les sites gérés par yt-dlp).

    uv run compagnon/video.py "https://www.youtube.com/watch?v=..."
    uv run compagnon/video.py LIEN --qualite 1080
    uv run compagnon/video.py LIEN --audio

Sans uv : pip install "yt-dlp[default]", puis python compagnon/video.py LIEN
ffmpeg est nécessaire au-delà de la qualité de base, et pour --audio.

À utiliser pour tes propres vidéos, les vidéos sous licence libre ou celles
dont l'auteur t'a donné l'accord. Les conditions de YouTube limitent le
téléchargement, et les vidéos protégées (DRM) ne sont pas prises en charge.
"""
import argparse
import json
import shutil
import sys
from pathlib import Path
from urllib.parse import urlparse


def lien_web(lien: str) -> str:
    """Accepte seulement une adresse web."""
    u = urlparse(lien.strip())
    if u.scheme not in ("http", "https") or not u.hostname:
        raise argparse.ArgumentTypeError("ce n'est pas une adresse web")
    return lien.strip()


def trouver_ffmpeg() -> str | None:
    """Le ffmpeg de l'ordinateur, sinon celui du module imageio-ffmpeg."""
    if f := shutil.which("ffmpeg"):
        return f
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except (ImportError, RuntimeError):
        return None


def dire(**m) -> None:
    """Message pour Lola : une ligne JSON."""
    print("LOLA " + json.dumps(m, ensure_ascii=False), flush=True)


def expliquer(texte: str) -> str:
    """Une coupure de réseau se dit simplement ; les autres causes restent celles de yt-dlp."""
    if any(m in texte for m in ("getaddrinfo", "timed out", "Connection", "HTTPSConnection", "Giving up")):
        return "Connexion coupée. Réessaie : le téléchargement reprendra où il s'est arrêté."
    return texte.replace("\r", "").removeprefix("ERROR: ").strip().split("\n")[0][:300]


def avancer(d: dict) -> None:
    total = d.get("total_bytes") or d.get("total_bytes_estimate")
    if d.get("status") == "downloading" and total:
        dire(etape="video", pct=min(99, int(d.get("downloaded_bytes", 0) * 100 / total)))


def reglages(dossier: Path, qualite: int, audio: bool, ffmpeg: str | None) -> dict:
    r = {
        "outtmpl": str(dossier / "%(title).120B [%(id)s].%(ext)s"),
        "playlist_items": "1",
        "noplaylist": True,  # un lien de liste ne télécharge que la vidéo visée
        "windowsfilenames": True,
        "continuedl": True,  # reprend après une coupure
        "socket_timeout": 30,
        "retries": 10,
        "fragment_retries": 10,
        "js_runtimes": {"deno": {}, "node": {}},  # YouTube demande un moteur JavaScript
    }
    if ffmpeg:
        r["ffmpeg_location"] = ffmpeg
    if audio:
        r["format"] = "bestaudio/best"
        r["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}]
    elif ffmpeg:
        h = f"[height<={qualite}]"
        r["format"] = f"bv*{h}[ext=mp4]+ba[ext=m4a]/bv*{h}+ba/b{h}"
        r["merge_output_format"] = "mp4"
    else:
        r["format"] = f"b[height<={qualite}][ext=mp4]/b[height<={qualite}]"
    return r


def main() -> int:
    a = argparse.ArgumentParser(description="Télécharge une vidéo à partir de son lien.")
    a.add_argument("lien", type=lien_web, help="adresse de la vidéo, entre guillemets")
    a.add_argument("--qualite", type=int, default=720, help="hauteur maximale en pixels (720 par défaut)")
    a.add_argument("--audio", action="store_true", help="garder seulement le son, en MP3")
    a.add_argument("--dossier", type=Path, default=Path.home() / "Downloads", help="dossier de destination")
    a.add_argument("--json", action="store_true", help="messages pour l'extension Lola")
    o = a.parse_args()

    ffmpeg = trouver_ffmpeg()
    if o.audio and not ffmpeg:
        print("Installe ffmpeg pour extraire le son.", file=sys.stderr)
        return 1
    if not ffmpeg:
        print("ffmpeg est absent : la qualité sera limitée.", file=sys.stderr)

    try:
        from yt_dlp import YoutubeDL
        from yt_dlp.utils import DownloadError
    except ImportError:
        print('Il manque yt-dlp : pip install "yt-dlp[default]"', file=sys.stderr)
        return 1

    o.dossier.mkdir(parents=True, exist_ok=True)
    try:
        r = reglages(o.dossier, o.qualite, o.audio, ffmpeg)
        if o.json:
            r |= {"quiet": True, "noprogress": True, "no_warnings": True, "progress_hooks": [avancer]}
        with YoutubeDL(r) as y:
            info = y.extract_info(o.lien, download=True)
    except DownloadError as e:  # yt-dlp a déjà affiché la cause
        if o.json:
            dire(erreur=expliquer(str(e)))
        print("Échec. Vérifie le lien et la connexion, puis relance : le téléchargement reprend où il s'est arrêté.", file=sys.stderr)
        return 1
    if info.get("entries"):  # page qui contient une vidéo intégrée
        info = next((x for x in info["entries"] if x), info)
    fichiers = [d["filepath"] for d in info.get("requested_downloads") or [] if d.get("filepath")]
    if o.json:
        dire(**({"ok": True, "fichier": fichiers[0]} if fichiers else {"erreur": "Aucune vidéo trouvée sur cette page."}))
        return 0 if fichiers else 1
    print("\nEnregistré :", *(fichiers or [o.dossier]))
    print("Source :", info.get("webpage_url"), "|", info.get("uploader") or "auteur inconnu", "| licence :", info.get("license") or "YouTube standard")
    return 0


if __name__ == "__main__":
    sys.exit(main())

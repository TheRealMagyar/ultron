#!/usr/bin/env python3
"""Egyetlen fájlba csomagolja a szerver verziót: dist/home-server-telepito.sh"""

import base64
import gzip
import io
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "dist" / "home-server-telepito.sh"

# A csomagban lévő név, és hogy melyik fájlból készül.
FILES = {
    "home-server.py": "szerver/home-server.py",
    "home-server-atjaro.py": "pi/home-server-atjaro-filmek.py",
    "home-server-projektek.py": "pi/home-server-projektek.py",
    "home-server-projektek.js": "pi/home-server-projektek.js",
    "home-server-torrent.py": "pi/home-server-torrent.py",
}

SCRIPT = """#!/usr/bin/env bash
# Home Server, szerver verzió. Használat a szervergépen:
#   sudo bash home-server-telepito.sh
set -euo pipefail

csomag() {
  base64 -d <<'CSOMAG'
@PAYLOAD@
CSOMAG
}

telepites() {
  if [[ $EUID -ne 0 ]]; then
    echo "Rendszergazdaként futtasd: sudo bash home-server-telepito.sh" >&2
    exit 1
  fi
  if ! command -v apt-get >/dev/null; then
    echo "Debian, Ubuntu vagy 64 bites Raspberry Pi OS kell hozzá." >&2
    exit 1
  fi
  if ! command -v python3 >/dev/null; then
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 >/dev/null
  fi
  MUNKA=$(mktemp -d)
  trap 'rm -rf "$MUNKA"' EXIT
  csomag | tar -xz -C "$MUNKA"
  python3 -I "$MUNKA/home-server.py" telepites </dev/null
}

# A végén hívjuk, így félig letöltött fájl nem kezd el telepíteni.
telepites
"""


def main():
    archive = io.BytesIO()
    with tarfile.open(fileobj=archive, mode="w") as tar:
        for name, source in FILES.items():
            # Windowson a Git átírhatja a sorvégeket, a szerveren viszont LF kell.
            content = (ROOT / source).read_bytes().replace(b"\r\n", b"\n")
            entry = tarfile.TarInfo(name)
            entry.size = len(content)
            entry.mode = 0o644
            tar.addfile(entry, io.BytesIO(content))
    payload = base64.encodebytes(gzip.compress(archive.getvalue(), mtime=0)).decode().strip()
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_bytes(SCRIPT.replace("@PAYLOAD@", payload).encode())
    print(f"Kész: {OUTPUT} ({OUTPUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()

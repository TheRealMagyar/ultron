#!/usr/bin/env python3
"""Packs the server version into a single file: dist/home-server-install.sh"""

import base64
import gzip
import io
import tarfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "dist" / "home-server-install.sh"

# The name in the package, and the file it is made from.
FILES = {
    "home-server.py": "server/home-server.py",
    "home-server-gateway.py": "pi/home-server-gateway.py",
    "home-server-projects.py": "pi/home-server-projects.py",
    "home-server-projects.js": "pi/home-server-projects.js",
    "home-server-torrent.py": "pi/home-server-torrent.py",
    "home-server-web.py": "pi/home-server-web.py",
    "home-server-web.tgz": "dist/home-server-web.tgz",
    "home-server-domain.py": "pi/home-server-domain.py",
}

SCRIPT = """#!/usr/bin/env bash
# Home Server, server version. Usage on the server machine:
#   sudo bash home-server-install.sh
set -euo pipefail

package() {
  base64 -d <<'PACKAGE'
@PAYLOAD@
PACKAGE
}

install_server() {
  if [[ $EUID -ne 0 ]]; then
    echo "Run it as administrator: sudo bash home-server-install.sh" >&2
    exit 1
  fi
  if ! command -v apt-get >/dev/null; then
    echo "Debian, Ubuntu or 64-bit Raspberry Pi OS is needed." >&2
    exit 1
  fi
  if ! command -v python3 >/dev/null; then
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 >/dev/null
  fi
  WORK=$(mktemp -d)
  trap 'rm -rf "$WORK"' EXIT
  package | tar -xz -C "$WORK"
  python3 -I "$WORK/home-server.py" install "$@" </dev/null
}

# Called at the end, so a half-downloaded file does not start installing.
install_server "$@"
"""


def main():
    if not (ROOT / "dist" / "home-server-web.tgz").exists():
        raise SystemExit("Build the website first: npm run website")
    archive = io.BytesIO()
    with tarfile.open(fileobj=archive, mode="w") as tar:
        for name, source in FILES.items():
            # Git may change line endings on Windows, but the server needs LF.
            content = (ROOT / source).read_bytes()
            if not name.endswith(".tgz"):
                content = content.replace(b"\r\n", b"\n")
            entry = tarfile.TarInfo(name)
            entry.size = len(content)
            entry.mode = 0o644
            tar.addfile(entry, io.BytesIO(content))
    payload = base64.encodebytes(gzip.compress(archive.getvalue(), mtime=0)).decode().strip()
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_bytes(SCRIPT.replace("@PAYLOAD@", payload).encode())
    print(f"Done: {OUTPUT} ({OUTPUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()

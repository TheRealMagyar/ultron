#!/usr/bin/env python3
"""Torrent kliens (qBittorrent) a Raspberry Pi-re, a Home Server alkalmazáshoz.

  sudo python3 home-server-torrent.py ellenorzes    csak megnézi, települhet-e
  sudo python3 home-server-torrent.py telepites     telepítés
  sudo python3 home-server-torrent.py kezelo        csak a tárhelykezelő telepítése vagy frissítése
  sudo python3 home-server-torrent.py eltavolitas   leállítás, a letöltések megmaradnak

A tárhelykezelő egy kis szolgáltatás: az alkalmazásból ezen át méretezhető át a
torrentek helye. Csak a Pi-ről érhető el, és csak egy méretet fogad el.

A home_db konténereihez nem nyúl. Előbb a home-server-atjaro kell.
"""

import argparse
import base64
import hashlib
import hmac
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

GATEWAY = "home-server-atjaro"
GATEWAY_PROGRAM = Path("/usr/local/bin") / GATEWAY
GATEWAY_CONFIG = Path("/etc") / GATEWAY / "config.json"

ROOT = Path("/srv/torrent")
COMPOSE = ROOT / "compose.yaml"
SETTINGS = ROOT / "config"
IMAGE = ROOT / "letoltesek.img"
DATA = ROOT / "data"
DOWNLOADS = DATA / "downloads"
FSTAB = Path("/etc/fstab")
# A heti fstrim is felszabadítaná a lefoglalt helyet, ezért kimarad belőle.
FSTAB_LINE = f"{IMAGE} {DATA} ext4 loop,nofail,noatime,X-fstrim.notrim,x-systemd.before=docker.service 0 2"

NAME = "home-server-torrent"
PROGRAM = Path("/usr/local/bin") / NAME
UNIT = Path("/etc/systemd/system") / f"{NAME}.service"
MANAGER = "torrent-manager"
MANAGER_PORT = 8091
# Zsugorításkor a letöltések új lemezképbe kerülnek, a régi a végéig megmarad.
NEW_IMAGE = ROOT / "letoltesek.uj"
OLD_IMAGE = ROOT / "letoltesek.regi"
NEW_DATA = ROOT / "atmeneti"
MARKER = ROOT / "atmeretezes-folyamatban"

OWNER = 1000
WEB_PORT = 8090
PEER_PORT = 51413
USER = "homeserver"
SIZE_GB = 15
MIN_SIZE_GB = 5
KEEP_FREE_GB = 20
SPARE_GB = 5
GB = 1024 ** 3

# A 2026-12-21-i kiadás, rögzítve, hogy magától ne változzon.
DOCKER_IMAGE = (
    "lscr.io/linuxserver/qbittorrent"
    "@sha256:af8cc154ff9011302b023e3e9b62366e6c5abaadacb9cbb18b8c346a2802835e"
)

COMPOSE_TEXT = f"""name: torrent
services:
  qbittorrent:
    image: {DOCKER_IMAGE}
    environment:
      PUID: "{OWNER}"
      PGID: "{OWNER}"
      TZ: Europe/Budapest
      WEBUI_PORT: "{WEB_PORT}"
      TORRENTING_PORT: "{PEER_PORT}"
    volumes:
      - {SETTINGS}:/config
      # Ha a letöltések lemezképe nincs csatolva, inkább ne induljon el.
      - type: bind
        source: {DOWNLOADS}
        target: /downloads
        bind:
          create_host_path: false
    ports:
      - "127.0.0.1:{WEB_PORT}:{WEB_PORT}"
      - "{PEER_PORT}:{PEER_PORT}"
      - "{PEER_PORT}:{PEER_PORT}/udp"
    stop_grace_period: 60s
    restart: unless-stopped
"""


# Nem kaphat saját mappanézetet (ProtectSystem és társai), mert a gépen csatol.
UNIT_TEXT = f"""[Unit]
Description=Home Server torrentek tárhelykezelője
After=docker.service local-fs.target
RequiresMountsFor={ROOT}

[Service]
ExecStart=/usr/bin/python3 -I {PROGRAM} futtatas
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
IPAddressDeny=any
IPAddressAllow=localhost

[Install]
WantedBy=multi-user.target
"""


def settings_text(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha512", password.encode(), salt, 100000, 64)
    stored = f"{base64.b64encode(salt).decode()}:{base64.b64encode(digest).decode()}"
    return rf"""[LegalNotice]
Accepted=true

[BitTorrent]
Session\DefaultSavePath=/downloads
Session\TempPathEnabled=false
Session\QueueingSystemEnabled=true
Session\MaxActiveDownloads=1
Session\MaxActiveUploads=-1
Session\MaxActiveTorrents=-1
Session\MaxConnections=100
Session\MaxConnectionsPerTorrent=50
Session\Preallocation=false

[Network]
PortForwardingEnabled=false

[Preferences]
WebUI\Username={USER}
WebUI\Password_PBKDF2="@ByteArray({stored})"
WebUI\LocalHostAuth=true
WebUI\UseUPnP=false
"""


class Failure(Exception):
    pass


def run(*command):
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode:
        raise Failure(f"Hiba: {' '.join(map(str, command))}\n{result.stderr.strip()}")
    return result.stdout


def compose(*arguments):
    return run("docker", "compose", "-f", str(COMPOSE), *arguments)


def write(path, text, mode):
    temporary = path.with_name(f"{path.name}.uj")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    temporary.replace(path)


def port_is_free(port, kind):
    with socket.socket(socket.AF_INET, kind) as probe:
        try:
            probe.bind(("0.0.0.0", port))
        except OSError:
            return False
    return True


def problems():
    found = []
    if not GATEWAY_CONFIG.exists():
        found.append(f"Előbb a {GATEWAY} kell, mert azon át éri el az alkalmazás.")
    elif "torrent-file" not in GATEWAY_PROGRAM.read_text():
        found.append(f"A telepített {GATEWAY} még nem ismeri a torrenteket, frissíteni kell.")
    if subprocess.run(["docker", "compose", "version"], capture_output=True).returncode:
        found.append("Hiányzik a docker compose.")
    for port, kind in ((WEB_PORT, socket.SOCK_STREAM), (PEER_PORT, socket.SOCK_STREAM),
                       (PEER_PORT, socket.SOCK_DGRAM), (MANAGER_PORT, socket.SOCK_STREAM)):
        if not port_is_free(port, kind):
            found.append(f"A {port} port foglalt.")
    if not IMAGE.exists():
        free = shutil.disk_usage(ROOT.parent).free // GB
        if free < SIZE_GB + KEEP_FREE_GB:
            found.append(f"Kevés a hely: {free} GB szabad, {SIZE_GB + KEEP_FREE_GB} GB kellene.")
    return found


def login_works(password):
    base = f"http://127.0.0.1:{WEB_PORT}"
    form = urllib.parse.urlencode({"username": USER, "password": password}).encode()
    request = urllib.request.Request(f"{base}/api/v2/auth/login", form, {"Referer": base})
    try:
        with urllib.request.urlopen(request, timeout=5) as reply:
            return reply.read().strip() != b"Fails."
    except (OSError, urllib.error.URLError):
        return False


def create_image(path, size):
    path.unlink(missing_ok=True)
    run("fallocate", "-l", f"{size}G", str(path))
    path.chmod(0o600)
    # nodiscard nélkül az mkfs felszabadítaná a lefoglalt helyet.
    run("mkfs.ext4", "-q", "-F", "-E", "nodiscard", "-m", "0", "-L", "torrent", str(path))


def prepare_storage():
    ROOT.mkdir(mode=0o755, exist_ok=True)
    if not IMAGE.exists():
        # Csak a kész lemezkép kapja meg a végleges nevet.
        create_image(NEW_IMAGE, SIZE_GB)
        NEW_IMAGE.replace(IMAGE)
    DATA.mkdir(mode=0o755, exist_ok=True)
    fstab = FSTAB.read_text()
    if FSTAB_LINE not in fstab.splitlines():
        backup = FSTAB.with_name("fstab.home-server-torrent")
        if not backup.exists():
            shutil.copy2(FSTAB, backup)
        write(FSTAB, f"{fstab.rstrip()}\n{FSTAB_LINE}\n", 0o644)
        run("systemctl", "daemon-reload")
    if not os.path.ismount(DATA):
        run("mount", str(DATA))
    DOWNLOADS.mkdir(mode=0o755, exist_ok=True)
    os.chown(DOWNLOADS, OWNER, OWNER)


def save_gateway(change):
    config = json.loads(GATEWAY_CONFIG.read_text())
    change(config["services"])
    write(GATEWAY_CONFIG, json.dumps(config, indent=2), 0o600)
    run("systemctl", "restart", GATEWAY)


def install():
    if COMPOSE.exists():
        sys.exit("Már telepítve van. Újratelepítés előtt: eltavolitas.")
    found = problems()
    if found:
        sys.exit("\n".join(found))

    prepare_storage()
    password = secrets.token_urlsafe(24)
    folder = SETTINGS / "qBittorrent"
    folder.mkdir(parents=True, exist_ok=True)
    # Itt vannak a .torrent fájlok is, amelyekben személyes azonosító van.
    SETTINGS.chmod(0o700)
    settings = folder / "qBittorrent.conf"
    write(settings, settings_text(password), 0o600)
    for path in (SETTINGS, folder, settings):
        os.chown(path, OWNER, OWNER)

    write(COMPOSE, COMPOSE_TEXT, 0o644)
    compose("up", "-d")
    for _ in range(60):
        if login_works(password):
            break
        time.sleep(2)
    else:
        compose("down")
        COMPOSE.unlink()
        sys.exit("A qBittorrent nem indult el rendben, ezért leállítottam.")

    install_manager()
    save_gateway(lambda services: services.update(torrent={
        "host": "127.0.0.1",
        "port": WEB_PORT,
        "files": str(DOWNLOADS),
        "login": {"user": USER, "password": password},
    }))
    print(f"A qBittorrent fut, {SIZE_GB} GB helyet kapott. Az alkalmazásban kapcsolódj újra.")


def install_manager():
    """A tárhelykezelő programja, szolgáltatása és a belépési titka."""
    source = Path(__file__).resolve()
    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    UNIT.write_text(UNIT_TEXT)
    run("systemctl", "daemon-reload")
    services = json.loads(GATEWAY_CONFIG.read_text())["services"]
    if MANAGER not in services:
        secret = secrets.token_urlsafe(24)
        save_gateway(lambda services: services.update({MANAGER: {
            "host": "127.0.0.1",
            "port": MANAGER_PORT,
            "login": {"user": USER, "password": secret},
        }}))
    run("systemctl", "enable", NAME)
    run("systemctl", "restart", NAME)


def update_manager():
    if not COMPOSE.exists():
        sys.exit("Előbb a torrent klienst kell telepíteni: telepites.")
    if MARKER.exists():
        sys.exit("Éppen átméretezés folyik, várd meg a végét.")
    if not UNIT.exists() and not port_is_free(MANAGER_PORT, socket.SOCK_STREAM):
        sys.exit(f"A {MANAGER_PORT} port foglalt.")
    install_manager()
    print("A tárhelykezelő fut. Az alkalmazásban kapcsolódj újra.")


# --- Átméretezés ---------------------------------------------------------------


def client_works():
    login = json.loads(GATEWAY_CONFIG.read_text())["services"]["torrent"]["login"]
    for _ in range(60):
        if login_works(login["password"]):
            return True
        time.sleep(2)
    return False


def unmount(folder):
    if os.path.ismount(folder):
        run("umount", str(folder))


def summary(folder):
    """Minden fájl útvonala és mérete, a másolat ellenőrzéséhez."""
    found = {}
    for current, _, names in os.walk(folder, onerror=raise_error):
        for name in names:
            path = Path(current) / name
            found[str(path.relative_to(folder))] = path.lstat().st_size
    return found


def raise_error(error):
    raise error


def file_system_size(device):
    os.sync()
    lines = dict(line.split(":", 1) for line in run("dumpe2fs", "-h", device).splitlines() if ":" in line)
    return int(lines["Block count"]) * int(lines["Block size"])


def grow(size):
    device = run("findmnt", "-n", "-o", "SOURCE", str(DATA)).strip()
    try:
        run("fallocate", "-l", f"{size}G", str(IMAGE))
        run("losetup", "-c", device)
        run("resize2fs", device)
    except Failure:
        # A fájlrendszer mögötti toldalék elhagyható, így a hely nem vész el.
        os.truncate(IMAGE, file_system_size(device))
        run("losetup", "-c", device)
        raise


def shrink(size):
    MARKER.touch()
    try:
        create_image(NEW_IMAGE, size)
        NEW_DATA.mkdir(mode=0o700, exist_ok=True)
        run("mount", "-o", "loop", str(NEW_IMAGE), str(NEW_DATA))
        compose("stop")
        run("cp", "-a", f"{DOWNLOADS}", str(NEW_DATA))
        if summary(DOWNLOADS) != summary(NEW_DATA / DOWNLOADS.name):
            raise Failure("A másolat nem egyezik az eredetivel.")
        run("umount", str(NEW_DATA))
        unmount(DATA)
        os.sync()
        IMAGE.replace(OLD_IMAGE)
        NEW_IMAGE.replace(IMAGE)
        os.sync()
        run("mount", str(DATA))
        compose("start")
        if not client_works():
            raise Failure("A torrent kliens nem indult el az új tárhellyel.")
        OLD_IMAGE.unlink()
        NEW_DATA.rmdir()
        MARKER.unlink()
    except Exception:
        restore()
        raise


def restore():
    """Félbemaradt zsugorítás után vissza a régi lemezképhez."""
    if OLD_IMAGE.exists():
        compose("stop")
    unmount(NEW_DATA)
    if OLD_IMAGE.exists():
        unmount(DATA)
        OLD_IMAGE.replace(IMAGE)
    NEW_IMAGE.unlink(missing_ok=True)
    if NEW_DATA.exists():
        NEW_DATA.rmdir()
    if not os.path.ismount(DATA):
        run("mount", str(DATA))
    compose("start")
    MARKER.unlink()


class Manager:
    def __init__(self):
        self.lock = threading.Lock()
        self.target = None
        self.error = None

    def limits(self):
        data = shutil.disk_usage(DATA)
        size = round(IMAGE.stat().st_size / GB)
        free = shutil.disk_usage(ROOT).free
        # Kisebbre csak akkor vehető, ha a letöltések elférnek, és marad 1 GB szabadon.
        smallest = max(MIN_SIZE_GB, -(-data.used // GB) + 1)
        return {
            "size": size,
            "used": data.used,
            "disk_free": free,
            "minimum": min(size, smallest),
            "maximum": max(size, size + free // GB - KEEP_FREE_GB),
        }

    def status(self):
        with self.lock:
            target, error = self.target, self.error
        try:
            limits = self.limits() if target is None and os.path.ismount(DATA) else {}
        except OSError:
            limits = {}
        return {"target": target, "error": error, **limits}

    def resize(self, size):
        """None, ha elindult, különben a hiba kódja."""
        with self.lock:
            if self.target is not None:
                return "busy"
            limits = self.limits()
            if not limits["minimum"] <= size <= limits["maximum"]:
                return "size"
            if size == limits["size"]:
                return None
            # Zsugorításkor a régi és az új lemezkép egyszerre van a meghajtón.
            if size < limits["size"] and limits["disk_free"] // GB < size + SPARE_GB:
                return "space"
            self.target, self.error = size, None
        action = grow if size > limits["size"] else shrink
        threading.Thread(target=self.work, args=(action, size)).start()
        return None

    def work(self, action, size):
        error = None
        try:
            action(size)
            print(f"Az új méret {size} GB.", flush=True)
        except Exception as problem:  # A szolgáltatásnak hiba után is futnia kell.
            print(f"Nem sikerült az átméretezés: {problem}", flush=True)
            error = "failed"
        with self.lock:
            self.target, self.error = None, error


def make_handler(manager, secret):
    class Handler(BaseHTTPRequestHandler):
        timeout = 10

        def answer(self, status, content):
            body = json.dumps(content).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def allowed(self):
            given = self.headers.get("Authorization", "").encode()
            if hmac.compare_digest(given, f"Bearer {secret}".encode()):
                return True
            self.answer(403, {"error": "token"})
            return False

        def do_GET(self):
            if self.allowed():
                self.answer(200, manager.status())

        def do_POST(self):
            if not self.allowed():
                return
            try:
                length = min(int(self.headers.get("Content-Length", 0)), 1000)
                size = json.loads(self.rfile.read(length))["size"]
                if type(size) is not int:
                    raise ValueError
            except (ValueError, KeyError, TypeError):
                self.answer(400, {"error": "size"})
                return
            error = manager.resize(size)
            self.answer(409 if error else 200, {"error": error})

        def log_message(self, *_arguments):
            pass

    return Handler


def serve():
    if MARKER.exists():
        print("Félbemaradt átméretezés: visszaállítom a régi tárhelyet.", flush=True)
        restore()
    secret = json.loads(GATEWAY_CONFIG.read_text())["services"][MANAGER]["login"]["password"]
    server = ThreadingHTTPServer(("127.0.0.1", MANAGER_PORT), make_handler(Manager(), secret))
    print(f"A tárhelykezelő fut a {MANAGER_PORT} porton.", flush=True)
    server.serve_forever()


def uninstall():
    if MARKER.exists():
        sys.exit("Éppen átméretezés folyik, várd meg a végét.")
    subprocess.run(["systemctl", "disable", "--now", NAME], capture_output=True)
    UNIT.unlink(missing_ok=True)
    PROGRAM.unlink(missing_ok=True)
    run("systemctl", "daemon-reload")
    if COMPOSE.exists():
        compose("down")
        COMPOSE.unlink()
    if GATEWAY_CONFIG.exists():
        save_gateway(lambda services: [services.pop(name, None) for name in ("torrent", MANAGER)])
    print(f"A qBittorrent leállt. A letöltések megmaradtak itt: {DOWNLOADS}")


def check():
    found = problems()
    print("\n".join(found) if found else "Minden készen áll a telepítéshez.")


def main():
    parser = argparse.ArgumentParser(description="Torrent kliens a Home Serverhez")
    actions = {"ellenorzes": check, "telepites": install, "kezelo": update_manager,
               "eltavolitas": uninstall, "futtatas": serve}
    parser.add_argument("parancs", choices=actions)
    command = parser.parse_args().parancs
    if os.geteuid() != 0:
        sys.exit("Rendszergazdai jog kell hozzá: sudo.")
    try:
        actions[command]()
    except Failure as problem:
        sys.exit(str(problem))


if __name__ == "__main__":
    main()

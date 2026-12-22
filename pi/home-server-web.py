#!/usr/bin/env python3
"""A Home Server webes kezelőfelülete a Raspberry Pi-re.

  sudo python3 home-server-web.py ellenorzes    csak megnézi, települhet-e
  sudo python3 home-server-web.py telepites     telepítés vagy frissítés
  sudo home-server-web admin-kulcs              az első admin regisztrációs kulcsa
  sudo home-server-web jelszo NÉV               egyszer használható link új jelszóhoz
  sudo home-server-web eltavolitas              leállítás, a felhasználók megmaradnak

Telepítéskor ugyanebben a mappában kell lennie a home-server-web.tgz fájlnak is.

A felhasználók és a jogok a meglévő PostgreSQL-be kerülnek, külön adatbázisba és külön
felhasználóval. A többi adatbázishoz és a home_db konténereihez nem nyúl. Előbb a
home-server-atjaro kell.
"""

import argparse
import hashlib
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tarfile
import time
import urllib.error
import urllib.request
from pathlib import Path

GATEWAY = "home-server-atjaro"
GATEWAY_CONFIG = Path("/etc") / GATEWAY / "config.json"

NAME = "home-server-web"
PROGRAM = Path("/usr/local/bin") / NAME
ROOT = Path("/srv") / NAME
COMPOSE = ROOT / "compose.yaml"
SETTINGS = ROOT / "beallitasok.json"
CODE = ROOT / "kod"
NEW_CODE = ROOT / "kod.uj"
OLD_CODE = ROOT / "kod.regi"
TORRENT = Path("/srv/torrent")

DATABASE = "home_server_web"
PORT = 8088
# Külön felhasználó, hogy a torrent kliens (1000) beállításait se olvashassa.
OWNER = 10088
KEEP_FREE_GB = 5
GB = 1024 ** 3

# Ugyanaz a Node.js 24 LTS kép, mint a projektek futtatójáé, így nem kell még egyet letölteni.
DOCKER_IMAGE = (
    "public.ecr.aws/docker/library/node"
    "@sha256:d1ad65ef0c4244223de9fb5fb5752cf756231585484fd1de67e1d66e156ca4c5"
)

# Nincs benne I, L, O és U, így nem keverhető össze a számokkal.
KEY_LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


class Failure(Exception):
    pass


def compose_text(torrents):
    # rslave: ha a torrentek helyét átméretezik, a weboldal is az új lemezképet lássa.
    torrent_volume = f"\n      - {TORRENT}:{TORRENT}:ro,rslave" if torrents else ""
    return f"""name: weboldal
services:
  web:
    image: {DOCKER_IMAGE}
    command: ["node", "--max-old-space-size=512", "/app/indit.mjs"]
    init: true
    user: "{OWNER}:{OWNER}"
    # A MinIO, a PostgreSQL és a torrent kliens csak a Pi-n belülről érhető el.
    network_mode: host
    environment:
      TZ: Europe/Budapest
      SETTINGS_FILE: /run/beallitasok.json
    volumes:
      - {CODE}:/app:ro
      - {SETTINGS}:/run/beallitasok.json:ro{torrent_volume}
    read_only: true
    tmpfs: ["/tmp:size=64m,mode=1777"]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    # Ha a Pi memóriája elfogyna, a kernel ezt állítsa le, ne az adatbázist.
    oom_score_adj: 500
    pids_limit: 128
    mem_limit: 1g
    logging:
      driver: json-file
      options: {{max-size: 5m, max-file: "2"}}
    restart: unless-stopped
"""


def run(*command, **options):
    result = subprocess.run(command, capture_output=True, text=True, **options)
    if result.returncode:
        raise Failure(f"Hiba: {' '.join(map(str, command[:4]))}\n{result.stderr.strip()[-1500:]}")
    return result.stdout


def succeeds(*command):
    return subprocess.run(command, capture_output=True).returncode == 0


def compose(*arguments):
    return run("docker", "compose", "-f", str(COMPOSE), *arguments)


def write(path, text, mode, owner=0):
    temporary = path.with_name(f"{path.name}.uj")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    os.chown(temporary, owner, owner)
    temporary.replace(path)


def gateway_services():
    return json.loads(GATEWAY_CONFIG.read_text())["services"]


def load_settings():
    return json.loads(SETTINGS.read_text()) if SETTINGS.exists() else {}


def save_settings(settings):
    write(SETTINGS, json.dumps(settings, indent=2), 0o600, OWNER)


# --- Adatbázis ------------------------------------------------------------------


def psql(container, database, script, **variables):
    """A parancsok a bemeneten mennek át, így a jelszó nem látszik a folyamatok között."""
    user = gateway_services()["postgres"]["login"]["user"]
    options = [option for name, value in variables.items() for option in ("-v", f"{name}={value}")]
    return run("docker", "exec", "-i", container, "psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1",
               *options, "-U", user, "-d", database, input=script).strip()


def prepare_database(container, password):
    # A jelszóban csak betű, szám, - és _ van.
    main = gateway_services()["postgres"]["login"]["database"]
    psql(container, main, f"""
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '{DATABASE}') THEN
    CREATE ROLE {DATABASE};
  END IF;
END $$;
ALTER ROLE {DATABASE} LOGIN PASSWORD '{password}';
""")
    if not psql(container, main, f"SELECT 1 FROM pg_database WHERE datname = '{DATABASE}';"):
        psql(container, main, f"CREATE DATABASE {DATABASE} OWNER {DATABASE};")
    psql(container, main, f"REVOKE ALL ON DATABASE {DATABASE} FROM PUBLIC;")


# --- Telepítés ------------------------------------------------------------------


def package():
    return Path(__file__).resolve().parent / f"{NAME}.tgz"


def port_is_free(port):
    with socket.socket() as probe:
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            probe.bind(("0.0.0.0", port))
        except OSError:
            return False
    return True


def chosen_port(args):
    return args.port or int(load_settings().get("PORT", PORT))


def problems(args):
    found = []
    if not GATEWAY_CONFIG.exists():
        found.append(f"Előbb a {GATEWAY} kell, mert onnan tudja a szolgáltatások belépési adatait.")
    if not package().exists():
        found.append(f"Hiányzik mellőle a {NAME}.tgz fájl.")
    if not succeeds("docker", "compose", "version"):
        found.append("Hiányzik a docker compose.")
    elif not succeeds("docker", "exec", args.postgres_container, "true"):
        found.append(f"Nem fut a(z) {args.postgres_container} konténer.")
    port = chosen_port(args)
    ours = COMPOSE.exists() and str(port) == load_settings().get("PORT")
    if not ours and not port_is_free(port):
        found.append(f"A {port} port foglalt. Másikat így adhatsz meg: --port SZÁM")
    free = shutil.disk_usage(ROOT.parent).free // GB
    if free < KEEP_FREE_GB:
        found.append(f"Kevés a hely: {free} GB szabad, {KEEP_FREE_GB} GB kellene.")
    return found


def local_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("192.0.2.1", 9))
            return probe.getsockname()[0]
        except OSError:
            raise Failure("Nem derült ki a gép IP-címe. Van hálózati kapcsolat?") from None


def new_key():
    return "-".join("".join(secrets.choice(KEY_LETTERS) for _ in range(4)) for _ in range(4))


def make_settings(args, services, torrents):
    previous = load_settings()
    port = chosen_port(args)
    password = previous.get("DATABASE_PASSWORD") or secrets.token_urlsafe(32)
    postgres, minio = services["postgres"], services["minio"]
    settings = {
        "PORT": str(port),
        # A konténer a gép nevét kapná, és akkor csak azon a címen figyelne.
        "HOSTNAME": "0.0.0.0",
        "SITE_URL": f"http://{local_address()}:{port}",
        "SECRET": previous.get("SECRET") or secrets.token_urlsafe(32),
        "ADMIN_KEY": previous.get("ADMIN_KEY") or new_key(),
        "DATABASE_PASSWORD": password,
        "DATABASE_URL": f"postgresql://{DATABASE}:{password}@{postgres['host']}:{postgres['port']}/{DATABASE}",
        "MINIO_HOST": minio["host"],
        "MINIO_PORT": str(minio["port"]),
        "MINIO_USER": minio["login"]["user"],
        "MINIO_PASSWORD": minio["login"]["password"],
    }
    if torrents:
        torrent = services["torrent"]
        settings |= {
            "TORRENT_URL": f"http://{torrent['host']}:{torrent['port']}",
            "TORRENT_USER": torrent["login"]["user"],
            "TORRENT_PASSWORD": torrent["login"]["password"],
            "TORRENT_FOLDER": torrent["files"],
        }
    return settings


def unpack():
    """A program a rendszergazdáé, a weboldal csak olvashatja."""
    shutil.rmtree(NEW_CODE, ignore_errors=True)
    NEW_CODE.mkdir(mode=0o755)
    with tarfile.open(package()) as archive:
        for item in archive:
            parts = Path(item.name).parts
            if not (item.isfile() or item.isdir()) or parts[0] != NAME or ".." in parts:
                raise Failure(f"Váratlan fájl a csomagban: {item.name}")
            target = NEW_CODE.joinpath(*parts[1:])
            if item.isdir():
                target.mkdir(mode=0o755, parents=True, exist_ok=True)
                continue
            target.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
            with archive.extractfile(item) as source, target.open("wb") as file:
                shutil.copyfileobj(source, file)
            target.chmod(0o644)
    if not (NEW_CODE / "indit.mjs").exists():
        raise Failure("A csomag hiányos.")


def site_works(port):
    for _ in range(60):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/belepes", timeout=5) as reply:
                return reply.status == 200
        except (OSError, urllib.error.URLError):
            time.sleep(2)
    return False


def install(args):
    found = problems(args)
    if found:
        raise Failure("\n".join(found))
    os.umask(0o022)
    services = gateway_services()
    torrents = "torrent" in services and TORRENT.is_dir()

    ROOT.mkdir(mode=0o755, exist_ok=True)
    unpack()
    previous = (COMPOSE.read_text(), SETTINGS.read_text()) if COMPOSE.exists() and CODE.exists() else None
    settings = make_settings(args, services, torrents)
    prepare_database(args.postgres_container, settings["DATABASE_PASSWORD"])

    if previous:
        compose("down")
    save_settings(settings)
    write(COMPOSE, compose_text(torrents), 0o644)
    shutil.rmtree(OLD_CODE, ignore_errors=True)
    if CODE.exists():
        CODE.rename(OLD_CODE)
    NEW_CODE.rename(CODE)
    try:
        compose("up", "-d")
        if not site_works(settings["PORT"]):
            log = subprocess.run(["docker", "compose", "-f", str(COMPOSE), "logs", "--no-color", "--tail", "20"],
                                 capture_output=True, text=True).stdout
            raise Failure(f"A weboldal nem indult el rendben.\n{log}")
    except Failure as problem:
        roll_back(previous)
        ending = "Visszaállítottam az előző változatot." if previous else "Leállítottam."
        raise Failure(f"{problem}\n{ending}") from None

    shutil.rmtree(OLD_CODE, ignore_errors=True)
    source = Path(__file__).resolve()
    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    print(f"A weboldal fut: {settings['SITE_URL']}")
    if not has_admin(args.postgres_container):
        print(f"Az első admin regisztrációs kulcsa: sudo {NAME} admin-kulcs")


def roll_back(previous):
    subprocess.run(["docker", "compose", "-f", str(COMPOSE), "down"], capture_output=True)
    shutil.rmtree(CODE, ignore_errors=True)
    if not previous:
        # A beállítások maradnak, bennük van az adatbázis jelszava.
        COMPOSE.unlink()
        return
    if OLD_CODE.exists():
        OLD_CODE.rename(CODE)
    write(COMPOSE, previous[0], 0o644)
    write(SETTINGS, previous[1], 0o600, OWNER)
    compose("up", "-d")


# --- Kezelés --------------------------------------------------------------------


def need_install():
    if not COMPOSE.exists():
        raise Failure("A weboldal még nincs telepítve: telepites")


def has_admin(container):
    return psql(container, DATABASE,
                "SELECT EXISTS (SELECT FROM users u JOIN ranks r ON r.id = u.rank_id WHERE r.admin);") == "t"


def admin_key(args):
    need_install()
    if has_admin(args.postgres_container):
        raise Failure(f"Már van admin, ezért a kulcs nem érvényes. Elfelejtett jelszóhoz: sudo {NAME} jelszo NÉV")
    settings = load_settings()
    print("Ezzel a kulccsal regisztrálj. Az első regisztráció után nem érvényes többé.\n")
    print(f"  Cím:    {settings['SITE_URL']}/regisztracio")
    print(f"  Kulcs:  {settings['ADMIN_KEY']}")


def reset_link(args):
    need_install()
    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    found = psql(args.postgres_container, DATABASE, f"""
INSERT INTO resets (token_hash, user_id, expires_at)
SELECT '{digest}', id, now() + interval '1 hour' FROM users WHERE lower(username) = lower(:'nev')
RETURNING 1;
""", nev=args.nev)
    if not found:
        raise Failure("Nincs ilyen nevű felhasználó.")
    print("Ezen a linken egy órán belül, egyszer adható meg új jelszó:\n")
    print(f"  {load_settings()['SITE_URL']}/uj-jelszo?token={token}")


def uninstall(_args):
    if COMPOSE.exists():
        compose("down")
        COMPOSE.unlink()
    for folder in (CODE, NEW_CODE, OLD_CODE):
        shutil.rmtree(folder, ignore_errors=True)
    PROGRAM.unlink(missing_ok=True)
    print(f"A weboldal leállt. Megmaradt a {DATABASE} adatbázis és a beállítások: {SETTINGS}")


def check(args):
    found = problems(args)
    print("\n".join(found) if found else "Minden készen áll a telepítéshez.")


def port_number(value):
    if not re.fullmatch(r"\d{4,5}", value) or not 1024 <= int(value) <= 65535:
        raise argparse.ArgumentTypeError("1024 és 65535 közötti szám kell")
    return int(value)


def main():
    parser = argparse.ArgumentParser(description="A Home Server webes kezelőfelülete")
    parser.add_argument("--postgres-container", default="home_db-postgres-1")
    commands = parser.add_subparsers(dest="parancs", required=True)
    for name, action in (("ellenorzes", check), ("telepites", install)):
        command = commands.add_parser(name)
        command.add_argument("--port", type=port_number, help=f"alapból {PORT}, frissítéskor a korábbi")
        command.set_defaults(action=action)
    commands.add_parser("admin-kulcs").set_defaults(action=admin_key)
    reset = commands.add_parser("jelszo")
    reset.add_argument("nev", metavar="NÉV")
    reset.set_defaults(action=reset_link)
    commands.add_parser("eltavolitas").set_defaults(action=uninstall)

    args = parser.parse_args()
    if os.geteuid() != 0:
        sys.exit("Rendszergazdai jog kell hozzá: sudo.")
    try:
        args.action(args)
    except Failure as problem:
        sys.exit(str(problem))


if __name__ == "__main__":
    main()

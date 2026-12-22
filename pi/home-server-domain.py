#!/usr/bin/env python3
"""A Home Server elérése saját domainen, Cloudflare Tunnelen át.

  sudo python3 home-server-domain.py telepites --web CÍM
  sudo python3 home-server-domain.py telepites --web CÍM --app CÍM
  sudo home-server-domain allapot               fut-e, és mit tesz elérhetővé
  sudo home-server-domain eltavolitas           a cím többé nem vezet a szerverre

Az első telepítés kiír egy linket. Azt a domain tulajdonosa nyitja meg a böngészőjében, és ott
választja ki a domaint, így jelszó vagy kulcs nem kerül ide. A routeren nem kell portot nyitni:
a szerver csatlakozik kifelé a Cloudflare-hez.

Az alkalmazás címe (--app) csak akkor nyílik meg, ha a Cloudflare Access már e-mailes kódot kér
rajta, mert az átjáró tokenje minden adathoz hozzáférést ad. A kódot később a domain tulajdonosa
a Cloudflare-fiókjában kapcsolhatja ki vagy be, a szerveren ehhez nem kell semmit állítani.
"""

import argparse
import http.client
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

NAME = "home-server-domain"
PROGRAM = Path("/usr/local/bin") / NAME
ROOT = Path("/srv") / NAME
COMPOSE = ROOT / "compose.yaml"
CONFIG = ROOT / "config.json"
CREDENTIALS = ROOT / "tunnel.json"
LOGIN = ROOT / "belepes"

WEB_PORT = 8088
APP_PORT = 8443
METRICS = "127.0.0.1:20241"
# A cloudflared konténer felhasználója.
OWNER = 65532
HOME = "/home/nonroot/.cloudflared"

# cloudflare/cloudflared:2026.12.2
DOCKER_IMAGE = "cloudflare/cloudflared@sha256:1984c699f48667554b8249e4f4953bf3d217ec20a9f6974a3770fb79712087e4"

COMPOSE_TEXT = f"""name: domain
services:
  cloudflared:
    image: {DOCKER_IMAGE}
    command: ["tunnel", "--no-autoupdate", "--metrics", "{METRICS}", "--config", "/etc/tunnel/config.json", "run"]
    # A weboldal csak a helyi proxynak hiszi el, honnan jött a látogató.
    network_mode: host
    volumes:
      - {CONFIG}:/etc/tunnel/config.json:ro
      - {CREDENTIALS}:/etc/tunnel/tunnel.json:ro
    read_only: true
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    pids_limit: 128
    logging:
      driver: json-file
      options: {{max-size: 5m, max-file: "2"}}
    restart: unless-stopped
"""


class Failure(Exception):
    pass


def run(*command):
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode:
        raise Failure(f"Hiba: {' '.join(command[:4])}\n{result.stderr.strip()[-1500:]}")
    return result.stdout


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


# --- Alagút ---------------------------------------------------------------------


def ingress(web, app):
    rules = [{"hostname": web, "service": f"http://127.0.0.1:{WEB_PORT}"}]
    if app:
        rules.append({"hostname": app, "service": f"tcp://127.0.0.1:{APP_PORT}"})
    return [*rules, {"service": "http_status:404"}]


def config_text(tunnel, rules):
    # A cloudflared YAML-t vár, és a JSON is az.
    return json.dumps(
        {"tunnel": tunnel, "credentials-file": "/etc/tunnel/tunnel.json", "ingress": rules}, indent=2)


def tunnel_id():
    return json.loads(CREDENTIALS.read_text())["TunnelID"] if CREDENTIALS.exists() else None


def cloudflared(*arguments, show=False):
    command = ["docker", "run", "--rm", "--user", f"{OWNER}:{OWNER}", "-v", f"{LOGIN}:{HOME}",
               DOCKER_IMAGE, "tunnel", *arguments]
    if not show:
        return run(*command)
    if subprocess.run(command).returncode:
        raise Failure("A Cloudflare-belépés nem sikerült.")
    return ""


def sign_in():
    shutil.rmtree(LOGIN, ignore_errors=True)
    LOGIN.mkdir(mode=0o700)
    os.chown(LOGIN, OWNER, OWNER)
    print("Nyisd meg az alábbi linket a böngésződben, és válaszd ki a domaint.\n", flush=True)
    cloudflared("login", show=True)


def create_tunnel():
    cloudflared("create", "--credentials-file", f"{HOME}/tunnel.json", "home-server")
    write(CREDENTIALS, (LOGIN / "tunnel.json").read_text(), 0o400, OWNER)


def published():
    """A már bekötött címek."""
    if not CONFIG.exists():
        return []
    return [rule["hostname"] for rule in json.loads(CONFIG.read_text())["ingress"] if "hostname" in rule]


def is_ready():
    for _ in range(30):
        try:
            with urllib.request.urlopen(f"http://{METRICS}/ready", timeout=5) as reply:
                return reply.status == 200
        except (OSError, urllib.error.URLError):
            time.sleep(2)
    return False


def asks_for_code(name):
    """A Cloudflare a belépőoldalára küldi-e azt, aki még nem lépett be."""
    for _ in range(24):
        connection = http.client.HTTPSConnection(name, timeout=10)
        try:
            connection.request("GET", "/", headers={"User-Agent": "HomeServer"})
            reply = connection.getresponse()
            target = reply.getheader("Location", "")
            if reply.status == 302 and re.match(r"https://[\w-]+\.cloudflareaccess\.com/", target):
                return True
        except (OSError, http.client.HTTPException):
            pass  # Az új név még nem ért el mindenhová.
        finally:
            connection.close()
        time.sleep(5)
    return False


def start(rules):
    """Elindítja az alagutat ezekkel a címekkel. Ha nem megy, visszaáll az előző állapot."""
    previous = CONFIG.read_text() if CONFIG.exists() else None
    write(CONFIG, config_text(tunnel_id(), rules), 0o444)
    write(COMPOSE, COMPOSE_TEXT, 0o644)
    compose("up", "-d", "--force-recreate")
    if is_ready():
        return
    log = compose("logs", "--no-color", "--tail", "20")
    if previous:
        write(CONFIG, previous, 0o444)
        compose("up", "-d", "--force-recreate")
    else:
        compose("down")
        CONFIG.unlink()
    raise Failure(f"Az alagút nem csatlakozott a Cloudflare-hez.\n{log}")


# --- Parancsok ------------------------------------------------------------------


def install(args):
    if args.app == args.web:
        raise Failure("A weboldalnak és az alkalmazásnak külön cím kell.")
    run("docker", "compose", "version")
    os.umask(0o022)
    ROOT.mkdir(mode=0o755, exist_ok=True)

    old = published()
    names = [name for name in (args.web, args.app) if name]
    fresh = [name for name in names if name not in old]
    try:
        if fresh or not CREDENTIALS.exists():
            sign_in()
        if not CREDENTIALS.exists():
            create_tunnel()
        # Foglalt névnél hibát ad, meglévő DNS-rekordot nem ír felül.
        for name in fresh:
            cloudflared("route", "dns", tunnel_id(), name)
        # Az alkalmazás új címe előbb csak hibaoldalt ad, amíg ki nem derül, hogy véd-e a kód.
        start(ingress(args.web, args.app if args.app in old else None))
    finally:
        # Ezzel a Cloudflare-fiók összes alagútja kezelhető, ezért nem marad a gépen.
        shutil.rmtree(LOGIN, ignore_errors=True)

    if args.app in fresh:
        if not asks_for_code(args.app):
            raise Failure(f"A weboldal elérhető, de a(z) {args.app} címen a Cloudflare nem kér kódot, "
                          "ezért az alkalmazás címét nem nyitottam meg.")
        start(ingress(args.web, args.app))

    source = Path(__file__).resolve()
    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    print(f"\nA weboldal címe: https://{args.web}")
    if args.app:
        print(f"Az alkalmazásban a cím {args.app}, a port 443.")


def status(_args):
    print("Címek: " + (", ".join(published()) or "nincs"))
    print("Kapcsolódva a Cloudflare-hez." if COMPOSE.exists() and is_ready() else "Nincs kapcsolat a Cloudflare-rel.")


def uninstall(_args):
    names = published()
    if COMPOSE.exists():
        compose("down")
    shutil.rmtree(ROOT, ignore_errors=True)
    PROGRAM.unlink(missing_ok=True)
    print("Az alagút leállt, a szerver kívülről már nem érhető el.")
    if names:
        print(f"A Cloudflare oldalán még törölhető a home-server alagút és ezek DNS-rekordja: {', '.join(names)}")


def hostname(value):
    if not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", value):
        raise argparse.ArgumentTypeError("teljes cím kell kisbetűvel, például otthon.pelda.hu")
    return value


def main():
    parser = argparse.ArgumentParser(description="A Home Server elérése saját domainen")
    commands = parser.add_subparsers(dest="parancs", required=True)
    setup = commands.add_parser("telepites")
    setup.add_argument("--web", type=hostname, required=True, help="a weboldal címe")
    setup.add_argument("--app", type=hostname, help="az asztali alkalmazás címe")
    setup.set_defaults(action=install)
    commands.add_parser("allapot").set_defaults(action=status)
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

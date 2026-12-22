#!/usr/bin/env python3
"""Reach the Home Server on your own domain through a Cloudflare Tunnel.

  sudo python3 home-server-domain.py install --web ADDRESS
  sudo python3 home-server-domain.py install --web ADDRESS --app ADDRESS
  sudo python3 home-server-domain.py install --web ADDRESS --databases DOMAIN
  sudo home-server-domain status                is it running, and what does it publish
  sudo home-server-domain uninstall             the address no longer leads to the server

The first installation prints a link. The owner of the domain opens it in a browser and picks
the domain there, so no password or key is needed here. No port has to be opened on the router:
the server connects outwards to Cloudflare.

The address of the app (--app) opens only if Cloudflare Access already asks for an email code
there, because the token of the gateway gives access to all data. The owner of the domain can
switch the code off or on later in the Cloudflare account, nothing has to change on the server.

With --databases every name of the domain that has no DNS record of its own leads to the gateway,
which answers only at the addresses that were given to a database in the app. Existing records
stay as they are.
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
DATABASES_PORT = 8445
ALIASES = {"telepites": "install", "allapot": "status", "eltavolitas": "uninstall"}
METRICS = "127.0.0.1:20241"
# The user of the cloudflared container.
OWNER = 65532
HOME = "/home/nonroot/.cloudflared"

# cloudflare/cloudflared:2026.12.2
DOCKER_IMAGE = "cloudflare/cloudflared@sha256:1984c699f48667554b8249e4f4953bf3d217ec20a9f6974a3770fb79712087e4"

COMPOSE_TEXT = f"""name: domain
services:
  cloudflared:
    image: {DOCKER_IMAGE}
    command: ["tunnel", "--no-autoupdate", "--metrics", "{METRICS}", "--config", "/etc/tunnel/config.json", "run"]
    # The website trusts only a local proxy about where a visitor comes from.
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
        raise Failure(f"Error: {' '.join(command[:4])}\n{result.stderr.strip()[-1500:]}")
    return result.stdout


def compose(*arguments):
    return run("docker", "compose", "-f", str(COMPOSE), *arguments)


def write(path, text, mode, owner=0):
    temporary = path.with_name(f"{path.name}.new")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    os.chown(temporary, owner, owner)
    temporary.replace(path)


# --- Tunnel ---------------------------------------------------------------------


def ingress(web, app, databases):
    rules = [{"hostname": web, "service": f"http://127.0.0.1:{WEB_PORT}"}]
    if app:
        rules.append({"hostname": app, "service": f"tcp://127.0.0.1:{APP_PORT}"})
    if databases:
        rules.append({"hostname": f"*.{databases}", "service": f"http://127.0.0.1:{DATABASES_PORT}"})
    return [*rules, {"service": "http_status:404"}]


def config_text(tunnel, rules):
    # cloudflared expects YAML, and JSON is valid YAML.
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
        raise Failure("The Cloudflare sign-in failed.")
    return ""


def sign_in():
    shutil.rmtree(LOGIN, ignore_errors=True)
    LOGIN.mkdir(mode=0o700)
    os.chown(LOGIN, OWNER, OWNER)
    print("Open the link below in your browser and pick the domain.\n", flush=True)
    cloudflared("login", show=True)


def create_tunnel():
    cloudflared("create", "--credentials-file", f"{HOME}/tunnel.json", "home-server")
    write(CREDENTIALS, (LOGIN / "tunnel.json").read_text(), 0o400, OWNER)


def published():
    """The addresses that are already connected."""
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
    """Does Cloudflare send visitors who have not signed in to its login page."""
    for _ in range(24):
        connection = http.client.HTTPSConnection(name, timeout=10)
        try:
            connection.request("GET", "/", headers={"User-Agent": "HomeServer"})
            reply = connection.getresponse()
            target = reply.getheader("Location", "")
            if reply.status == 302 and re.match(r"https://[\w-]+\.cloudflareaccess\.com/", target):
                return True
        except (OSError, http.client.HTTPException):
            pass  # The new name has not spread everywhere yet.
        finally:
            connection.close()
        time.sleep(5)
    return False


def start(rules):
    """Starts the tunnel with these addresses. If that fails, the previous state comes back."""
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
    raise Failure(f"The tunnel did not connect to Cloudflare.\n{log}")


# --- Commands -------------------------------------------------------------------


def install(args):
    if args.app == args.web:
        raise Failure("The website and the app need different addresses.")
    run("docker", "compose", "version")
    os.umask(0o022)
    ROOT.mkdir(mode=0o755, exist_ok=True)

    old = published()
    wildcard = f"*.{args.databases}" if args.databases else None
    names = [name for name in (args.web, args.app, wildcard) if name]
    fresh = [name for name in names if name not in old]
    try:
        if fresh or not CREDENTIALS.exists():
            sign_in()
        if not CREDENTIALS.exists():
            create_tunnel()
        # Fails if the name is taken, and never overwrites an existing DNS record.
        for name in fresh:
            cloudflared("route", "dns", tunnel_id(), name)
        # A new app address only gives an error page until it is clear that the code protects it.
        start(ingress(args.web, args.app if args.app in old else None, args.databases))
    finally:
        # This can manage every tunnel of the Cloudflare account, so it does not stay on the server.
        shutil.rmtree(LOGIN, ignore_errors=True)

    if args.app in fresh:
        if not asks_for_code(args.app):
            raise Failure(f"The website is online, but Cloudflare does not ask for a code at {args.app}, "
                          "so the address of the app was not opened.")
        start(ingress(args.web, args.app, args.databases))

    source = Path(__file__).resolve()
    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    print(f"\nThe address of the website: https://{args.web}")
    if args.app:
        print(f"In the app, the address is {args.app} and the port is 443.")
    if args.databases:
        print(f"Databases can get an address in the app, for example database.{args.databases}")


def status(_args):
    print("Addresses: " + (", ".join(published()) or "none"))
    print("Connected to Cloudflare." if COMPOSE.exists() and is_ready() else "Not connected to Cloudflare.")


def uninstall(_args):
    names = published()
    if COMPOSE.exists():
        compose("down")
    shutil.rmtree(ROOT, ignore_errors=True)
    PROGRAM.unlink(missing_ok=True)
    print("The tunnel is stopped, the server can no longer be reached from outside.")
    if names:
        print(f"On the Cloudflare site you can still delete the home-server tunnel and the DNS records of: {', '.join(names)}")


def hostname(value):
    if not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", value):
        raise argparse.ArgumentTypeError("a full address in lower case is needed, for example home.example.com")
    return value


def main():
    parser = argparse.ArgumentParser(description="Reach the Home Server on your own domain")
    commands = parser.add_subparsers(dest="command", metavar="COMMAND", required=True)
    setup = commands.add_parser("install", help="install or update")
    setup.add_argument("--web", type=hostname, required=True, help="address of the website")
    setup.add_argument("--app", type=hostname, help="address of the desktop app")
    setup.add_argument("--databases", type=hostname, metavar="DOMAIN",
                       help="domain whose free names can be given to databases in the app")
    setup.set_defaults(action=install)
    commands.add_parser("status", help="is it running, and what does it publish").set_defaults(action=status)
    commands.add_parser("uninstall", help="stop the tunnel").set_defaults(action=uninstall)

    # The old Hungarian command names keep working.
    arguments = [ALIASES.get(name, name) for name in sys.argv[1:2]] + sys.argv[2:]
    args = parser.parse_args(arguments)
    if os.geteuid() != 0:
        sys.exit("This needs administrator rights: run it with sudo.")
    try:
        args.action(args)
    except Failure as problem:
        sys.exit(str(problem))


if __name__ == "__main__":
    main()

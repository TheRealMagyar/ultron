#!/usr/bin/env python3
"""Node.js projektek futtatója a Raspberry Pi-re, a Home Server alkalmazáshoz.

  sudo python3 home-server-projektek.py ellenorzes    csak megnézi, települhet-e
  sudo python3 home-server-projektek.py telepites     telepítés vagy frissítés
  sudo python3 home-server-projektek.py eltavolitas   leállítás, a projektek megmaradnak

Ugyanebben a mappában kell lennie a home-server-projektek.js fájlnak is.

A projektek egy külön stackben („projektek”) futnak. Az internetet elérik, de az otthoni
hálózatot, a Pi többi szolgáltatását, a képeket és az adatbázist nem. Előbb a
home-server-atjaro kell. A home_db konténereihez nem nyúl.
"""

import argparse
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

GATEWAY = "home-server-atjaro"
GATEWAY_CONFIG = Path("/etc") / GATEWAY / "config.json"
SERVICE = "projects"

NAME = "home-server-projektek"
PROGRAM = Path("/usr/local/bin") / NAME
UNIT = Path("/etc/systemd/system") / f"{NAME}.service"

ROOT = Path("/srv/projektek")
COMPOSE = ROOT / "compose.yaml"
RUNNER = ROOT / "futtato.js"
SECRET = ROOT / "titok"
DATA = ROOT / "data"

PORT = 8092
BRIDGE = "br-projektek"
CHAIN = "HOME-SERVER-PROJEKTEK"
KEEP_FREE_GB = 10
GB = 1024 ** 3

# Node.js 24 LTS (24-trixie), a hivatalos kép 2026-12-19-i kiadása, rögzítve, hogy magától ne változzon.
DOCKER_IMAGE = (
    "public.ecr.aws/docker/library/node"
    "@sha256:d1ad65ef0c4244223de9fb5fb5752cf756231585484fd1de67e1d66e156ca4c5"
)

# Otthoni, belső és helyi címek, ahová a projektek nem juthatnak el.
PRIVATE = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16", "100.64.0.0/10")

COMPOSE_TEXT = f"""name: projektek
services:
  futtato:
    image: {DOCKER_IMAGE}
    command: ["node", "/futtato.js"]
    init: true
    environment:
      TZ: Europe/Budapest
    volumes:
      - {RUNNER}:/futtato.js:ro
      - {SECRET}:/run/titok:ro
      - {DATA}:/data
    ports:
      - "127.0.0.1:{PORT}:8092"
    networks: [projektek]
    # A router DNS-e az otthoni hálózaton van, azt innen nem lehet elérni.
    dns: [1.1.1.1, 9.9.9.9]
    read_only: true
    tmpfs: ["/tmp:size=64m"]
    cap_drop: [ALL]
    # A projektek külön felhasználóként futnak, ezekkel vált közöttük a futtató.
    cap_add: [SETUID, SETGID, KILL, CHOWN, DAC_OVERRIDE]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 2g
    # Ha a Pi memóriája mégis elfogyna, a kernel ezt állítsa le, ne az adatbázist.
    oom_score_adj: 500
    cpus: 2
    pids_limit: 512
    logging:
      driver: json-file
      options: {{max-size: 5m, max-file: "2"}}
    stop_grace_period: 20s
    # Bekapcsolás után a {NAME} szolgáltatás indítja, a tűzfalszabályok után.
    restart: on-failure

networks:
  projektek:
    driver_opts:
      com.docker.network.bridge.name: {BRIDGE}
"""

UNIT_TEXT = f"""[Unit]
Description=Home Server projektek futtatója
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service
PartOf=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/bin/python3 -I {PROGRAM} inditas
ExecStop=/usr/bin/docker compose -f {COMPOSE} stop

[Install]
WantedBy=multi-user.target docker.service
"""


class Failure(Exception):
    pass


def run(*command):
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode:
        raise Failure(f"Hiba: {' '.join(map(str, command))}\n{result.stderr.strip()}")
    return result.stdout


def succeeds(*command):
    return subprocess.run(command, capture_output=True).returncode == 0


def compose(*arguments):
    return run("docker", "compose", "-f", str(COMPOSE), *arguments)


def write(path, text, mode):
    temporary = path.with_name(f"{path.name}.uj")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    temporary.replace(path)


# --- Tűzfal ---------------------------------------------------------------------


def set_firewall():
    """A projektek hálózatából csak az internet érhető el, az otthoni hálózat nem."""
    if not succeeds("iptables", "-w", "-n", "-L", CHAIN):
        run("iptables", "-w", "-N", CHAIN)
    run("iptables", "-w", "-F", CHAIN)
    run("iptables", "-w", "-A", CHAIN, "-m", "conntrack", "--ctstate", "ESTABLISHED,RELATED", "-j", "RETURN")
    for network in PRIVATE:
        run("iptables", "-w", "-A", CHAIN, "-d", network, "-j", "DROP")
    run("iptables", "-w", "-A", CHAIN, "-m", "addrtype", "--dst-type", "LOCAL", "-j", "DROP")
    # INPUT: maga a Pi. DOCKER-USER: a többi konténer és a hálózat többi gépe.
    for parent in ("INPUT", "DOCKER-USER"):
        rule = (parent, "-i", BRIDGE, "-j", CHAIN)
        while succeeds("iptables", "-w", "-D", *rule):
            pass
        run("iptables", "-w", "-I", *rule)


def clear_firewall():
    for parent in ("INPUT", "DOCKER-USER"):
        while succeeds("iptables", "-w", "-D", parent, "-i", BRIDGE, "-j", CHAIN):
            pass
    subprocess.run(["iptables", "-w", "-F", CHAIN], capture_output=True)
    subprocess.run(["iptables", "-w", "-X", CHAIN], capture_output=True)


# --- Telepítés ------------------------------------------------------------------


def port_is_free():
    with socket.socket() as probe:
        try:
            probe.bind(("127.0.0.1", PORT))
        except OSError:
            return False
    return True


def problems():
    found = []
    if not GATEWAY_CONFIG.exists():
        found.append(f"Előbb a {GATEWAY} kell, mert azon át éri el az alkalmazás.")
    if not Path(__file__).resolve().with_suffix(".js").exists():
        found.append(f"Hiányzik mellőle a {NAME}.js fájl.")
    if not succeeds("docker", "compose", "version"):
        found.append("Hiányzik a docker compose.")
    if not succeeds("iptables", "-w", "-n", "-L", "DOCKER-USER"):
        found.append("Nincs DOCKER-USER tűzfallánc, így a projektek nem választhatók el a hálózattól.")
    if not COMPOSE.exists():
        if not port_is_free():
            found.append(f"A {PORT} port foglalt.")
        free = shutil.disk_usage(ROOT.parent).free // GB
        if free < KEEP_FREE_GB:
            found.append(f"Kevés a hely: {free} GB szabad, {KEEP_FREE_GB} GB kellene.")
    return found


def save_gateway(change):
    config = json.loads(GATEWAY_CONFIG.read_text())
    change(config["services"])
    write(GATEWAY_CONFIG, json.dumps(config, indent=2), 0o600)
    run("systemctl", "restart", GATEWAY)


def runner_works(secret):
    request = urllib.request.Request(
        f"http://127.0.0.1:{PORT}/projects", headers={"Authorization": f"Bearer {secret}"})
    for _ in range(30):
        try:
            with urllib.request.urlopen(request, timeout=5) as reply:
                return "projects" in json.load(reply)
        except (OSError, ValueError, urllib.error.URLError):
            time.sleep(1)
    return False


def install():
    found = problems()
    if found:
        sys.exit("\n".join(found))
    source = Path(__file__).resolve()
    ROOT.mkdir(mode=0o700, exist_ok=True)
    DATA.mkdir(mode=0o711, exist_ok=True)
    if not SECRET.exists():
        write(SECRET, secrets.token_urlsafe(32), 0o600)
    secret = SECRET.read_text()
    write(RUNNER, source.with_suffix(".js").read_text(), 0o644)
    write(COMPOSE, COMPOSE_TEXT, 0o644)
    compose("pull", "--quiet")

    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    UNIT.write_text(UNIT_TEXT)
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", NAME)
    # A felcsatolt fájlok cseréjét csak az új konténer látja.
    compose("down")
    run("systemctl", "restart", NAME)
    if not runner_works(secret):
        run("systemctl", "disable", "--now", NAME)
        sys.exit("A futtató nem indult el rendben, ezért leállítottam. Napló: docker logs projektek-futtato-1")

    entry = {"host": "127.0.0.1", "port": PORT, "login": {"user": "homeserver", "password": secret}}
    if json.loads(GATEWAY_CONFIG.read_text())["services"].get(SERVICE) != entry:
        save_gateway(lambda services: services.update({SERVICE: entry}))
    print("A futtató fut. Az alkalmazásban kapcsolódj újra.")


def start():
    set_firewall()
    compose("up", "-d")


def uninstall():
    subprocess.run(["systemctl", "disable", "--now", NAME], capture_output=True)
    if COMPOSE.exists():
        compose("down")
        COMPOSE.unlink()
    clear_firewall()
    UNIT.unlink(missing_ok=True)
    PROGRAM.unlink(missing_ok=True)
    run("systemctl", "daemon-reload")
    if GATEWAY_CONFIG.exists():
        save_gateway(lambda services: services.pop(SERVICE, None))
    print(f"A futtató leállt. A projektek megmaradtak itt: {DATA}")


def check():
    found = problems()
    print("\n".join(found) if found else "Minden készen áll a telepítéshez.")


def main():
    parser = argparse.ArgumentParser(description="Node.js projektek futtatója a Home Serverhez")
    actions = {"ellenorzes": check, "telepites": install, "eltavolitas": uninstall, "inditas": start}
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

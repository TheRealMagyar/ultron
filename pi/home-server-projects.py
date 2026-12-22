#!/usr/bin/env python3
"""Runs Node.js projects on the Raspberry Pi for the Ultron app.

  sudo python3 home-server-projects.py check      only check whether it can be installed
  sudo python3 home-server-projects.py install    install or update
  sudo home-server-projects status                is it running
  sudo home-server-projects uninstall             stop it, the projects are kept

The file home-server-projects.js must be in the same folder.

The projects run in a separate stack ("projektek"). They can reach the internet, but not the
home network, the other services of the Pi, the pictures or the database. The gateway
(home-server-gateway) must be installed first. The home_db containers are not touched.

The stack, the service and the folder keep their original Hungarian names, so that
existing installations can be updated.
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
COMMAND = PROGRAM.with_name("home-server-projects")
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
ALIASES = {"ellenorzes": "check", "telepites": "install", "allapot": "status",
           "eltavolitas": "uninstall", "inditas": "start"}
GB = 1024 ** 3

# Node.js 24 LTS (24-trixie), the official image as of 2026-12-19, pinned so that it does not change by itself.
DOCKER_IMAGE = (
    "public.ecr.aws/docker/library/node"
    "@sha256:d1ad65ef0c4244223de9fb5fb5752cf756231585484fd1de67e1d66e156ca4c5"
)

# Home, internal and local addresses that the projects must not reach.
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
    # The DNS of the router is on the home network, which cannot be reached from here.
    dns: [1.1.1.1, 9.9.9.9]
    read_only: true
    tmpfs: ["/tmp:size=64m"]
    cap_drop: [ALL]
    # Each project runs as its own user, the runner needs these to switch between them.
    cap_add: [SETUID, SETGID, KILL, CHOWN, DAC_OVERRIDE]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 2g
    # If the Pi still runs out of memory, the kernel should stop this and not the database.
    oom_score_adj: 500
    cpus: 2
    pids_limit: 512
    logging:
      driver: json-file
      options: {{max-size: 5m, max-file: "2"}}
    stop_grace_period: 20s
    # After power on, the {NAME} service starts it, once the firewall rules are set.
    restart: on-failure

networks:
  projektek:
    driver_opts:
      com.docker.network.bridge.name: {BRIDGE}
"""

UNIT_TEXT = f"""[Unit]
Description=Ultron project runner
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service
PartOf=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/bin/python3 -I {PROGRAM} start
ExecStop=/usr/bin/docker compose -f {COMPOSE} stop

[Install]
WantedBy=multi-user.target docker.service
"""


class Failure(Exception):
    pass


def run(*command):
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode:
        raise Failure(f"Error: {' '.join(map(str, command))}\n{result.stderr.strip()}")
    return result.stdout


def succeeds(*command):
    return subprocess.run(command, capture_output=True).returncode == 0


def compose(*arguments):
    return run("docker", "compose", "-f", str(COMPOSE), *arguments)


def download():
    """Registries often drop a download for a moment, so one failure is not the end of the installation."""
    for wait in (5, 20, 60, None):
        try:
            compose("pull", "--quiet", "--policy", "missing")
            return
        except Failure:
            if wait is None:
                raise
            time.sleep(wait)


def write(path, text, mode):
    temporary = path.with_name(f"{path.name}.new")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    temporary.replace(path)


# --- Firewall -------------------------------------------------------------------


def set_firewall():
    """The network of the projects can reach only the internet, not the home network."""
    if not succeeds("iptables", "-w", "-n", "-L", CHAIN):
        run("iptables", "-w", "-N", CHAIN)
    run("iptables", "-w", "-F", CHAIN)
    run("iptables", "-w", "-A", CHAIN, "-m", "conntrack", "--ctstate", "ESTABLISHED,RELATED", "-j", "RETURN")
    for network in PRIVATE:
        run("iptables", "-w", "-A", CHAIN, "-d", network, "-j", "DROP")
    run("iptables", "-w", "-A", CHAIN, "-m", "addrtype", "--dst-type", "LOCAL", "-j", "DROP")
    # INPUT: the Pi itself. DOCKER-USER: the other containers and the other devices on the network.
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


# --- Installation ---------------------------------------------------------------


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
        found.append("Install home-server-gateway first, the app connects through it.")
    if not Path(__file__).resolve().with_suffix(".js").exists():
        found.append(f"The file {COMMAND.name}.js is missing next to this script.")
    if not succeeds("docker", "compose", "version"):
        found.append("docker compose is missing.")
    if not succeeds("iptables", "-w", "-n", "-L", "DOCKER-USER"):
        found.append("There is no DOCKER-USER firewall chain, so the projects cannot be separated from the network.")
    if not COMPOSE.exists():
        if not port_is_free():
            found.append(f"Port {PORT} is already in use.")
        free = shutil.disk_usage(ROOT.parent).free // GB
        if free < KEEP_FREE_GB:
            found.append(f"Not enough space: {free} GB free, {KEEP_FREE_GB} GB needed.")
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
    download()

    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    COMMAND.unlink(missing_ok=True)
    COMMAND.symlink_to(PROGRAM)
    UNIT.write_text(UNIT_TEXT)
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", NAME)
    # Only a new container sees that the mounted files were replaced.
    compose("down")
    run("systemctl", "restart", NAME)
    if not runner_works(secret):
        run("systemctl", "disable", "--now", NAME)
        sys.exit("The runner did not start properly, so it was stopped. Log: docker logs projektek-futtato-1")

    entry = {"host": "127.0.0.1", "port": PORT, "login": {"user": "homeserver", "password": secret}}
    if json.loads(GATEWAY_CONFIG.read_text())["services"].get(SERVICE) != entry:
        save_gateway(lambda services: services.update({SERVICE: entry}))
    print("The runner is running. Reconnect in the app.")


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
    COMMAND.unlink(missing_ok=True)
    run("systemctl", "daemon-reload")
    if GATEWAY_CONFIG.exists():
        save_gateway(lambda services: services.pop(SERVICE, None))
    print(f"The runner is stopped. The projects are kept in {DATA}")


def status():
    if not COMPOSE.exists():
        sys.exit("The runner is not installed yet.")
    print(f"projects            {'NOT RUNNING' if port_is_free() else 'running'}")


def check():
    found = problems()
    print("\n".join(found) if found else "Everything is ready for the installation.")


def main():
    parser = argparse.ArgumentParser(description="Runs Node.js projects for Ultron")
    actions = {"check": check, "install": install, "status": status, "uninstall": uninstall, "start": start}
    # The old Hungarian command names keep working.
    parser.add_argument("command", choices=actions, metavar="COMMAND", type=lambda name: ALIASES.get(name, name),
                        help=", ".join(actions))
    command = parser.parse_args().command
    if os.geteuid() != 0:
        sys.exit("This needs administrator rights: run it with sudo.")
    try:
        actions[command]()
    except Failure as problem:
        sys.exit(str(problem))


if __name__ == "__main__":
    main()

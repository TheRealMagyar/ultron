#!/usr/bin/env python3
"""Home Server, szerver verzió.

  sudo home-server telepites     telepítés, vagy frissítés a csomag verziójára
  sudo home-server allapot       mi fut, és mi nem
  sudo home-server uj-token      új token az asztali alkalmazáshoz (a régi megszűnik)
  sudo home-server jelszavak     a Portainer, a MinIO és a PostgreSQL belépési adatai
  sudo home-server torrent       a torrent kliens telepítése (15 GB helyet lefoglal)
  sudo home-server eltavolitas   minden leáll, a fájlok és az adatbázis megmaradnak

A telepítés feltelepíti a Dockert és a Portainert, a Portainerben létrehozza a
„home_db” stacket (PostgreSQL, MinIO, PostgreSQL MCP), majd elindítja az átjárót
és a Node.js projektek futtatóját.
"""

import argparse
import http.client
import json
import os
import platform
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import sys
import time
from pathlib import Path

PROGRAM_DIR = Path("/opt/home-server")
COMMAND = Path("/usr/local/bin/home-server")
SETTINGS_DIR = Path("/etc/home-server")
SETTINGS = SETTINGS_DIR / "adatok.json"
ROOT = Path("/srv/home-server")
PORTAINER_COMPOSE = ROOT / "portainer.yaml"

GATEWAY = "home-server-atjaro"
GATEWAY_CONFIG = Path("/etc") / GATEWAY / "config.json"
GATEWAY_PORT = 8443
PORTAINER_PORT = 9443
STACK = "home_db"
# A Portainer állapotkódjai.
STACK_ACTIVE = 1
STACK_ERROR = 4
SERVICE_NAMES = {"postgres": "PostgreSQL", "minio": "MinIO", "mcp": "PostgreSQL MCP",
                 "projects": "Node.js projektek", "torrent": "Torrent"}
# A futtató telepítője ennyi szabad helyet kér.
MIN_FREE_GB = 15
GB = 1024 ** 3

FILES = ("home-server.py", f"{GATEWAY}.py", "home-server-projektek.py",
         "home-server-projektek.js", "home-server-torrent.py")

PORTAINER_TEXT = f"""name: portainer
services:
  portainer:
    image: portainer/portainer-ce:lts
    environment:
      # Amíg nincs admin felhasználó, csak ezzel lehet létrehozni.
      PORTAINER_SETUP_TOKEN: ${{SETUP_TOKEN}}
    ports:
      - "{PORTAINER_PORT}:9443"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - {ROOT}/portainer:/data
    restart: unless-stopped
"""

# Minden port csak a gépen belül érhető el, kívülről az átjáró titkosított portja a bejárat.
STACK_TEXT = f"""services:
  postgres:
    image: postgres:17
    environment:
      POSTGRES_USER: homeserver
      POSTGRES_PASSWORD: ${{POSTGRES_PASSWORD}}
      POSTGRES_DB: homeserver
    volumes:
      - {ROOT}/postgres:/var/lib/postgresql/data
    ports:
      - "127.0.0.1:5432:5432"
    shm_size: 128m
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U homeserver"]
      interval: 5s
      retries: 20
    restart: unless-stopped

  # A MinIO karbantartott változata, ugyanazzal az API-val és adatformátummal.
  minio:
    image: pgsty/silo:RELEASE.2026-12-16T00-00-00Z
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: homeserver
      MINIO_ROOT_PASSWORD: ${{MINIO_PASSWORD}}
    volumes:
      - {ROOT}/minio:/data
    ports:
      - "127.0.0.1:9010:9000"
      - "127.0.0.1:9011:9001"
    restart: unless-stopped

  mcp:
    image: crystaldba/postgres-mcp:0.3.0
    command: ["--access-mode=restricted", "--transport=sse"]
    environment:
      DATABASE_URI: postgresql://home_server_mcp:${{MCP_PASSWORD}}@postgres:5432/homeserver
    ports:
      - "127.0.0.1:8000:8000"
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped
"""


class Failure(Exception):
    pass


def run(*command, **options):
    result = subprocess.run(command, capture_output=True, text=True, **options)
    if result.returncode:
        details = (result.stderr.strip() or result.stdout.strip())[-1500:]
        raise Failure(f"Hiba: {' '.join(map(str, command[:4]))}\n{details}")
    return result.stdout


def succeeds(*command):
    try:
        return subprocess.run(command, capture_output=True).returncode == 0
    except FileNotFoundError:
        return False


def step(text):
    print(f"\n== {text}", flush=True)


def write(path, text, mode):
    temporary = path.with_name(f"{path.name}.uj")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    temporary.replace(path)


# --- Ellenőrzés -----------------------------------------------------------------


def os_release():
    lines = Path("/etc/os-release").read_text().splitlines()
    return {name: value.strip('"') for name, value in (line.split("=", 1) for line in lines if "=" in line)}


def port_is_free(port):
    with socket.socket() as probe:
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            probe.bind(("0.0.0.0", port))
        except OSError:
            return False
    return True


def problems():
    """Ami miatt a telepítés el sem indulhat. Eddig a pontig semmi sem változik a gépen."""
    found = []
    system = os_release()
    if system.get("ID") not in ("debian", "ubuntu"):
        found.append("Debian, Ubuntu vagy 64 bites Raspberry Pi OS kell hozzá.")
    if platform.machine() not in ("aarch64", "x86_64"):
        found.append(f"64 bites rendszer kell hozzá, ez pedig {platform.machine()}.")
    if not Path("/run/systemd/system").exists():
        found.append("Ezen a gépen nem fut systemd.")
    if SETTINGS.exists():
        return found

    if GATEWAY_CONFIG.exists():
        found.append("Ezen a gépen már van kézzel telepített Home Server átjáró.")
    if succeeds("docker", "info"):
        names = run("docker", "ps", "-a", "--format", "{{.Names}}").split()
        taken = [name for name in names if "portainer" in name or name.startswith(f"{STACK}-")]
        if taken:
            found.append(f"Ezek a konténerek már léteznek: {', '.join(taken)}.")
    busy = [str(port) for port in (5432, 8000, 8092, GATEWAY_PORT, 9010, 9011, PORTAINER_PORT)
            if not port_is_free(port)]
    if busy:
        found.append(f"Ezeket a portokat már más használja: {', '.join(busy)}.")
    if ROOT.exists() and any(ROOT.iterdir()):
        found.append(f"A(z) {ROOT} mappában már vannak adatok, de a jelszavaik ({SETTINGS}) hiányoznak.")
    free = shutil.disk_usage("/srv" if Path("/srv").exists() else "/").free // GB
    if free < MIN_FREE_GB:
        found.append(f"Kevés a hely: {free} GB szabad, legalább {MIN_FREE_GB} GB kell.")
    return found


# --- Docker és Portainer --------------------------------------------------------


def install_docker():
    environment = {**os.environ, "DEBIAN_FRONTEND": "noninteractive"}
    run("apt-get", "update", env=environment)
    run("apt-get", "install", "-y", "ca-certificates", "curl", "openssl", "iptables", env=environment)
    if succeeds("docker", "compose", "version"):
        print("A Docker már fent van.")
        return
    system = os_release()
    source = f"https://download.docker.com/linux/{system['ID']}"
    key = Path("/etc/apt/keyrings/docker.asc")
    key.parent.mkdir(mode=0o755, exist_ok=True)
    run("curl", "-fsSL", "--retry", "3", f"{source}/gpg", "-o", str(key))
    key.chmod(0o644)
    architecture = run("dpkg", "--print-architecture").strip()
    Path("/etc/apt/sources.list.d/docker.list").write_text(
        f"deb [arch={architecture} signed-by={key}] {source} {system['VERSION_CODENAME']} stable\n")
    run("apt-get", "update", env=environment)
    run("apt-get", "install", "-y", "docker-ce", "docker-ce-cli", "containerd.io",
        "docker-compose-plugin", env=environment)
    run("systemctl", "enable", "--now", "docker")


class Portainer:
    """A Portainer API-ja. Csak a saját gépen beszélünk vele, ezért elég az önaláírt tanúsítvány."""

    def __init__(self, password, setup_token):
        self.password = password
        self.setup_token = setup_token
        self.context = ssl.create_default_context()
        self.context.check_hostname = False
        self.context.verify_mode = ssl.CERT_NONE
        self.jwt = None

    def call(self, method, path, body=None, content_type="application/json", missing_ok=False):
        connection = http.client.HTTPSConnection("127.0.0.1", PORTAINER_PORT, timeout=900, context=self.context)
        headers = {"Content-Type": content_type} if body is not None else {}
        if self.jwt:
            headers["Authorization"] = f"Bearer {self.jwt}"
        else:
            headers["X-Setup-Token"] = self.setup_token
        data = json.dumps(body) if content_type == "application/json" and body is not None else body
        try:
            connection.request(method, f"/api{path}", data, headers)
            reply = connection.getresponse()
            text = reply.read().decode()
        finally:
            connection.close()
        if missing_ok and reply.status == 404:
            return None
        if reply.status >= 300:
            raise Failure(f"A Portainer hibát jelzett ({method} {path}, {reply.status}): {text[:800]}")
        return json.loads(text) if text else {}

    def wait(self):
        for _ in range(90):
            try:
                self.call("GET", "/system/status")
                return
            except (OSError, http.client.HTTPException, Failure):
                time.sleep(1)
        raise Failure("A Portainer nem indult el. Napló: docker logs portainer-portainer-1")

    def login(self):
        account = {"username": "admin", "password": self.password}
        if self.call("GET", "/users/admin/check", missing_ok=True) is None:
            self.call("POST", "/users/admin/init", account)
        try:
            self.jwt = self.call("POST", "/auth", account)["jwt"]
        except Failure:
            raise Failure("Nem tudok belépni a Portainerbe. Ha ott megváltoztattad az admin jelszavát, "
                          f"írd be az újat ide: {SETTINGS} (portainer).") from None

    def environment_id(self):
        for item in self.call("GET", "/endpoints"):
            if item["URL"].startswith("unix://"):
                return item["Id"]
        boundary = secrets.token_hex(16)
        fields = {"Name": "local", "EndpointCreationType": "1"}
        body = "".join(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'
                       for name, value in fields.items()) + f"--{boundary}--\r\n"
        return self.call("POST", "/endpoints", body, f"multipart/form-data; boundary={boundary}")["Id"]

    def deploy(self, name, text, variables):
        endpoint = self.environment_id()
        env = [{"name": key, "value": value} for key, value in variables.items()]
        stack = next((item for item in self.call("GET", "/stacks") if item["Name"] == name), None)
        if stack:
            self.call("PUT", f"/stacks/{stack['Id']}?endpointId={endpoint}",
                      {"stackFileContent": text, "env": env, "prune": False, "pullImage": True})
        else:
            stack = self.call("POST", f"/stacks/create/standalone/string?endpointId={endpoint}",
                              {"name": name, "stackFileContent": text, "env": env})
        self.wait_for_stack(stack["Id"])

    def wait_for_stack(self, number):
        """A Portainer a háttérben indítja a stacket, ezért a válasza után még várni kell."""
        for _ in range(900):
            stack = self.call("GET", f"/stacks/{number}")
            if stack["Status"] == STACK_ACTIVE:
                return
            if stack["Status"] == STACK_ERROR:
                history = stack.get("DeploymentStatus") or [{}]
                raise Failure(f"A Portainer nem tudta elindítani a stacket: {history[-1].get('Message', '')[:800]}")
            time.sleep(2)
        raise Failure("A stack fél óra alatt sem indult el. Nézd meg a Portainerben.")


# --- Telepítés ------------------------------------------------------------------


def load_settings():
    if SETTINGS.exists():
        return json.loads(SETTINGS.read_text())
    settings = {name: secrets.token_urlsafe(24) for name in ("portainer", "setup_token", "postgres", "minio", "mcp")}
    SETTINGS_DIR.mkdir(mode=0o700, exist_ok=True)
    write(SETTINGS, json.dumps(settings, indent=2), 0o600)
    return settings


def copy_program():
    source = Path(__file__).resolve().parent
    PROGRAM_DIR.mkdir(mode=0o755, exist_ok=True)
    if source != PROGRAM_DIR:
        for name in FILES:
            shutil.copyfile(source / name, PROGRAM_DIR / name)
    write(COMMAND, f'#!/bin/sh\nexec /usr/bin/python3 -I {PROGRAM_DIR}/home-server.py "$@"\n', 0o755)
    COMMAND.chmod(0o755)


def prepare_database(settings):
    """Az AI-hoz (MCP) külön felhasználó kell, amely az adatbázis szerint is csak olvashat."""
    container = f"{STACK}-postgres-1"
    for _ in range(90):
        if succeeds("docker", "exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "homeserver"):
            break
        time.sleep(1)
    else:
        raise Failure(f"A PostgreSQL nem indult el. Napló: docker logs {container}")
    # A jelszó a bemeneten megy át, így nem látszik a folyamatok között. Csak betű, szám, - és _ van benne.
    run("docker", "exec", "-i", container, "psql", "-v", "ON_ERROR_STOP=1", "-q", "-U", "homeserver", input=f"""
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'home_server_mcp') THEN
    CREATE ROLE home_server_mcp LOGIN;
  END IF;
END $$;
ALTER ROLE home_server_mcp PASSWORD '{settings["mcp"]}';
ALTER ROLE home_server_mcp SET default_transaction_read_only = on;
GRANT pg_read_all_data, pg_read_all_stats TO home_server_mcp;
""")
    # Az első induláskor ez a felhasználó még nem létezett.
    run("docker", "restart", f"{STACK}-mcp-1")


def component(name, *arguments):
    run("/usr/bin/python3", "-I", str(PROGRAM_DIR / name), *arguments)


def local_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("192.0.2.1", 9))
            return probe.getsockname()[0]
        except OSError:
            return "ismeretlen"


def make_token():
    output = run("/usr/bin/python3", "-I", str(PROGRAM_DIR / f"{GATEWAY}.py"), "uj-token")
    return re.search(r"^hs1_[\w-]+$", output, re.MULTILINE).group()


def show_connection(token):
    print("\nAz asztali alkalmazásban, a Beállításokban ezt a kettőt add meg:\n")
    print(f"  IP-cím:  {local_address()}")
    print(f"  Token:   {token}\n")
    print("A token olyan, mint egy jelszó, és csak most látható. Újat ezzel kérhetsz: sudo home-server uj-token")


def install():
    step("A gép ellenőrzése")
    found = problems()
    if found:
        raise Failure("\n".join(found) + "\nNem változtattam semmin.")
    print("Rendben.")

    step("Docker")
    install_docker()

    settings = load_settings()
    copy_program()
    ROOT.mkdir(mode=0o711, exist_ok=True)

    step("Portainer")
    write(PORTAINER_COMPOSE, PORTAINER_TEXT, 0o644)
    run("docker", "compose", "-f", str(PORTAINER_COMPOSE), "up", "-d", "--pull", "always",
        env={**os.environ, "SETUP_TOKEN": settings["setup_token"]})
    portainer = Portainer(settings["portainer"], settings["setup_token"])
    portainer.wait()
    portainer.login()

    step("PostgreSQL, MinIO és MCP (a letöltés eltarthat néhány percig)")
    portainer.deploy(STACK, STACK_TEXT, {
        "POSTGRES_PASSWORD": settings["postgres"],
        "MINIO_PASSWORD": settings["minio"],
        "MCP_PASSWORD": settings["mcp"],
    })
    prepare_database(settings)

    step("Átjáró az asztali alkalmazáshoz")
    component(f"{GATEWAY}.py", "telepites")
    check_services()

    step("Node.js projektek futtatója")
    try:
        component("home-server-projektek.py", "telepites")
    except Failure as problem:
        # Enélkül is használható a szerver, a parancs újra futtatható.
        print(f"Ez most nem sikerült, de a többi működik. Később futtasd újra: sudo home-server telepites\n{problem}")

    first = not json.loads(GATEWAY_CONFIG.read_text())["token_sha256"]
    print("\nKész, a szerver fut.")
    if first:
        show_connection(make_token())
    else:
        print("A korábbi token változatlanul érvényes.")
    print(f"\nPortainer: https://{local_address()}:{PORTAINER_PORT} (belépés: sudo home-server jelszavak)")


def check_services():
    """Az átjárón és minden kötelező szolgáltatáson végigmegy, és csak akkor enged tovább, ha mind fut."""
    services = json.loads(GATEWAY_CONFIG.read_text())["services"]
    waiting = {"Átjáró": GATEWAY_PORT, **{SERVICE_NAMES[name]: services[name]["port"]
                                         for name in ("postgres", "minio", "mcp")}}
    for _ in range(60):
        waiting = {label: port for label, port in waiting.items() if port_is_free(port)}
        if not waiting:
            return
        time.sleep(1)
    raise Failure(f"Nem indult el: {', '.join(waiting)}. Napló: sudo journalctl -u {GATEWAY} -n 50, "
                  "illetve a Portainerben a konténereknél.")


def need_install():
    if not SETTINGS.exists() or not GATEWAY_CONFIG.exists():
        raise Failure("A szerver még nincs telepítve: sudo home-server telepites")


def new_token():
    need_install()
    show_connection(make_token())


def passwords():
    need_install()
    settings = json.loads(SETTINGS.read_text())
    print(f"Portainer    https://{local_address()}:{PORTAINER_PORT}   admin   {settings['portainer']}")
    print(f"MinIO        homeserver   {settings['minio']}")
    print(f"PostgreSQL   homeserver   {settings['postgres']}")


def status():
    need_install()
    services = json.loads(GATEWAY_CONFIG.read_text())["services"]
    active = succeeds("systemctl", "is-active", GATEWAY)
    print(f"{'Átjáró':<20}{'fut' if active else 'NEM FUT'}")
    print(f"{'Portainer':<20}{'NEM FUT' if port_is_free(PORTAINER_PORT) else 'fut'}")
    for name, label in SERVICE_NAMES.items():
        if name in services:
            print(f"{label:<20}{'NEM FUT' if port_is_free(services[name]['port']) else 'fut'}")
        else:
            print(f"{label:<20}nincs telepítve")


def torrent():
    need_install()
    component("home-server-torrent.py", "telepites")
    print("A torrent kliens fut. Az alkalmazásban kapcsolódj újra.")


def uninstall():
    need_install()
    for name in ("home-server-torrent.py", "home-server-projektek.py", f"{GATEWAY}.py"):
        component(name, "eltavolitas")
    for project in (STACK, "portainer"):
        ids = run("docker", "ps", "-aq", "--filter", f"label=com.docker.compose.project={project}").split()
        if ids:
            run("docker", "stop", *ids)
            run("docker", "rm", *ids)
    COMMAND.unlink(missing_ok=True)
    shutil.rmtree(PROGRAM_DIR, ignore_errors=True)
    print(f"A szerver leállt. Megmaradtak: {ROOT}, /srv/projektek, /srv/torrent, {SETTINGS} és a Docker.")
    print("Új telepítés után a régi adatok újra elérhetők, de új token kell.")


def main():
    actions = {"telepites": install, "allapot": status, "uj-token": new_token,
               "jelszavak": passwords, "torrent": torrent, "eltavolitas": uninstall}
    parser = argparse.ArgumentParser(prog="home-server", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("parancs", choices=actions)
    command = parser.parse_args().parancs
    if os.geteuid() != 0:
        sys.exit("Rendszergazdai jog kell hozzá: sudo.")
    try:
        actions[command]()
    except Failure as problem:
        sys.exit(f"\n{problem}")


if __name__ == "__main__":
    main()

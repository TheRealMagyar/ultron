#!/usr/bin/env python3
"""Ultron, server version.

  sudo home-server check       can this machine be used (changes nothing)
  sudo home-server install     install, or update to the version of the package
  sudo home-server status      what is running and what is not
  sudo home-server new-token   new token for the desktop app (the old one stops working)
  sudo home-server passwords   logins of Portainer, MinIO and PostgreSQL
  sudo home-server admin-key   registration key for the first admin of the website
  sudo home-server torrent     install the torrent client (reserves 15 GB)
  sudo home-server domain --web ADDRESS [--app ADDRESS] [--databases DOMAIN]
                               reach the server on your own domain through Cloudflare
  sudo home-server uninstall   stop everything, the files and the database are kept

The installation sets up Docker and Portainer, creates the "home_db" stack in Portainer
(PostgreSQL, MinIO, PostgreSQL MCP), then starts the gateway, the Node.js project runner, the
website and the torrent client. "install --without-torrent" leaves out the last one.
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
GATEWAY_SCRIPT = "home-server-gateway.py"
PROJECTS_SCRIPT = "home-server-projects.py"
TORRENT_SCRIPT = "home-server-torrent.py"
TORRENT_COMPOSE = Path("/srv/torrent/compose.yaml")
WEB_SCRIPT = "home-server-web.py"
WEB_COMPOSE = Path("/srv/home-server-web/compose.yaml")
DOMAIN_SCRIPT = "home-server-domain.py"
DOMAIN_COMPOSE = Path("/srv/home-server-domain/compose.yaml")
PORTAINER_PORT = 9443
STACK = "home_db"
# Status codes of Portainer.
STACK_ACTIVE = 1
STACK_ERROR = 4
SERVICE_NAMES = {"postgres": "PostgreSQL", "minio": "MinIO", "mcp": "PostgreSQL MCP",
                 "projects": "Node.js projects", "torrent": "Torrent client"}
# The installer of the project runner needs this much free space.
MIN_FREE_GB = 15
GB = 1024 ** 3

FILES = ("home-server.py", GATEWAY_SCRIPT, PROJECTS_SCRIPT, "home-server-projects.js", TORRENT_SCRIPT,
         WEB_SCRIPT, "home-server-web.tgz", DOMAIN_SCRIPT)
ALIASES = {"ellenorzes": "check", "telepites": "install", "allapot": "status", "uj-token": "new-token",
           "jelszavak": "passwords", "eltavolitas": "uninstall"}

PORTAINER_TEXT = f"""name: portainer
services:
  portainer:
    image: portainer/portainer-ce:lts
    environment:
      # While there is no admin user, one can be created only with this.
      PORTAINER_SETUP_TOKEN: ${{SETUP_TOKEN}}
    ports:
      - "{PORTAINER_PORT}:9443"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - {ROOT}/portainer:/data
    restart: unless-stopped
"""

# Every port is reachable only inside the machine, from outside the encrypted port of the gateway is the way in.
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

  # A maintained fork of MinIO with the same API and data format.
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
        raise Failure(f"Error: {' '.join(map(str, command[:4]))}\n{details}")
    return result.stdout


def succeeds(*command):
    try:
        return subprocess.run(command, capture_output=True).returncode == 0
    except FileNotFoundError:
        return False


def step(text):
    print(f"\n== {text}", flush=True)


def write(path, text, mode):
    temporary = path.with_name(f"{path.name}.new")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    temporary.replace(path)


# --- Checks ---------------------------------------------------------------------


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
    """Reasons why the installation cannot start. Nothing changes on the machine up to this point."""
    found = []
    system = os_release()
    if system.get("ID") not in ("debian", "ubuntu"):
        found.append("Debian, Ubuntu or 64-bit Raspberry Pi OS is needed.")
    if platform.machine() not in ("aarch64", "x86_64"):
        found.append(f"A 64-bit system is needed, but this one is {platform.machine()}.")
    if not Path("/run/systemd/system").exists():
        found.append("systemd is not running on this machine.")
    if SETTINGS.exists():
        return found

    if GATEWAY_CONFIG.exists():
        found.append("This machine already has an Ultron gateway that was installed by hand.")
    if succeeds("docker", "info"):
        names = run("docker", "ps", "-a", "--format", "{{.Names}}").split()
        taken = [name for name in names if "portainer" in name or name.startswith(f"{STACK}-")]
        if taken:
            found.append(f"These containers already exist: {', '.join(taken)}.")
    busy = [str(port) for port in (5432, 8000, 8092, GATEWAY_PORT, 9010, 9011, PORTAINER_PORT)
            if not port_is_free(port)]
    if busy:
        found.append(f"These ports are already in use: {', '.join(busy)}.")
    if ROOT.exists() and any(ROOT.iterdir()):
        found.append(f"There is data in {ROOT}, but its passwords ({SETTINGS}) are missing.")
    free = shutil.disk_usage("/srv" if Path("/srv").exists() else "/").free // GB
    if free < MIN_FREE_GB:
        found.append(f"Not enough space: {free} GB free, at least {MIN_FREE_GB} GB needed.")
    return found


# --- Docker and Portainer -------------------------------------------------------


def install_docker():
    environment = {**os.environ, "DEBIAN_FRONTEND": "noninteractive"}
    run("apt-get", "update", env=environment)
    run("apt-get", "install", "-y", "ca-certificates", "curl", "openssl", "iptables", "e2fsprogs", env=environment)
    if succeeds("docker", "compose", "version"):
        print("Docker is already installed.")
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


def download(*command, **options):
    """Registries often drop a download for a moment, so one failure is not the end of the installation."""
    for wait in (5, 20, 60, None):
        try:
            return run(*command, **options)
        except Failure:
            if wait is None:
                raise
            print("The download failed, trying again.", flush=True)
            time.sleep(wait)


class Portainer:
    """The Portainer API. It is used only from the same machine, so the self-signed certificate is enough."""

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
            raise Failure(f"Portainer reported an error ({method} {path}, {reply.status}): {text[:800]}")
        return json.loads(text) if text else {}

    def wait(self):
        for _ in range(90):
            try:
                self.call("GET", "/system/status")
                return
            except (OSError, http.client.HTTPException, Failure):
                time.sleep(1)
        raise Failure("Portainer did not start. Log: docker logs portainer-portainer-1")

    def login(self):
        account = {"username": "admin", "password": self.password}
        if self.call("GET", "/users/admin/check", missing_ok=True) is None:
            self.call("POST", "/users/admin/init", account)
        try:
            self.jwt = self.call("POST", "/auth", account)["jwt"]
        except Failure:
            raise Failure("Signing in to Portainer failed. If you changed the admin password there, "
                          f"write the new one here: {SETTINGS} (portainer).") from None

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
        """Portainer starts the stack in the background, so its answer is not the end of it."""
        for _ in range(900):
            stack = self.call("GET", f"/stacks/{number}")
            if stack["Status"] == STACK_ACTIVE:
                return
            if stack["Status"] == STACK_ERROR:
                history = stack.get("DeploymentStatus") or [{}]
                raise Failure(f"Portainer could not start the stack: {history[-1].get('Message', '')[:800]}")
            time.sleep(2)
        raise Failure("The stack did not start within half an hour. Look at it in Portainer.")


# --- Installation ---------------------------------------------------------------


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
    """The AI (MCP) gets its own user, which the database itself allows only to read."""
    container = f"{STACK}-postgres-1"
    for _ in range(90):
        if succeeds("docker", "exec", container, "pg_isready", "-h", "127.0.0.1", "-U", "homeserver"):
            break
        time.sleep(1)
    else:
        raise Failure(f"PostgreSQL did not start. Log: docker logs {container}")
    # The password goes through the input, so it does not show in the process list. It has only letters, numbers, - and _.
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
    # At the first start this user did not exist yet.
    run("docker", "restart", f"{STACK}-mcp-1")


def component(name, *arguments):
    return run("/usr/bin/python3", "-I", str(PROGRAM_DIR / name), *arguments)


def optional_component(name, *arguments):
    """The server works without this part, so a problem here does not stop the installation."""
    try:
        component(name, *arguments)
        print("OK.")
    except Failure as problem:
        print(f"This part failed, but the rest works. Run it again later: sudo home-server install\n{problem}")


def interactive_component(name, *arguments):
    """For a part that shows something while it is still running."""
    if subprocess.run(["/usr/bin/python3", "-I", str(PROGRAM_DIR / name), *arguments]).returncode:
        sys.exit(1)


def local_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("192.0.2.1", 9))
            return probe.getsockname()[0]
        except OSError:
            return "unknown"


def make_token():
    output = run("/usr/bin/python3", "-I", str(PROGRAM_DIR / GATEWAY_SCRIPT), "new-token")
    return re.search(r"^hs1_[\w-]+$", output, re.MULTILINE).group()


def show_connection(token):
    print("\nEnter these two in the Settings of the desktop app:\n")
    print(f"  IP address:  {local_address()}")
    print(f"  Token:       {token}\n")
    print("The token is like a password, and it is shown only now. Get a new one with: sudo home-server new-token")


def install(args):
    step("Checking the machine")
    found = problems()
    if found:
        raise Failure("\n".join(found) + "\nNothing was changed.")
    print("OK.")

    step("Docker")
    install_docker()

    settings = load_settings()
    if args.without_torrent:
        settings["without_torrent"] = True
        write(SETTINGS, json.dumps(settings, indent=2), 0o600)
    copy_program()
    ROOT.mkdir(mode=0o711, exist_ok=True)

    step("Portainer")
    write(PORTAINER_COMPOSE, PORTAINER_TEXT, 0o644)
    download("docker", "compose", "-f", str(PORTAINER_COMPOSE), "up", "-d", "--pull", "always",
             env={**os.environ, "SETUP_TOKEN": settings["setup_token"]})
    portainer = Portainer(settings["portainer"], settings["setup_token"])
    portainer.wait()
    portainer.login()

    step("PostgreSQL, MinIO and MCP (the download can take a few minutes)")
    for image in re.findall(r"^ +image: (\S+)$", STACK_TEXT, re.MULTILINE):
        download("docker", "pull", "--quiet", image)
    portainer.deploy(STACK, STACK_TEXT, {
        "POSTGRES_PASSWORD": settings["postgres"],
        "MINIO_PASSWORD": settings["minio"],
        "MCP_PASSWORD": settings["mcp"],
    })
    prepare_database(settings)

    step("Gateway for the desktop app")
    component(GATEWAY_SCRIPT, "install")
    check_services()

    step("Node.js project runner")
    optional_component(PROJECTS_SCRIPT, "install")

    if not settings.get("without_torrent"):
        step("Torrent client")
        optional_component(TORRENT_SCRIPT, "manager" if TORRENT_COMPOSE.exists() else "install")

    # After the torrent client, because the website connects to it too.
    step("Website")
    optional_component(WEB_SCRIPT, "install")

    first = not json.loads(GATEWAY_CONFIG.read_text())["token_sha256"]
    print("\nDone, the server is running.")
    if first:
        show_connection(make_token())
    else:
        print("The earlier token still works.")
    show_website()
    print(f"\nPortainer: https://{local_address()}:{PORTAINER_PORT} (login: sudo home-server passwords)")


def show_website():
    if not WEB_COMPOSE.exists():
        return
    print("\nWebsite:\n")
    try:
        print(component(WEB_SCRIPT, "admin-key").strip())
    except Failure:
        # There is an admin already, so there is no key to show.
        print(component(WEB_SCRIPT, "status").strip())


def check_services():
    """Goes through the gateway and every required service, and passes only when all of them run."""
    services = json.loads(GATEWAY_CONFIG.read_text())["services"]
    waiting = {"Gateway": GATEWAY_PORT, **{SERVICE_NAMES[name]: services[name]["port"]
                                          for name in ("postgres", "minio", "mcp")}}
    for _ in range(60):
        waiting = {label: port for label, port in waiting.items() if port_is_free(port)}
        if not waiting:
            return
        time.sleep(1)
    raise Failure(f"Did not start: {', '.join(waiting)}. Log: sudo journalctl -u {GATEWAY} -n 50, "
                  "or the containers in Portainer.")


def need_install():
    if not SETTINGS.exists() or not GATEWAY_CONFIG.exists():
        raise Failure("The server is not installed yet: sudo home-server install")


def check(_args):
    found = problems()
    if found:
        raise Failure("\n".join(found))
    print("Everything is ready for the installation.")


def new_token(_args):
    need_install()
    show_connection(make_token())


def passwords(_args):
    need_install()
    settings = json.loads(SETTINGS.read_text())
    print(f"Portainer    https://{local_address()}:{PORTAINER_PORT}   admin   {settings['portainer']}")
    print(f"MinIO        homeserver   {settings['minio']}")
    print(f"PostgreSQL   homeserver   {settings['postgres']}")


def status(_args):
    need_install()
    services = json.loads(GATEWAY_CONFIG.read_text())["services"]
    active = succeeds("systemctl", "is-active", GATEWAY)
    print(f"{'Gateway':<20}{'running' if active else 'NOT RUNNING'}")
    print(f"{'Portainer':<20}{'NOT RUNNING' if port_is_free(PORTAINER_PORT) else 'running'}")
    for name, label in SERVICE_NAMES.items():
        if name in services:
            print(f"{label:<20}{'NOT RUNNING' if port_is_free(services[name]['port']) else 'running'}")
        else:
            print(f"{label:<20}not installed")
    if WEB_COMPOSE.exists():
        print(component(WEB_SCRIPT, "status").strip())
    if DOMAIN_COMPOSE.exists():
        print(component(DOMAIN_SCRIPT, "status").strip())


def admin_key(_args):
    need_install()
    interactive_component(WEB_SCRIPT, "admin-key")


def domain(args):
    need_install()
    app = ["--app", args.app] if args.app else []
    databases = ["--databases", args.databases] if args.databases else []
    interactive_component(DOMAIN_SCRIPT, "install", "--web", args.web, *app, *databases)


def torrent(_args):
    need_install()
    component(TORRENT_SCRIPT, "install")
    settings = load_settings()
    if settings.pop("without_torrent", None):
        write(SETTINGS, json.dumps(settings, indent=2), 0o600)
    # The website shows the torrents only if it was installed after them.
    if WEB_COMPOSE.exists():
        component(WEB_SCRIPT, "install")
    print("The torrent client is running. Reconnect in the app.")


def uninstall(_args):
    need_install()
    for name in (DOMAIN_SCRIPT, WEB_SCRIPT, TORRENT_SCRIPT, PROJECTS_SCRIPT, GATEWAY_SCRIPT):
        component(name, "uninstall")
    for project in (STACK, "portainer"):
        ids = run("docker", "ps", "-aq", "--filter", f"label=com.docker.compose.project={project}").split()
        if ids:
            run("docker", "stop", *ids)
            run("docker", "rm", *ids)
    COMMAND.unlink(missing_ok=True)
    shutil.rmtree(PROGRAM_DIR, ignore_errors=True)
    print(f"The server is stopped. Kept: {ROOT}, /srv/projektek, /srv/torrent, "
          f"/srv/home-server-web, {SETTINGS} and Docker.")
    print("After a new installation the old data is available again, but a new token is needed.")


def main():
    parser = argparse.ArgumentParser(prog="home-server", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", metavar="COMMAND", required=True)
    for name, action in (("check", check), ("install", install), ("status", status), ("new-token", new_token),
                         ("passwords", passwords), ("admin-key", admin_key), ("torrent", torrent),
                         ("domain", domain), ("uninstall", uninstall)):
        commands.add_parser(name).set_defaults(action=action)
    commands.choices["install"].add_argument("--without-torrent", action="store_true",
                                             help="do not install the torrent client")
    commands.choices["domain"].add_argument("--web", required=True, help="address of the website")
    commands.choices["domain"].add_argument("--app", help="address of the desktop app")
    commands.choices["domain"].add_argument(
        "--databases", metavar="DOMAIN", help="domain whose free names can be given to databases")
    # The old Hungarian command names keep working.
    arguments = [ALIASES.get(name, name) for name in sys.argv[1:2]] + sys.argv[2:]
    args = parser.parse_args(arguments)
    if os.geteuid() != 0:
        sys.exit("This needs administrator rights: run it with sudo.")
    try:
        args.action(args)
    except Failure as problem:
        sys.exit(f"\n{problem}")


if __name__ == "__main__":
    main()

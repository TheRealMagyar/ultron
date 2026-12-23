#!/usr/bin/env python3
"""The Ultron website on the Raspberry Pi.

  sudo python3 home-server-web.py check       only check whether it can be installed
  sudo python3 home-server-web.py install     install or update
  sudo home-server-web status                 is it running
  sudo home-server-web admin-key              the registration key of the first admin
  sudo home-server-web password NAME    a link for a new password, works once
  sudo home-server-web two-factor-off NAME    switch off two-factor sign-in for a user
  sudo home-server-web uninstall              stop it, the users are kept

For the installation, the file home-server-web.tgz must be in the same folder.

The users and their rights go into the existing PostgreSQL, into a separate database with a
separate user. The other databases and the home_db containers are not touched. A second user,
home_server_reader, can read the tables of every database, for the queries of the phone app. The gateway
(home-server-gateway) must be installed first.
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
READER = "home_server_reader"
PORT = 8088
ALIASES = {"ellenorzes": "check", "telepites": "install", "allapot": "status", "admin-kulcs": "admin-key",
           "jelszo": "password", "eltavolitas": "uninstall"}
# A separate user, so that it cannot read the settings of the torrent client (1000) either.
OWNER = 10088
KEEP_FREE_GB = 5
GB = 1024 ** 3

# The same Node.js 24 LTS image as the project runner, so there is no second one to download.
DOCKER_IMAGE = (
    "public.ecr.aws/docker/library/node"
    "@sha256:d1ad65ef0c4244223de9fb5fb5752cf756231585484fd1de67e1d66e156ca4c5"
)

# Without I, L, O and U, so that letters and numbers cannot be mixed up.
KEY_LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


class Failure(Exception):
    pass


def compose_text(torrents):
    # rslave: after the torrent space is resized, the website must see the new disk image too.
    torrent_volume = f"\n      - {TORRENT}:{TORRENT}:ro,rslave" if torrents else ""
    return f"""name: weboldal
services:
  web:
    image: {DOCKER_IMAGE}
    command: ["node", "--max-old-space-size=512", "/app/indit.mjs"]
    init: true
    user: "{OWNER}:{OWNER}"
    # MinIO, PostgreSQL and the torrent client can be reached only from inside the Pi.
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
    # If the Pi runs out of memory, the kernel should stop this and not the database.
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
        raise Failure(f"Error: {' '.join(map(str, command[:4]))}\n{result.stderr.strip()[-1500:]}")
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


def write(path, text, mode, owner=0):
    temporary = path.with_name(f"{path.name}.new")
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


# --- Database -------------------------------------------------------------------


def psql(container, database, script, **variables):
    """The commands go through the input, so the password does not show in the process list."""
    user = gateway_services()["postgres"]["login"]["user"]
    options = [option for name, value in variables.items() for option in ("-v", f"{name}={value}")]
    return run("docker", "exec", "-i", container, "psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1",
               *options, "-U", user, "-d", database, input=script).strip()


def prepare_database(container, password, reader_password):
    # The passwords have only letters, numbers, - and _ in it.
    main = gateway_services()["postgres"]["login"]["database"]
    psql(container, main, f"""
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '{DATABASE}') THEN
    CREATE ROLE {DATABASE};
  END IF;
END $$;
ALTER ROLE {DATABASE} LOGIN PASSWORD '{password}';
""")
    # Queries typed by hand in the phone app run as this user, which can read the tables and nothing else.
    psql(container, main, f"""
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '{READER}') THEN
    CREATE ROLE {READER};
  END IF;
END $$;
ALTER ROLE {READER} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 5 PASSWORD '{reader_password}';
ALTER ROLE {READER} SET default_transaction_read_only = on;
GRANT pg_read_all_data TO {READER};
""")
    if not psql(container, main, f"SELECT 1 FROM pg_database WHERE datname = '{DATABASE}';"):
        psql(container, main, f"CREATE DATABASE {DATABASE} OWNER {DATABASE};")
    psql(container, main, f"REVOKE ALL ON DATABASE {DATABASE} FROM PUBLIC;")


# --- Installation ---------------------------------------------------------------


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
        found.append("Install home-server-gateway first, the logins of the services come from it.")
    if not package().exists():
        found.append(f"The file {NAME}.tgz is missing next to this script.")
    if not succeeds("docker", "compose", "version"):
        found.append("docker compose is missing.")
    elif not succeeds("docker", "exec", args.postgres_container, "true"):
        found.append(f"The container {args.postgres_container} is not running.")
    port = chosen_port(args)
    ours = COMPOSE.exists() and str(port) == load_settings().get("PORT")
    if not ours and not port_is_free(port):
        found.append(f"Port {port} is already in use. Choose another one with: --port NUMBER")
    free = shutil.disk_usage(ROOT.parent).free // GB
    if free < KEEP_FREE_GB:
        found.append(f"Not enough space: {free} GB free, {KEEP_FREE_GB} GB needed.")
    return found


def local_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("192.0.2.1", 9))
            return probe.getsockname()[0]
        except OSError:
            raise Failure("The IP address of this machine is unknown. Is it connected to the network?") from None


def new_key():
    return "-".join("".join(secrets.choice(KEY_LETTERS) for _ in range(4)) for _ in range(4))


def make_settings(args, services, torrents):
    previous = load_settings()
    port = chosen_port(args)
    password = previous.get("DATABASE_PASSWORD") or secrets.token_urlsafe(32)
    postgres, minio = services["postgres"], services["minio"]
    settings = {
        "PORT": str(port),
        # Otherwise it would get the name of the machine and listen only on that address.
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
    # The website opens these only for an admin with two-factor sign-in, in the phone app.
    settings |= {
        "POSTGRES_HOST": postgres["host"],
        "POSTGRES_PORT": str(postgres["port"]),
        "POSTGRES_USER": postgres["login"]["user"],
        "POSTGRES_PASSWORD": postgres["login"]["password"],
        "POSTGRES_READER": READER,
        "POSTGRES_READER_PASSWORD": previous.get("POSTGRES_READER_PASSWORD") or secrets.token_urlsafe(32),
    }
    if "projects" in services:
        projects = services["projects"]
        settings |= {
            "PROJECTS_URL": f"http://{projects['host']}:{projects['port']}",
            "PROJECTS_PASSWORD": projects["login"]["password"],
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
    """The program belongs to root, the website can only read it."""
    shutil.rmtree(NEW_CODE, ignore_errors=True)
    NEW_CODE.mkdir(mode=0o755)
    with tarfile.open(package()) as archive:
        for item in archive:
            parts = Path(item.name).parts
            if not (item.isfile() or item.isdir()) or parts[0] != NAME or ".." in parts:
                raise Failure(f"Unexpected file in the package: {item.name}")
            target = NEW_CODE.joinpath(*parts[1:])
            if item.isdir():
                target.mkdir(mode=0o755, parents=True, exist_ok=True)
                continue
            target.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
            with archive.extractfile(item) as source, target.open("wb") as file:
                shutil.copyfileobj(source, file)
            target.chmod(0o644)
    if not (NEW_CODE / "indit.mjs").exists():
        raise Failure("The package is incomplete.")


def site_works(port):
    for _ in range(60):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/login", timeout=5) as reply:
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
    prepare_database(args.postgres_container, settings["DATABASE_PASSWORD"], settings["POSTGRES_READER_PASSWORD"])

    if previous:
        compose("down")
    save_settings(settings)
    write(COMPOSE, compose_text(torrents), 0o644)
    shutil.rmtree(OLD_CODE, ignore_errors=True)
    if CODE.exists():
        CODE.rename(OLD_CODE)
    NEW_CODE.rename(CODE)
    try:
        download()
        compose("up", "-d")
        if not site_works(settings["PORT"]):
            log = subprocess.run(["docker", "compose", "-f", str(COMPOSE), "logs", "--no-color", "--tail", "20"],
                                 capture_output=True, text=True).stdout
            raise Failure(f"The website did not start properly.\n{log}")
    except Failure as problem:
        roll_back(previous)
        ending = "The previous version was restored." if previous else "It was stopped."
        raise Failure(f"{problem}\n{ending}") from None

    shutil.rmtree(OLD_CODE, ignore_errors=True)
    source = Path(__file__).resolve()
    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    print(f"The website is running: {settings['SITE_URL']}")
    if not has_admin(args.postgres_container):
        print(f"Get the registration key of the first admin with: sudo {NAME} admin-key")


def roll_back(previous):
    subprocess.run(["docker", "compose", "-f", str(COMPOSE), "down"], capture_output=True)
    shutil.rmtree(CODE, ignore_errors=True)
    if not previous:
        # The settings are kept, they contain the password of the database.
        COMPOSE.unlink()
        return
    if OLD_CODE.exists():
        OLD_CODE.rename(CODE)
    write(COMPOSE, previous[0], 0o644)
    write(SETTINGS, previous[1], 0o600, OWNER)
    compose("up", "-d")


# --- Management -----------------------------------------------------------------


def need_install():
    if not COMPOSE.exists():
        raise Failure("The website is not installed yet, run: install")


def has_admin(container):
    return psql(container, DATABASE,
                "SELECT EXISTS (SELECT FROM users u JOIN ranks r ON r.id = u.rank_id WHERE r.admin);") == "t"


def admin_key(args):
    need_install()
    if has_admin(args.postgres_container):
        raise Failure(f"There is an admin already, so the key no longer works. For a forgotten password: sudo {NAME} password NAME")
    settings = load_settings()
    print("Register with this key. It stops working after the first registration.\n")
    print(f"  Address:  {settings['SITE_URL']}/register")
    print(f"  Key:      {settings['ADMIN_KEY']}")


def reset_link(args):
    need_install()
    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    found = psql(args.postgres_container, DATABASE, f"""
INSERT INTO resets (token_hash, user_id, expires_at)
SELECT '{digest}', id, now() + interval '1 hour' FROM users WHERE lower(username) = lower(:'name')
RETURNING 1;
""", name=args.name)
    if not found:
        raise Failure("There is no user with this name.")
    print("This link sets a new password. It works once, within one hour:\n")
    print(f"  {load_settings()['SITE_URL']}/reset?token={token}")


def two_factor_off(args):
    """For someone who lost both the phone and the recovery codes. The password stays the same."""
    need_install()
    if not psql(args.postgres_container, DATABASE, """
SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'totp_secret';
"""):
        raise Failure("The installed website does not support two-factor sign-in yet, update it first.")
    found = psql(args.postgres_container, DATABASE, """
BEGIN;
UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_last_step = 0
WHERE lower(username) = lower(:'name') RETURNING 1;
DELETE FROM recovery_codes WHERE user_id IN (SELECT id FROM users WHERE lower(username) = lower(:'name'));
DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE lower(username) = lower(:'name'));
DELETE FROM logins WHERE user_id IN (SELECT id FROM users WHERE lower(username) = lower(:'name'));
COMMIT;
""", name=args.name)
    if not found:
        raise Failure("There is no user with this name.")
    print("Two-factor sign-in is off for this user, who is now signed out everywhere.")


def uninstall(_args):
    if COMPOSE.exists():
        compose("down")
        COMPOSE.unlink()
    for folder in (CODE, NEW_CODE, OLD_CODE):
        shutil.rmtree(folder, ignore_errors=True)
    PROGRAM.unlink(missing_ok=True)
    print(f"The website is stopped. The database {DATABASE} and the settings are kept: {SETTINGS}")


def status(_args):
    need_install()
    settings = load_settings()
    running = not port_is_free(int(settings["PORT"]))
    print(f"website             {'running' if running else 'NOT RUNNING'}   {settings['SITE_URL']}")


def check(args):
    found = problems(args)
    print("\n".join(found) if found else "Everything is ready for the installation.")


def port_number(value):
    if not re.fullmatch(r"\d{4,5}", value) or not 1024 <= int(value) <= 65535:
        raise argparse.ArgumentTypeError("a number between 1024 and 65535 is needed")
    return int(value)


def main():
    parser = argparse.ArgumentParser(description="The Ultron website")
    parser.add_argument("--postgres-container", default="home_db-postgres-1")
    commands = parser.add_subparsers(dest="command", metavar="COMMAND", required=True)
    for name, action, text in (("check", check, "only check whether it can be installed"),
                               ("install", install, "install or update")):
        command = commands.add_parser(name, help=text)
        command.add_argument("--port", type=port_number, help=f"{PORT} by default, the previous one when updating")
        command.set_defaults(action=action)
    commands.add_parser("status", help="is it running").set_defaults(action=status)
    commands.add_parser("admin-key", help="the registration key of the first admin").set_defaults(action=admin_key)
    reset = commands.add_parser("password", help="a link for a new password")
    reset.add_argument("name", metavar="NAME")
    reset.set_defaults(action=reset_link)
    two_factor = commands.add_parser("two-factor-off", help="switch off two-factor sign-in for a user")
    two_factor.add_argument("name", metavar="NAME")
    two_factor.set_defaults(action=two_factor_off)
    commands.add_parser("uninstall", help="stop it, the users are kept").set_defaults(action=uninstall)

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

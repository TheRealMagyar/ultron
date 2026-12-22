#!/usr/bin/env python3
"""Home Server gateway for the Raspberry Pi.

Makes the PostgreSQL and MinIO running on the Pi available to the Home Server
app through one encrypted port, with one token.

  sudo python3 home-server-gateway.py install   install or update
  sudo home-server-gateway status               what is running
  sudo home-server-gateway new-token            new token (the old one stops working at once)
  sudo home-server-gateway two-factor-off       turn off two-factor sign-in (lost phone)
  sudo home-server-gateway uninstall            remove the gateway

The service, the settings and the program keep their original name, home-server-atjaro,
so that existing installations can be updated.
"""

import argparse
import asyncio
import base64
import collections
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import socket
import ssl
import struct
import subprocess
import sys
import time
from pathlib import Path

NAME = "home-server-atjaro"
PROGRAM = Path("/usr/local/bin") / NAME
COMMAND = PROGRAM.with_name("home-server-gateway")
CONFIG_DIR = Path("/etc") / NAME
STATE_DIR = Path("/var/lib") / NAME
UNIT = Path("/etc/systemd/system") / f"{NAME}.service"
CREDENTIAL_FILES = ("config.json", "cert.pem", "key.pem")
ALIASES = {"telepites": "install", "allapot": "status", "uj-token": "new-token",
           "eltavolitas": "uninstall", "futtatas": "run"}

TOKEN_PREFIX = "hs1_"
SECRET_BYTES = 24
REQUEST_TIMEOUT = 10
MAX_WAITING = 32
CHUNK = 256 * 1024

TWO_FACTOR_FILE = "two-factor.json"
# The settings that Google Authenticator expects (RFC 6238).
CODE_SECONDS = 30
CODE_DIGITS = 6
PENDING_SECONDS = 15 * 60
# A remembered computer needs a code again after 30 days, the others after a day without use.
REMEMBER_SECONDS = 30 * 24 * 3600
SESSION_SECONDS = 24 * 3600
MAX_SESSIONS = 50
FREE_ATTEMPTS = 5
MAX_LOCK_SECONDS = 3600

# Databases with an own address: only the tunnel on this machine connects here.
DATABASES_FILE = "databases.json"
DATABASES_PORT = 8445
TUNNEL_CONFIG = Path("/srv/home-server-domain/config.json")
WEBSOCKET_ID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_FRAME = 64 * 1024 * 1024
MAX_STARTUP = 10000
MAX_REPLY = 64 * 1024
LOGIN_SECONDS = 20
MAX_LOGINS = 32
# Cloudflare closes a connection that is silent for 100 seconds.
PING_SECONDS = 30
# Request codes of the PostgreSQL protocol.
CANCEL_REQUEST = 80877102
ENCRYPTION_REQUESTS = (80877103, 80877104)

SYS = Path("/sys")
PROC = Path("/proc")
DATA_PATH = "/"
STATUS_CHECK_SECONDS = 2
# The processor load is the average of this many samples, about 10 seconds.
CPU_SAMPLES = 6
# Bits of the Raspberry Pi get_throttled value.
LOW_VOLTAGE_NOW = 1 << 0
SLOWED_NOW = 1 << 1 | 1 << 2 | 1 << 3

UNIT_TEXT = f"""[Unit]
Description=Home Server gateway
After=network-online.target docker.service
Wants=network-online.target

[Service]
ExecStart=/usr/bin/python3 -I {PROGRAM} run
{chr(10).join(f"LoadCredential={name}:{CONFIG_DIR}/{name}" for name in CREDENTIAL_FILES)}
DynamicUser=yes
StateDirectory={NAME}
StateDirectoryMode=0700
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
CapabilityBoundingSet=
MemoryMax=512M

[Install]
WantedBy=multi-user.target
"""


# --- Status of the Pi (read only) ----------------------------------------------


def read_first(pattern, base=10):
    """The number in the first readable /sys file that matches the pattern, or None."""
    for path in sorted(SYS.glob(pattern)):
        try:
            return int(path.read_text(), base)
        except (OSError, ValueError):
            continue
    return None


def read_low_voltage_alarm():
    for name in sorted(SYS.glob("class/hwmon/hwmon*/name")):
        try:
            if name.read_text().strip() == "rpi_volt":
                return (name.parent / "in0_lcrit_alarm").read_text().strip() == "1"
        except OSError:
            continue
    return None


class PowerMonitor:
    """A voltage drop can be short, so looking only at the time of a request is not enough.

    The get_throttled file in /sys does not show earlier drops, so they are remembered here.
    """

    def __init__(self):
        self.started = time.monotonic()
        self.last_low = None

    def read(self):
        flags = read_first("devices/platform/soc*/*firmware/get_throttled", 16)
        alarm = read_low_voltage_alarm()
        if flags is None and alarm is None:
            return None
        flags = flags or 0
        now = time.monotonic()
        low = bool(alarm) or bool(flags & LOW_VOLTAGE_NOW)
        if low:
            self.last_low = now
        return {
            "low_voltage": low,
            "low_voltage_seconds_ago": None if self.last_low is None else round(now - self.last_low),
            "watched_seconds": round(now - self.started),
            "slowed": bool(flags & SLOWED_NOW),
        }


class CpuMonitor:
    """The load is the difference of two samples, so sampling never stops."""

    def __init__(self):
        self.samples = collections.deque(maxlen=CPU_SAMPLES)

    def sample(self):
        try:
            line = (PROC / "stat").read_text().splitlines()[0]
            # user nice system idle iowait irq softirq steal; guest is already part of user.
            times = [int(value) for value in line.split()[1:9]]
            self.samples.append((sum(times), times[3] + times[4]))
        except (OSError, ValueError, IndexError):
            self.samples.clear()

    def percent(self):
        if len(self.samples) < 2:
            return None
        total = self.samples[-1][0] - self.samples[0][0]
        idle = self.samples[-1][1] - self.samples[0][1]
        if total <= 0:
            return None
        return round(min(max(100 * (1 - idle / total), 0), 100), 1)


async def watch(power, cpu):
    while True:
        power.read()
        cpu.sample()
        await asyncio.sleep(STATUS_CHECK_SECONDS)


def read_memory():
    try:
        lines = (PROC / "meminfo").read_text().splitlines()
        values = {name: int(rest.split()[0]) * 1024
                  for name, rest in (line.split(":", 1) for line in lines)}
        # The cache is freed when needed, so MemAvailable is the number that counts.
        return {"total": values["MemTotal"], "used": values["MemTotal"] - values["MemAvailable"]}
    except (OSError, ValueError, KeyError, IndexError):
        return None


def read_storage():
    disk = shutil.disk_usage(DATA_PATH)
    return {"total": disk.total, "used": disk.used, "free": disk.free}


def read_temperature():
    value = read_first("class/thermal/thermal_zone0/temp")
    return None if value is None else value / 1000


# --- Two-factor sign-in ----------------------------------------------------------


def make_code(secret, counter):
    digest = hmac.digest(base64.b32decode(secret), struct.pack(">Q", counter), "sha1")
    offset = digest[-1] & 15
    number = int.from_bytes(digest[offset:offset + 4], "big") & 0x7FFFFFFF
    return str(number % 10 ** CODE_DIGITS).zfill(CODE_DIGITS)


class TwoFactor:
    """The second step after the token: a code from an authenticator app.

    A computer that gave a good code gets a session key, and sends it with each request.
    """

    def __init__(self, directory, token_hash):
        self.path = directory / TWO_FACTOR_FILE
        self.token_hash = token_hash
        self.secret = None
        self.last_counter = 0
        self.remembered = {}
        self.sessions = {}
        self.pending = None
        self.failures = 0
        self.locked_until = 0
        # A damaged file must stop the service, not turn the protection off.
        if self.path.exists():
            saved = json.loads(self.path.read_text())
            self.secret = saved["secret"]
            self.last_counter = saved["last_counter"]
            self.remembered = saved["remembered"]
            make_code(self.secret, 0)

    @property
    def enabled(self):
        return self.secret is not None

    def save(self):
        write_private(self.path, json.dumps({
            "secret": self.secret, "last_counter": self.last_counter, "remembered": self.remembered}))

    def session_id(self, key):
        # The token is part of it, so a new token also ends every session.
        return hashlib.sha256(f"{self.token_hash}:{key}".encode()).hexdigest()

    def allows(self, key):
        if not self.enabled:
            return True
        session = self.session_id(key)
        if self.remembered.get(session, 0) > time.time():
            return True
        if self.sessions.get(session, 0) > time.monotonic():
            self.sessions[session] = time.monotonic() + SESSION_SECONDS
            return True
        return False

    def check(self, secret, code):
        """None if the code is good, otherwise the error reply. Each code works only once."""
        wait = self.locked_until - time.monotonic()
        if wait > 0:
            return {"ok": False, "error": "code-wait", "seconds": round(wait) + 1}
        now = int(time.time() // CODE_SECONDS)
        for counter in (now - 1, now, now + 1):
            if counter > self.last_counter and hmac.compare_digest(
                    make_code(secret, counter).encode(), str(code).encode()):
                self.last_counter = counter
                self.failures = 0
                return None
        self.failures += 1
        if self.failures >= FREE_ATTEMPTS:
            delay = min(60 * 2 ** min(self.failures - FREE_ATTEMPTS, 10), MAX_LOCK_SECONDS)
            self.locked_until = time.monotonic() + delay
        return {"ok": False, "error": "code-wrong"}

    def start_session(self, remember):
        key = secrets.token_hex(32)
        if remember:
            now = time.time()
            self.remembered = {name: end for name, end in self.remembered.items() if end > now}
            self.remembered[self.session_id(key)] = now + REMEMBER_SECONDS
            self.remembered = dict(list(self.remembered.items())[-MAX_SESSIONS:])
        else:
            now = time.monotonic()
            self.sessions = {name: end for name, end in self.sessions.items() if end > now}
            self.sessions[self.session_id(key)] = now + SESSION_SECONDS
            self.sessions = dict(list(self.sessions.items())[-MAX_SESSIONS:])
        self.save()
        return {"ok": True, "session": key}

    def login(self, code, remember):
        if not self.enabled:
            return {"ok": False, "error": "code-off"}
        return self.check(self.secret, code) or self.start_session(remember)

    def setup(self):
        if self.enabled:
            return {"ok": False, "error": "code-on"}
        self.pending = (base64.b32encode(secrets.token_bytes(20)).decode(), time.monotonic())
        return {"ok": True, "secret": self.pending[0]}

    def enable(self, code, remember):
        if self.enabled:
            return {"ok": False, "error": "code-on"}
        if not self.pending or time.monotonic() - self.pending[1] > PENDING_SECONDS:
            return {"ok": False, "error": "code-expired"}
        secret = self.pending[0]
        self.last_counter = 0
        if error := self.check(secret, code):
            return error
        self.pending = None
        self.secret = secret
        self.remembered = {}
        self.sessions = {}
        return self.start_session(remember)

    def disable(self, code):
        if not self.enabled:
            return {"ok": True}
        if error := self.check(self.secret, code):
            return error
        self.path.unlink(missing_ok=True)
        self.secret = None
        self.remembered = {}
        self.sessions = {}
        return {"ok": True}


# --- Databases on their own address ---------------------------------------------


class Refused(Exception):
    """The reason is sent to the client as a PostgreSQL error."""


class Addresses:
    """Which address leads to which database, and with which user."""

    def __init__(self, directory):
        self.path = directory / DATABASES_FILE
        self.items = json.loads(self.path.read_text()) if self.path.exists() else {}

    def save(self):
        write_private(self.path, json.dumps(self.items, indent=2))

    @staticmethod
    def domain():
        """The domain whose free names lead here, and the names that something else already uses."""
        try:
            rules = json.loads(TUNNEL_CONFIG.read_text())["ingress"]
        except (OSError, ValueError, KeyError):
            return None, []
        names = [rule["hostname"] for rule in rules if "hostname" in rule]
        wildcard = next((rule["hostname"][2:] for rule in rules
                         if rule.get("hostname", "").startswith("*.")
                         and rule["service"].endswith(f":{DATABASES_PORT}")), None)
        return wildcard, [name for name in names if not name.startswith("*.")]

    def list(self):
        domain, taken = self.domain()
        return {"ok": True, "domain": domain, "taken": taken,
                "addresses": [{"address": name, **item} for name, item in self.items.items()]}

    def set(self, address, database, user):
        """One address for each database. Without an address, the database can no longer be reached."""
        domain, taken = self.domain()
        if not all(isinstance(value, str) and value for value in (database, user)):
            return {"ok": False, "error": "address-invalid"}
        if address:
            if not domain:
                return {"ok": False, "error": "address-no-domain"}
            label = address.removesuffix(f".{domain}") if isinstance(address, str) else ""
            if label == address or not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label):
                return {"ok": False, "error": "address-invalid"}
            if address in taken or self.items.get(address, {}).get("database", database) != database:
                return {"ok": False, "error": "address-taken"}
        items = {name: item for name, item in self.items.items() if item["database"] != database}
        if address:
            items[address] = {"database": database, "user": user}
        self.items = items
        self.save()
        return {"ok": True}


class WebSocket:
    """The server side of a WebSocket (RFC 6455) that carries plain bytes."""

    def __init__(self, reader, writer):
        self.reader = reader
        self.writer = writer

    @staticmethod
    async def accept(reader, writer, known):
        """The address that the client asked for, or None if there is nothing to talk about."""
        head = (await reader.readuntil(b"\r\n\r\n")).decode("latin-1").split("\r\n")
        headers = {name.strip().lower(): value.strip()
                   for name, _, value in (line.partition(":") for line in head[1:])}
        address = headers.get("host", "").split(":")[0].lower()
        key = headers.get("sec-websocket-key")
        if address not in known or not key or headers.get("upgrade", "").lower() != "websocket":
            writer.write(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            await writer.drain()
            return None
        accepted = base64.b64encode(hashlib.sha1((key + WEBSOCKET_ID).encode()).digest()).decode()
        writer.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                      f"Sec-WebSocket-Accept: {accepted}\r\n\r\n").encode())
        await writer.drain()
        return address

    async def frames(self):
        """The received data. Large frames come in parts, so that they do not fill the memory."""
        while True:
            first, second = await self.reader.readexactly(2)
            size = second & 0x7F
            if size == 126:
                size = int.from_bytes(await self.reader.readexactly(2), "big")
            elif size == 127:
                size = int.from_bytes(await self.reader.readexactly(8), "big")
            if not second & 0x80 or size > MAX_FRAME:
                raise ValueError("frame")
            mask = await self.reader.readexactly(4)
            kind = first & 0x0F
            if kind >= 8:
                if size > 125:
                    raise ValueError("frame")
                data = unmask(await self.reader.readexactly(size), mask)
                if kind == 8:
                    return
                if kind == 9:
                    self.send(data, 10)
                continue
            while size:
                part = await self.reader.readexactly(min(size, CHUNK))
                size -= len(part)
                yield unmask(part, mask)

    def send(self, data, kind=2):
        size = len(data)
        if size < 126:
            head = bytes((0x80 | kind, size))
        elif size < 65536:
            head = bytes((0x80 | kind, 126)) + size.to_bytes(2, "big")
        else:
            head = bytes((0x80 | kind, 127)) + size.to_bytes(8, "big")
        self.writer.write(head + data)

    async def write(self, data):
        self.send(data)
        await self.writer.drain()


def unmask(data, mask):
    # Whole numbers are much faster here than a loop over the bytes. CHUNK is a multiple of four.
    key = (mask * (len(data) // 4 + 1))[:len(data)]
    return (int.from_bytes(data, "big") ^ int.from_bytes(key, "big")).to_bytes(len(data), "big")


class Incoming:
    """Reads an exact number of bytes from the received parts."""

    def __init__(self, parts):
        self.parts = parts
        self.rest = b""

    async def exactly(self, size):
        while len(self.rest) < size:
            try:
                self.rest += await anext(self.parts)
            except StopAsyncIteration:
                raise EOFError from None
        data, self.rest = self.rest[:size], self.rest[size:]
        return data


async def read_startup(incoming, websocket):
    """The first message of a PostgreSQL client, and the parameters in it (None for a cancel request)."""
    for _ in range(3):
        head = await incoming.exactly(8)
        size, code = struct.unpack(">II", head)
        if code in ENCRYPTION_REQUESTS and size == 8:
            # The tunnel encrypts the connection.
            await websocket.write(b"N")
            continue
        if code == CANCEL_REQUEST and size == 16:
            return head + await incoming.exactly(8), None
        if code >> 16 != 3 or not 8 < size <= MAX_STARTUP:
            raise ValueError("startup")
        body = await incoming.exactly(size - 8)
        values = body.rstrip(b"\0").decode().split("\0")
        return head + body, dict(zip(values[::2], values[1::2]))
    raise ValueError("startup")


def postgres_error(text):
    fields = b"".join(kind + value.encode() + b"\0"
                      for kind, value in ((b"S", "FATAL"), (b"V", "FATAL"), (b"C", "28000"), (b"M", text)))
    return b"E" + struct.pack(">I", len(fields) + 5) + fields + b"\0"


class DatabaseGate:
    """Lets a client through to one database, with the one user of that database.

    The user name and the database are checked here, so the main user of the server cannot be
    tried from the internet. The password is checked by PostgreSQL.
    """

    def __init__(self, state, open_postgres, main_user):
        self.addresses = Addresses(state)
        self.open_postgres = open_postgres
        self.main_user = main_user
        self.connections = {}
        self.logins = 0

    def set(self, address, database, user):
        if user == self.main_user:
            return {"ok": False, "error": "address-invalid"}
        reply = self.addresses.set(address, database, user)
        if reply["ok"]:
            for task, item in list(self.connections.items()):
                if item["database"] == database:
                    task.cancel()
        return reply

    async def handle(self, reader, writer):
        task = asyncio.current_task()
        service = None
        waiting = False
        try:
            if self.logins >= MAX_LOGINS:
                return
            self.logins += 1
            waiting = True
            async with asyncio.timeout(LOGIN_SECONDS):
                address = await WebSocket.accept(reader, writer, self.addresses.items)
                if not address:
                    return
                # The address can be taken away while the client is signing in.
                item = self.addresses.items[address]
                self.connections[task] = item
                websocket = WebSocket(reader, writer)
                incoming = Incoming(websocket.frames())
                try:
                    service = await self.login(websocket, incoming, item)
                except Refused as problem:
                    await asyncio.sleep(1)
                    print(f"Refused at {address}: {problem}", flush=True)
                    await websocket.write(postgres_error(str(problem)))
                    websocket.send(struct.pack(">H", 1000), 8)
                    await writer.drain()
                    return
            self.logins -= 1
            waiting = False
            if service:
                await self.exchange(websocket, incoming, *service)
        except (OSError, ValueError, EOFError, asyncio.TimeoutError, asyncio.LimitOverrunError):
            pass
        finally:
            self.logins -= waiting
            self.connections.pop(task, None)
            if service:
                service[1].close()
            writer.close()

    async def login(self, websocket, incoming, item):
        """Passes the messages one by one until PostgreSQL accepts the password."""
        startup, parameters = await read_startup(incoming, websocket)
        if parameters is not None and (
                parameters.get("user") != item["user"] or "replication" in parameters
                or parameters.get("database", parameters.get("user")) != item["database"]):
            raise Refused("this address does not serve this user and database")
        try:
            service_reader, service_writer = await self.open_postgres()
        except (OSError, asyncio.TimeoutError):
            raise Refused("the database server is not running") from None
        done = False
        try:
            service_writer.write(startup)
            await service_writer.drain()
            if parameters is None:
                return None
            asked = False
            while True:
                head = await service_reader.readexactly(5)
                size = int.from_bytes(head[1:], "big") - 4
                if not 0 <= size <= MAX_REPLY:
                    raise ValueError("reply")
                body = await service_reader.readexactly(size)
                step = int.from_bytes(body[:4], "big") if head[:1] == b"R" else None
                if step == 0 and not asked:
                    raise Refused("the database server does not ask for a password")
                if head[:1] == b"E":
                    # Slows down guessing.
                    await asyncio.sleep(1)
                await websocket.write(head + body)
                if head[:1] == b"E":
                    return None
                if step == 0:
                    done = True
                    return service_reader, service_writer
                # 12 is the end of SCRAM, and nothing has to be answered to it.
                if step is not None and step != 12:
                    asked = True
                    answer = await incoming.exactly(5)
                    size = int.from_bytes(answer[1:], "big") - 4
                    if answer[:1] != b"p" or not 0 <= size <= MAX_REPLY:
                        raise ValueError("answer")
                    service_writer.write(answer + await incoming.exactly(size))
                    await service_writer.drain()
        finally:
            if not done:
                service_writer.close()

    @staticmethod
    async def exchange(websocket, incoming, service_reader, service_writer):
        async def receive():
            service_writer.write(incoming.rest)
            async for data in incoming.parts:
                service_writer.write(data)
                await service_writer.drain()

        async def answer():
            while data := await service_reader.read(CHUNK):
                await websocket.write(data)
            websocket.send(struct.pack(">H", 1000), 8)
            await websocket.writer.drain()

        async def ping():
            while True:
                await asyncio.sleep(PING_SECONDS)
                websocket.send(b"", 9)

        await first_of(receive(), answer(), ping())


async def first_of(*works):
    """Runs the works until one of them ends."""
    tasks = [asyncio.create_task(work) for work in works]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


# --- The running service -------------------------------------------------------


TWO_FACTOR_REQUESTS = ("two-factor-login", "two-factor-setup", "two-factor-enable", "two-factor-disable")


class Gateway:
    def __init__(self, config, state):
        self.token_hash = config["token_sha256"]
        self.two_factor = TwoFactor(state, self.token_hash)
        self.connections = set()
        self.services = config["services"]
        self.waiting = 0
        postgres = self.services.get("postgres", {})
        self.databases = DatabaseGate(state, lambda: self.open_service("postgres"),
                                      postgres.get("login", {}).get("user"))
        self.power = PowerMonitor()
        self.cpu = CpuMonitor()

    def token_ok(self, secret):
        digest = hashlib.sha256(str(secret).encode()).hexdigest()
        return bool(self.token_hash) and hmac.compare_digest(digest, self.token_hash)

    async def open_service(self, name):
        service = self.services[name]
        return await asyncio.wait_for(
            asyncio.open_connection(service["host"], service["port"], limit=CHUNK), 5
        )

    async def is_reachable(self, name):
        try:
            _, writer = await self.open_service(name)
        except (OSError, asyncio.TimeoutError):
            return False
        writer.close()
        return True

    async def info(self):
        names = list(self.services)
        reachable = await asyncio.gather(*(self.is_reachable(name) for name in names))
        services = {}
        for name, up in zip(names, reachable):
            login = self.services[name].get("login", {})
            services[name] = {"reachable": up, **login}
        return {"ok": True, "services": services, "two_factor": self.two_factor.enabled}

    async def answer_code(self, name, request, writer):
        code = request.get("code")
        remember = request.get("remember") is True
        if name == "two-factor-login":
            reply = self.two_factor.login(code, remember)
        elif name == "two-factor-setup":
            reply = self.two_factor.setup()
        elif name == "two-factor-enable":
            reply = self.two_factor.enable(code, remember)
            if reply["ok"]:
                # Whoever got in with only the token must sign in again.
                for task in self.connections:
                    task.cancel()
        else:
            reply = self.two_factor.disable(code)

        if reply.get("error") == "code-wrong":
            print(f"Wrong two-factor code from {peer_name(writer)}", flush=True)
        elif reply["ok"] and name in ("two-factor-enable", "two-factor-disable"):
            print(f"{name} from {peer_name(writer)}", flush=True)
        await send(writer, reply)

    def status(self):
        return {
            "ok": True,
            "status": {
                "temperature": read_temperature(),
                "cpu": self.cpu.percent(),
                "memory": read_memory(),
                "storage": read_storage(),
                "power": self.power.read(),
            },
        }

    async def handle(self, reader, writer):
        try:
            # Connections that have not signed in yet must not tie up the Pi.
            if self.waiting >= MAX_WAITING:
                return
            self.waiting += 1
            try:
                line = await asyncio.wait_for(reader.readuntil(b"\n"), REQUEST_TIMEOUT)
                request = json.loads(line)
                if not isinstance(request, dict) or not self.token_ok(request.get("token")):
                    await asyncio.sleep(1)
                    print(f"Rejected token from {peer_name(writer)}", flush=True)
                    await send(writer, {"ok": False, "error": "token"})
                    return
            finally:
                self.waiting -= 1

            name = request.get("service")
            if name != "two-factor-login" and not self.two_factor.allows(request.get("session")):
                await send(writer, {"ok": False, "error": "code"})
            elif name in TWO_FACTOR_REQUESTS:
                await self.answer_code(name, request, writer)
            elif name == "info":
                await send(writer, await self.info())
            elif name == "status":
                await send(writer, self.status())
            elif name == "database-addresses":
                await send(writer, self.databases.addresses.list())
            elif name == "database-address-set":
                await send(writer, self.databases.set(
                    request.get("address"), request.get("database"), request.get("user")))
            elif name == "torrent-file":
                await self.keep(self.send_file(request.get("path"), request.get("offset", 0), writer))
            elif name in self.services:
                await self.keep(self.forward(name, reader, writer))
            else:
                await send(writer, {"ok": False, "error": "unknown"})
        except (OSError, ValueError, asyncio.TimeoutError, asyncio.IncompleteReadError,
                asyncio.LimitOverrunError):
            pass
        finally:
            writer.close()

    async def keep(self, work):
        """Long connections, which end when two-factor sign-in is turned on."""
        task = asyncio.create_task(work)
        self.connections.add(task)
        try:
            await asyncio.wait([task])
        finally:
            self.connections.discard(task)
            task.cancel()
        if not task.cancelled():
            task.result()

    async def send_file(self, name, offset, writer):
        """A downloaded file from the given byte on, only from the torrent folder."""
        folder = self.services.get("torrent", {}).get("files")
        if not folder:
            await send(writer, {"ok": False, "error": "unknown"})
            return
        path = find_file(folder, name)
        if path is None:
            await send(writer, {"ok": False, "error": "missing"})
            return
        with path.open("rb") as file:
            size = os.fstat(file.fileno()).st_size
            if type(offset) is not int or not 0 <= offset <= size:
                raise ValueError("offset")
            await send(writer, {"ok": True, "size": size, "offset": offset})
            file.seek(offset)
            size -= offset
            while size and (data := await asyncio.to_thread(file.read, min(CHUNK, size))):
                size -= len(data)
                writer.write(data)
                await writer.drain()

    async def forward(self, name, reader, writer):
        try:
            service_reader, service_writer = await self.open_service(name)
        except (OSError, asyncio.TimeoutError):
            await send(writer, {"ok": False, "error": "unavailable"})
            return
        await send(writer, {"ok": True})
        try:
            await first_of(copy(reader, service_writer), copy(service_reader, writer))
        finally:
            service_writer.close()


def find_file(folder, name):
    """The file inside the folder, or None. Links that lead out of the folder are not followed."""
    root = Path(folder).resolve()
    try:
        path = (root / str(name)).resolve()
        return path if path.is_relative_to(root) and path.is_file() else None
    except (OSError, ValueError, RuntimeError):
        return None


def peer_name(writer):
    peer = writer.get_extra_info("peername")
    return peer[0] if peer else "?"


async def send(writer, message):
    writer.write(json.dumps(message).encode() + b"\n")
    await writer.drain()


async def copy(reader, writer):
    while data := await reader.read(CHUNK):
        writer.write(data)
        await writer.drain()


async def serve(directory, state):
    config = json.loads((directory / "config.json").read_text())
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.minimum_version = ssl.TLSVersion.TLSv1_3
    context.load_cert_chain(directory / "cert.pem", directory / "key.pem")

    gateway = Gateway(config, state)
    server = await asyncio.start_server(
        gateway.handle, port=config["port"], ssl=context, limit=CHUNK, ssl_handshake_timeout=10
    )
    databases = await asyncio.start_server(
        gateway.databases.handle, "127.0.0.1", DATABASES_PORT, limit=CHUNK)
    print(f"The gateway is running on port {config['port']}.", flush=True)
    watcher = asyncio.create_task(watch(gateway.power, gateway.cpu))
    try:
        async with server, databases:
            await server.serve_forever()
    finally:
        watcher.cancel()


# --- Installation --------------------------------------------------------------


def run(*command):
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout


def write_private(path, text):
    temporary = path.with_name(f"{path.name}.new")
    temporary.unlink(missing_ok=True)
    descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w") as file:
        file.write(text)
    temporary.replace(path)


def container_environment(container):
    values = json.loads(run("docker", "inspect", "--format", "{{json .Config.Env}}", container))
    return dict(item.split("=", 1) for item in values or [])


def container_secret(container, environment, name, default=None):
    """The value of the variable, or the contents of the file that NAME_FILE points to in the container."""
    file = environment.get(f"{name}_FILE")
    if file:
        # MinIO looks for a relative name in /run/secrets.
        location = file if file.startswith("/") else f"/run/secrets/{file}"
        result = subprocess.run(
            ["docker", "exec", container, "cat", location], capture_output=True, text=True
        )
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout.strip()
    value = environment.get(name) or default
    if not value:
        sys.exit(f"{name} was not found in the container {container}.")
    return value


def read_services(args):
    postgres = container_environment(args.postgres_container)
    user = container_secret(args.postgres_container, postgres, "POSTGRES_USER", "postgres")
    minio = container_environment(args.minio_container)
    services = {
        "postgres": {
            "host": "127.0.0.1",
            "port": args.postgres_port,
            "login": {
                "user": user,
                "password": container_secret(args.postgres_container, postgres, "POSTGRES_PASSWORD"),
                "database": container_secret(args.postgres_container, postgres, "POSTGRES_DB", user),
            },
        },
        "minio": {
            "host": "127.0.0.1",
            "port": args.minio_port,
            "login": {
                "user": container_secret(args.minio_container, minio, "MINIO_ROOT_USER"),
                "password": container_secret(args.minio_container, minio, "MINIO_ROOT_PASSWORD"),
            },
        },
    }
    if args.mcp_port:
        services["mcp"] = {"host": "127.0.0.1", "port": args.mcp_port}
    return services


def install(args):
    services = read_services(args)
    CONFIG_DIR.mkdir(mode=0o700, exist_ok=True)

    config_path = CONFIG_DIR / "config.json"
    token_hash = None
    if config_path.exists():
        previous = json.loads(config_path.read_text())
        token_hash = previous.get("token_sha256")
        # These were added by other installers: the torrent and the Node.js project ones.
        for name in ("torrent", "torrent-manager", "projects"):
            if name in previous["services"]:
                services[name] = previous["services"][name]

    # The token contains the fingerprint of the certificate, so an existing one is kept.
    if not (CONFIG_DIR / "cert.pem").exists():
        os.umask(0o077)
        run("openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1",
            "-nodes", "-days", "7300", "-subj", f"/CN={NAME}",
            "-keyout", str(CONFIG_DIR / "key.pem"), "-out", str(CONFIG_DIR / "cert.pem"))

    write_private(config_path, json.dumps(
        {"port": args.port, "token_sha256": token_hash, "services": services}, indent=2))

    source = Path(__file__).resolve()
    if source != PROGRAM:
        shutil.copyfile(source, PROGRAM)
    PROGRAM.chmod(0o755)
    COMMAND.unlink(missing_ok=True)
    COMMAND.symlink_to(PROGRAM)
    UNIT.write_text(UNIT_TEXT)
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", NAME)
    run("systemctl", "restart", NAME)
    print(f"The gateway is installed and listens on port {args.port}.")
    if not token_hash:
        print(f"Get a token with: sudo {COMMAND.name} new-token")


def make_token(directory):
    certificate = ssl.PEM_cert_to_DER_cert((directory / "cert.pem").read_text())
    fingerprint = hashlib.sha256(certificate).digest()
    secret = secrets.token_bytes(SECRET_BYTES)
    token = TOKEN_PREFIX + base64.urlsafe_b64encode(fingerprint + secret).decode().rstrip("=")
    return token, hashlib.sha256(secret.hex().encode()).hexdigest()


def new_token(_args):
    config_path = CONFIG_DIR / "config.json"
    if not config_path.exists():
        sys.exit("The gateway is not installed yet.")
    config = json.loads(config_path.read_text())
    token, config["token_sha256"] = make_token(CONFIG_DIR)
    write_private(config_path, json.dumps(config, indent=2))
    run("systemctl", "restart", NAME)
    print("The new token (shown only now, the old one no longer works):\n")
    print(token)


def two_factor_off(_args):
    path = STATE_DIR / TWO_FACTOR_FILE
    if not path.exists():
        print("Two-factor sign-in is not on.")
        return
    # Stopped first, or the running service could write the file back.
    run("systemctl", "stop", NAME)
    path.unlink(missing_ok=True)
    run("systemctl", "start", NAME)
    print("Two-factor sign-in is off. The token alone is enough now.")
    print("You can turn it on again in the app, in Settings.")


def answers(service):
    try:
        socket.create_connection((service["host"], service["port"]), 3).close()
    except OSError:
        return False
    return True


def status(_args):
    config_path = CONFIG_DIR / "config.json"
    if not config_path.exists():
        sys.exit("The gateway is not installed yet.")
    config = json.loads(config_path.read_text())
    gateway = {"host": "127.0.0.1", "port": config["port"]}
    for name, service in {"gateway": gateway, **config["services"]}.items():
        print(f"{name:<18}{'running' if answers(service) else 'NOT RUNNING'}")
    print(f"{'two-factor':<18}{'on' if (STATE_DIR / TWO_FACTOR_FILE).exists() else 'off'}")


def uninstall(_args):
    subprocess.run(["systemctl", "disable", "--now", NAME], check=False)
    UNIT.unlink(missing_ok=True)
    PROGRAM.unlink(missing_ok=True)
    COMMAND.unlink(missing_ok=True)
    shutil.rmtree(CONFIG_DIR, ignore_errors=True)
    # With DynamicUser, systemd keeps the folder here, and STATE_DIR is only a link to it.
    shutil.rmtree(STATE_DIR.parent / "private" / NAME, ignore_errors=True)
    if STATE_DIR.is_symlink():
        STATE_DIR.unlink()
    run("systemctl", "daemon-reload")
    print("The gateway is removed. MinIO and PostgreSQL were not touched.")


def port_number(value):
    if not re.fullmatch(r"\d{1,5}", value) or int(value) > 65535:
        raise argparse.ArgumentTypeError("invalid port")
    return int(value)


def main():
    parser = argparse.ArgumentParser(description="Home Server gateway")
    commands = parser.add_subparsers(dest="command", metavar="COMMAND", required=True)

    setup = commands.add_parser("install", help="install or update")
    setup.add_argument("--port", type=port_number, default=8443)
    setup.add_argument("--postgres-container", default="home_db-postgres-1")
    setup.add_argument("--postgres-port", type=port_number, default=5432)
    setup.add_argument("--minio-container", default="home_db-minio-1")
    setup.add_argument("--minio-port", type=port_number, default=9010)
    setup.add_argument("--mcp-port", type=port_number, default=8000, help="0: no MCP")
    setup.set_defaults(action=install)
    commands.add_parser("status", help="show what is running").set_defaults(action=status)
    commands.add_parser("new-token", help="create a new token").set_defaults(action=new_token)
    commands.add_parser("two-factor-off", help="turn off two-factor sign-in").set_defaults(
        action=two_factor_off)
    commands.add_parser("uninstall", help="remove the gateway").set_defaults(action=uninstall)
    commands.add_parser("run", help="started by the system service")

    # The old Hungarian command names keep working.
    arguments = [ALIASES.get(name, name) for name in sys.argv[1:2]] + sys.argv[2:]
    args = parser.parse_args(arguments)
    if args.command == "run":
        asyncio.run(serve(Path(os.environ.get("CREDENTIALS_DIRECTORY", CONFIG_DIR)),
                          Path(os.environ.get("STATE_DIRECTORY", STATE_DIR))))
        return
    if os.geteuid() != 0:
        sys.exit("This needs administrator rights: run it with sudo.")
    try:
        args.action(args)
    except subprocess.CalledProcessError as error:
        sys.exit(f"Error: {error.cmd[0]} {error.cmd[1]}: {error.stderr.strip()}")


if __name__ == "__main__":
    main()

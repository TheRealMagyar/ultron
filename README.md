# Home Server

Your own cloud at home: a server that you install with a single command, and a Windows app to use it.
All the app needs to connect is the IP address of the server and a token.

![The home screen of the Home Server app](docs/home-screen.png)

## What can it do?

- **Files:** upload, download and preview pictures, videos and whole folders, and play films.
- **Database:** view and edit PostgreSQL tables, run SQL queries.
- **Projects:** run Node.js programs, such as Discord bots, on the server.
- **Torrents:** download and seed from the server (installed separately).
- **Ask:** ask questions about your database with Claude or your own AI.
- **Website:** the server in a browser, with invited users, ranks and sharing (installed separately, see [web/README.md](web/README.md)).
- **Status:** temperature, load, storage and supply voltage of the server.

The app is available in Hungarian and English. It starts in Hungarian, you can switch it on the Settings page.

## How is it built?

```
Windows PC                          Server (Raspberry Pi or another Linux machine)
┌─────────────────┐    encrypted    ┌──────────────────────────────────────────┐
│ Home Server app │ ──────────────► │ gateway (8443), checks the token         │
└─────────────────┘   IP + token    │   ├─ MinIO: files                        │
                                    │   ├─ PostgreSQL: database                │
                                    │   ├─ PostgreSQL MCP: read only, for AI   │
                                    │   ├─ Node.js project runner              │
                                    │   └─ qBittorrent (if you install it)     │
                                    │ Portainer (9443): manages the containers │
                                    └──────────────────────────────────────────┘
```

## 1. Installing the server

What you need:

- 64-bit Raspberry Pi OS, Debian or Ubuntu, **freshly installed**,
- an internet connection and at least 15 GB of free space,
- for a Raspberry Pi 4, the official 5.1 V / 3 A power supply.

Copy the file `home-server-install.sh` to the server and run it. From Windows, in PowerShell:

```powershell
scp home-server-install.sh USER@SERVER-IP:
ssh -t USER@SERVER-IP "sudo bash home-server-install.sh"
```

The installer does the following, in this order:

1. checks whether the machine is suitable, and changes nothing if it is not,
2. installs Docker from the official package source,
3. starts Portainer and creates its admin user with a random password,
4. creates the `home_db` stack in Portainer (PostgreSQL, MinIO, PostgreSQL MCP),
5. starts the gateway and the Node.js project runner,
6. prints the **IP address and the token**.

If the machine already has Portainer, a `home_db` stack or a gateway installed by hand, the installer stops and does not touch them.

### Commands on the server

| Command | What does it do? |
| --- | --- |
| `sudo home-server status` | Shows what is running and what is not. |
| `sudo home-server new-token` | Gives a new token. The old one stops working at once. |
| `sudo home-server passwords` | Prints the logins of Portainer, MinIO and PostgreSQL. |
| `sudo home-server torrent` | Installs the torrent client. Reserves 15 GB of space and opens port 51413 on the machine. |
| `sudo home-server uninstall` | Stops everything. The files and the database are kept. |

To update, run the newer `home-server-install.sh` the same way. Your data and the token are kept.

### Separate parts

Each part has its own script in the `pi/` folder. They all use the same commands: `install`, `status` and `uninstall`,
and where it makes sense `check`, which only looks at whether the part can be installed.

| Script | Installs | Further commands |
| --- | --- | --- |
| `home-server-gateway.py` | the gateway for the app | `new-token`, `two-factor-off` |
| `home-server-projects.py` | the Node.js project runner | |
| `home-server-torrent.py` | qBittorrent and its storage manager | `manager` |
| `home-server-web.py` | the website | `admin-key`, `password NAME` |
| `home-server-domain.py` | access on your own domain through a Cloudflare Tunnel | |

The earlier Hungarian command names (such as `telepites` or `uj-token`) still work. Some services, stacks and folders
on the server also keep their original Hungarian names, so that existing installations can be updated.

## 2. The Windows app

1. Run `Home-Server-Setup-1.0.0.exe`.
   The installer is not digitally signed, so Windows may warn you: choose **More info → Run anyway**.
2. In the app, open the **Settings** page and enter the **IP address** of the server and the **token**.
3. Click **Save and connect**.

Windows stores the token encrypted, so you do not have to enter it again.

On the **Settings** page you can also turn on two-factor sign-in. The app then asks for a six-digit code from an
authenticator app, such as Google Authenticator, besides the token. The gateway on the server checks the code, so
a stolen token is not enough. If you lose your phone, run `sudo home-server-gateway two-factor-off` on the server.

If the website is installed too, you can create its admin account on the **Settings** page as well, and give it a new name or password there later.

## Security

- The token is like a password. Anyone who has it can reach your files and your database, change the admin password of the website, and run programs in the separated projects area of the server. Do not send it to anyone.
- If it leaked, get a new one. The gateway also gives the app the passwords of MinIO and PostgreSQL, so whoever had the old token may still have those. From outside they cannot be used without the gateway.
- With your own domain, the server can be reached from outside your home without an open port, through a Cloudflare Tunnel: `pi/home-server-domain.py`. At the address of the app, Cloudflare asks for an email code in addition to the token.
- The server opens two ports towards the network: 8443 (gateway) and 9443 (Portainer). The other services can be reached only inside the server. The website, if you install it, adds port 8088, and the torrent client adds 51413.
- **Do not open these ports to the internet on your router.** From outside, use the tunnel above or a VPN.
- The certificate of Portainer is self-signed, so the browser warns you when you open it for the first time.
- The passwords are on the server in `/etc/home-server/adatok.json`, which only the administrator can read.

## Where is the data?

| Place on the server | Contents |
| --- | --- |
| `/srv/home-server/minio` | uploaded files |
| `/srv/home-server/postgres` | database |
| `/srv/home-server/portainer` | settings of Portainer |
| `/srv/projektek` | Node.js projects |
| `/srv/torrent` | torrents |
| `/etc/home-server` | passwords |

**There is no built-in backup.** Keep a copy of irreplaceable files somewhere else too.

## Development

You need Node.js 22 or newer and Python 3.

```powershell
npm install              # dependencies, including ffmpeg
npm start                # start the app
npm run installer        # dist/Home-Server-Setup-<version>.exe
npm run server-package   # dist/home-server-install.sh
```

| Folder | Contents |
| --- | --- |
| `electron/` | background process of the app: connections, uploads, playback |
| `src/` | the interface (HTML, CSS, JavaScript), in Hungarian and English |
| `server/` | the server installer and the script that packs it |
| `web/` | the website (Next.js, TypeScript) |
| `pi/` | the parts that run on the server: gateway, project runner, torrents, website, domain |

In the source of the app, the Hungarian text is the key of each message, and `src/i18n-en.js` holds the English translation.

The `dist/` folder is not in Git, the commands above build the installers.

## Credits

- The pictures of the Earth and its clouds come from the [three-globe](https://github.com/vasturiano/three-globe) package, the picture of Mars from the USGS Viking mosaic (OpenPlanetary).
- Font: Chakra Petch, SIL Open Font License (`src/fonts/OFL.txt`).
- The installer contains [ffmpeg](https://ffmpeg.org) for playback, under the GPL license.

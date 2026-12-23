<div align="center">

<img src="src/assets/logo.svg" width="88" alt="">

# Ultron

**Your own cloud at home. One command sets up the server, one app connects to it.**

[**Getting started**](docs/getting-started.md) · [**Tour with pictures**](docs/tour.md) · [**Download**](../../releases/latest) · [Security](docs/security.md)

</div>

[![The home page of the app](docs/media/home.jpg)](docs/tour.md)

Ultron turns a Raspberry Pi or another Linux machine into a private cloud for your files, databases, torrents and
small programs. The server package installs and configures everything. You then connect the desktop app with the IP
address and the token that the installer prints, and invite others to the website if you like.

## Features

| | |
| --- | --- |
| **Home** | The numbers of every service at a glance, as planets around a black hole. |
| **Files** | Upload, download and preview pictures, videos and whole folders, and play films in the app. |
| **Database** | Create PostgreSQL databases for your own applications, each with its own user and optional internet address. View, edit and link tables, run SQL queries. |
| **Projects** | Run Node.js programs, such as Discord bots, separated from the rest of the server. |
| **Torrents** | Download to the server and seed from it. |
| **Converter** | Cut a video and turn it into a GIF, WebP or MP4, or convert pictures between formats. It runs on your own computer, on the website in the browser. |
| **Ask** | Ask questions about your database with Claude or another AI. The AI can only read. |
| **Phone app** | Your files, films and torrents on Android and iPhone. Admins can manage users, sharing, databases and projects too. |
| **Website** | Invited users, ranks, sharing for each folder and file, and public links that expire. |
| **Backup** | Daily copies of the files and databases on your computer, and restoring them. |
| **Status** | Temperature, load, storage and supply voltage of the server. |
| **Two-factor sign-in** | A code from an authenticator app, for the desktop app and for the website. |
| **Own domain** | Reach the server from anywhere through a Cloudflare Tunnel, without opening a port. |

## See it in action

| | |
| --- | --- |
| **One command installs the server** | **The app connects with one token** |
| ![Installing the server](docs/media/install.gif) | ![Connecting the app](docs/media/connect.gif) |
| **Upload files** | **Share a file with a link that expires** |
| ![Uploading files](docs/media/files.gif) | ![Creating a public link](docs/media/share.gif) |

More in the [tour](docs/tour.md). Everything in the pictures is made up.

## Quick start

New to this? [Getting started](docs/getting-started.md) goes through every step, from the empty Raspberry Pi.

**1. Set up the server.** Download `home-server-install.sh` from the [latest release](../../releases/latest), and copy
it to a freshly installed 64-bit Raspberry Pi OS, Debian or Ubuntu machine:

```bash
scp home-server-install.sh USER@SERVER-IP:
```

Then one command installs and configures everything:

```bash
ssh -t USER@SERVER-IP "sudo bash home-server-install.sh"
```

At the end it prints the **IP address** and the **token** for the app.

**2. Install the app** from the same release:

| System | File |
| --- | --- |
| Windows 10 or 11 | `Ultron-Setup-<version>.exe` |
| macOS, Apple silicon | `Ultron-<version>-mac-arm64.dmg` |
| macOS, Intel | `Ultron-<version>-mac-x64.dmg` |
| Debian, Ubuntu | `Ultron-<version>-linux-amd64.deb` |
| Other Linux | `Ultron-<version>-linux-x86_64.AppImage` |
| Android phone | `Ultron-<version>-android.apk` |
| iPhone | needs a few more steps, see [Phone app](docs/phone-app.md) |

The installers are not signed, so Windows and macOS warn you the first time. [Desktop app](docs/desktop-app.md) shows
what to do then.

**3. Connect.** In the app, open **Settings**, enter the IP address and the token, and click **Save and connect**.

The [phone app](docs/phone-app.md) signs in to the website with a username and a password, not with the token.

## Architecture

```mermaid
flowchart LR
  app["Desktop app"] -- "TLS, token" --> gateway
  browser["Browser"] --> website
  phone["Phone app"] --> website
  subgraph server["Server"]
    gateway["Gateway :8443"]
    website["Website :8088"]
    portainer["Portainer :9443"]
    minio["MinIO<br>files"]
    postgres["PostgreSQL<br>database"]
    mcp["PostgreSQL MCP<br>read only, for AI"]
    projects["Project runner"]
    torrent["qBittorrent"]
    gateway --> minio & postgres & mcp & projects & torrent
    website --> minio & postgres & torrent & projects
    mcp --> postgres
  end
```

The gateway is the only way in for the app. MinIO, PostgreSQL and the other services listen only inside the server.

## Documentation

| Page | Contents |
| --- | --- |
| [Getting started](docs/getting-started.md) | The whole setup step by step, from the empty Raspberry Pi to the first upload |
| [Tour](docs/tour.md) | What the app can do, with pictures |
| [Settings](docs/settings.md) | Every setting of the app, the website and the server, and the environment variables |
| [Your own domain](docs/domain.md) | Reaching the website, the app and the databases from anywhere |
| [Troubleshooting](docs/troubleshooting.md) | Common problems and what to do |
| [Server](docs/server.md) | Requirements, installation, commands, updates, where the data is |
| [Desktop app](docs/desktop-app.md) | Installation on each system, connecting, limits |
| [Phone app](docs/phone-app.md) | Installation on Android and iPhone, signing in, what it can do |
| [Backup](docs/backup.md) | What is saved, where it goes, restoring after a fault |
| [Website](web/README.md) | Users, invites, public links, two-factor sign-in |
| [Security](docs/security.md) | What protects the server and what to watch out for |
| [Development](docs/development.md) | Running, building and testing, structure of the repository |

## Credits

- Pictures of the Earth and its clouds: [three-globe](https://github.com/vasturiano/three-globe). Picture of Mars: USGS Viking mosaic, OpenPlanetary.
- Font: Chakra Petch, SIL Open Font License ([license](src/fonts/OFL.txt)).
- Playback and converter: [ffmpeg](https://ffmpeg.org), included in the app and on the website under the GPL license.
- HEIC pictures: [libheif](https://github.com/strukturag/libheif), under the LGPL license.

# Server

This is the reference. For the first installation, [Getting started](getting-started.md) is easier to follow.

## Requirements

- 64-bit Raspberry Pi OS, Debian or Ubuntu, **freshly installed**, on ARM or x86.
- An internet connection.
- At least 15 GB of free space, or 35 GB with the torrent client.
- For a Raspberry Pi 4, the official 5.1 V / 3 A power supply. A weaker one slows the Pi down and can damage data.

## Installing

```bash
scp home-server-install.sh USER@SERVER-IP:
ssh -t USER@SERVER-IP "sudo bash home-server-install.sh"
```

The first command copies the file to the server, the second one runs it. Both work in PowerShell too. The installer:

1. checks whether the machine is suitable, and changes nothing if it is not,
2. installs Docker from the official package source,
3. starts Portainer and creates its admin user with a random password,
4. creates the `home_db` stack in Portainer: PostgreSQL, MinIO and PostgreSQL MCP,
5. starts the gateway, the Node.js project runner, the torrent client and the website,
6. prints the **IP address and token** for the app, and the **address and registration key** for the website.

If the project runner, the torrent client or the website fails, the installer says so and goes on with the rest. Run it again to retry.

The torrent client reserves 15 GB and opens port 51413 on the machine. To leave it out:

```bash
sudo bash home-server-install.sh --without-torrent
```

If the machine already has Portainer, a `home_db` stack or a gateway installed by hand, the installer stops and does not touch them.

## Commands

| Command | What it does |
| --- | --- |
| `sudo home-server status` | Shows what is running and what is not. |
| `sudo home-server new-token` | Gives a new token for the app. The old one stops working at once. |
| `sudo home-server passwords` | Prints the logins of Portainer, MinIO and PostgreSQL. |
| `sudo home-server admin-key` | Prints the registration key for the website, while it has no admin. |
| `sudo home-server torrent` | Installs the torrent client, if it was left out. |
| `sudo home-server domain --web ADDRESS` | Puts the website on your own domain. |
| `sudo home-server uninstall` | Stops and removes the services. The files and the databases are kept. |

Lost the phone with the authenticator app? `sudo home-server-gateway two-factor-off` turns off two-factor sign-in for the
desktop app, and `sudo home-server-web two-factor-off NAME` for a user of the website.

## Your own domain

You need a domain that is managed in a Cloudflare account. No port has to be opened on the router.

```bash
sudo home-server domain --web cloud.example.com
```

The command prints a link. Open it, sign in to Cloudflare and choose the domain.

To reach the server with the desktop app too, first create a Cloudflare Access application for that address, one that
asks for an email code. Then run the command with both addresses. It opens the address of the app only if Cloudflare
really asks for the code there:

```bash
sudo home-server domain --web cloud.example.com --app app.example.com
```

In the app, enter that address and port 443. Afterwards, set the new https address on the settings page of the website,
because invites, password links and public links use it.

To give databases their own address too, add `--databases` with the domain:

```bash
sudo home-server domain --web cloud.example.com --app app.example.com --databases example.com
```

This creates a wildcard DNS record (`*.example.com`). Existing records keep working, and every other name of the domain
leads to the gateway, which answers only at the addresses that were given to a database in the app. Name all the
addresses again whenever you run the command, because it replaces the earlier list.

## Updating

Run the newer `home-server-install.sh` the same way. The data, the token and the users are kept.

## Where the data is

| Place | Contents |
| --- | --- |
| `/srv/home-server/minio` | uploaded files |
| `/srv/home-server/postgres` | databases, including the users of the website |
| `/srv/home-server/portainer` | settings of Portainer |
| `/srv/projektek` | Node.js projects |
| `/srv/torrent` | torrents |
| `/srv/home-server-web` | the website and its settings |
| `/etc/home-server` | passwords |

The server itself makes no backup. Turn on the [backup in the app](backup.md), which copies the files and the databases
to your computer.

## Installing single parts

On a server that was set up by hand, each part can be installed with its own script from the [`pi/`](../pi) folder.
They share the commands `install`, `status` and `uninstall`.

| Script | Installs | Further commands |
| --- | --- | --- |
| `home-server-gateway.py` | the gateway for the app | `new-token`, `two-factor-off` |
| `home-server-projects.py` | the Node.js project runner | `check` |
| `home-server-torrent.py` | qBittorrent and its storage manager | `check`, `manager` |
| `home-server-web.py` | the website | `check`, `admin-key`, `password NAME`, `two-factor-off NAME` |
| `home-server-domain.py` | access through a Cloudflare Tunnel | |

The earlier Hungarian command names, such as `telepites`, still work. Some services, stacks and folders keep their
original Hungarian names, so that existing installations can be updated.

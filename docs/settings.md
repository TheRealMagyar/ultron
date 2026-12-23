# Settings

**You do not have to set any environment variable or edit any file.** The installer generates the passwords, connects the
services and writes the settings. This page lists what you can change, and where.

- [When you install the server](#when-you-install-the-server)
- [In the app](#in-the-app)
- [Torrents](#torrents)
- [On the website](#on-the-website)
- [Environment variables of your own projects](#environment-variables-of-your-own-projects)
- [Connecting your own program to a database](#connecting-your-own-program-to-a-database)
- [Environment variables of the server](#environment-variables-of-the-server)

## When you install the server

| Command | What it changes |
| --- | --- |
| `sudo bash home-server-install.sh` | Installs everything. |
| `sudo bash home-server-install.sh --without-torrent` | Leaves out the torrent client, which reserves 15 GB. Install it later with `sudo home-server torrent`. |
| `sudo home-server domain --web ADDRESS` | Puts the website on [your own domain](domain.md). |

## In the app

Everything is on the **Settings** page.

| Section | What you can set |
| --- | --- |
| **Appearance** | dark or extra dark look, accent colour, planet, language |
| **Server** | The IP address or domain, the port and the token. The port is **8443** at home and **443** through a domain. **Manually** connects to a PostgreSQL and a MinIO that were not installed by Ultron. |
| **Automatic backup** | on or off, the folder, how often, how long deleted files are kept, which buckets are left out. [Backup](backup.md) |
| **Two-factor sign-in** | a code from an authenticator app besides the token |
| **Notifications** | sign-ins and registrations, and uploads, while the app is running |
| **Website admin account** | your name and password on the website |
| **AI** | which AI answers on the **Ask** page, see below |

### Setting up the AI

**Claude:** create an API key at [platform.claude.com](https://platform.claude.com), paste it, and choose a model.
Anthropic bills the use to your account.

**Custom AI:** any AI that supports the OpenAI format and tool use, also on your own computer:

| Program | Address |
| --- | --- |
| LM Studio | `http://localhost:1234/v1` |
| Ollama | `http://localhost:11434/v1` |

Enter the exact name of the model too. The API key is needed only if the AI asks for one. The app stores the keys encrypted
on your computer.

## Torrents

Open **Torrents → Settings**: the reserved space, the upload and the download limit, how many torrents download at once,
and whether new `.torrent` files in your Downloads folder are sent to the server automatically.

## On the website

Sign in as an admin and open **Settings** under **Manage**.

**Site address:** the address used in invites and links. Enter the https address here after you
[connect a domain](domain.md). It is the same setting as in the app under **People → Invites**.

**Sending email** (optional): with it, people can ask for a new password themselves. Without it, you make a password link
for them.

| Field | Example for Gmail |
| --- | --- |
| SMTP server | `smtp.gmail.com` |
| Port | `587` |
| Username | your full email address |
| Password | an [app password](https://myaccount.google.com/apppasswords), not your normal one. It needs 2-Step Verification on your Google account. |
| Sender email address | the same email address |

Save, then click **Send test email**. It goes to the address on your **My account** page.

## Environment variables of your own projects

A Node.js program that you upload on the **Projects** page often needs secrets, such as the token of a Discord bot. Put
them into a file named `.env` in the folder of the project:

```ini
DISCORD_TOKEN=your-token
CHANNEL_ID=123456789
```

The file is uploaded with the project. The program has to read it. The simplest way is the `start` command in
`package.json`:

```json
{
  "scripts": {
    "start": "node --env-file=.env index.js"
  }
}
```

The program then finds the value in `process.env.DISCORD_TOKEN`. The `dotenv` package works too.

- To change a value, edit the file on your computer, and upload the project again with the **Update** button in its row.
- Do not put the `.env` file on GitHub. Add it to `.gitignore`.
- Without a `start` command, the server starts `index.js`.
- The server sets `HOME`, `PATH`, `TMPDIR`, `LANG` and `TZ` (`Europe/Budapest`), and `.env` does not override these. For
  another time zone, write it into the `start` command: `TZ=America/New_York node --env-file=.env index.js`.

## Connecting your own program to a database

1. In the app, open **Database** and create a database. It gets its own user and a generated password.
2. To reach it from other programs, give it an address. This needs [a domain](domain.md#5-give-addresses-to-databases-optional).
3. Open the **Connect** tab of the database. It shows the ready-made code and settings.
4. Put the password into the environment of your program, not into the code:

```ini
DATABASE_PASSWORD=the-generated-password
```

The app shows the password only until you close it, so save it in a password manager. You can set a new one at any time.

## Environment variables of the server

The installer sets all of these. They are here for those who want to know what runs on the server, or who run a part of
it on their own. **Do not edit them on an installed server:** an update writes them again, and a wrong password stops the
service. To see the logins, use `sudo home-server passwords`.

### Stack `home_db`

You can see it in Portainer under **Stacks → home_db**.

| Service | Variable | Value |
| --- | --- | --- |
| PostgreSQL | `POSTGRES_USER`, `POSTGRES_DB` | `homeserver` |
| PostgreSQL | `POSTGRES_PASSWORD` | generated |
| MinIO | `MINIO_ROOT_USER` | `homeserver` |
| MinIO | `MINIO_ROOT_PASSWORD` | generated |
| PostgreSQL MCP | `DATABASE_URI` | the address of the database with a user that can only read |

### Website

An installed website reads them from `/srv/home-server-web/beallitasok.json`. For development, put them into
`web/.env.local`.

| Variable | Needed | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | address of its PostgreSQL database, `postgresql://USER:PASSWORD@HOST:PORT/DATABASE` |
| `SECRET` | yes | Encrypts the mail password, the two-factor keys and the public links. If it is lost or changed, these no longer work. |
| `MINIO_USER`, `MINIO_PASSWORD` | yes | login of MinIO |
| `MINIO_HOST`, `MINIO_PORT` | no | address of MinIO, by default `127.0.0.1` and `9010` |
| `ADMIN_KEY` | no | The first admin registers with it. It stops working once there is an admin. |
| `SITE_URL` | no | the address until you set one on the settings page, by default `http://localhost:3000` |
| `TORRENT_URL` | no | address of qBittorrent. Without it, the website has no torrents. |
| `TORRENT_USER`, `TORRENT_PASSWORD`, `TORRENT_FOLDER` | with `TORRENT_URL` | login of qBittorrent, and the folder of the downloads |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | no | main login of PostgreSQL, for the databases in the phone app. Without it, they stay closed there. |
| `POSTGRES_READER`, `POSTGRES_READER_PASSWORD` | with `POSTGRES_USER` | login for queries typed on the phone, a user that can only read |
| `PROJECTS_URL`, `PROJECTS_PASSWORD` | no | the project runner, for the projects in the phone app |

### Where the settings are

| Place on the server | Contents |
| --- | --- |
| `/etc/home-server/adatok.json` | generated passwords |
| `/etc/home-server-atjaro/config.json` | gateway: services and the fingerprint of the token |
| `/srv/home-server-web/beallitasok.json` | website |
| `/srv/home-server-domain/config.json` | addresses of the tunnel |

Only the administrator of the server should read these files. Never send them to anyone.

# Security

## What protects the server

- **One way in for the app.** The app talks only to the gateway, over TLS 1.3. The token contains the fingerprint of the server's certificate, so the app notices if another machine answers in its place.
- **Closed services.** MinIO, PostgreSQL, the MCP and the project runner listen only inside the server.
- **Two-factor sign-in.** The gateway checks the code itself, so a stolen token is not enough.
- **Read-only AI.** The AI uses its own database user, which the database allows only to read.
- **Separated projects.** Each Node.js project runs as its own user in a container that cannot reach the home network.
- **Activity log.** The website logs sign-ins, wrong passwords, file use and admin changes with the IP address. Only admins see it, and entries are deleted after 90 days. Passwords, codes and link tokens are never logged. Backups of the database can hold older entries.
- **Databases on the internet only if you ask for it.** A database gets an address only when you give it one in the app. The address lets in one user to one database; the main user of PostgreSQL is refused there. Whoever knows the address can try passwords, so keep the long generated one. Cloudflare decrypts this traffic, unlike the traffic of the app.
- **The phone app has no master password.** It signs in to the website like a browser and keeps only its own session, in the protected storage of the phone. The databases and the projects open only for an admin with two-factor sign-in turned on. Queries typed on the phone run as the PostgreSQL user `home_server_reader`, which cannot change anything, but can read every table except those of the website, and the password hashes of the PostgreSQL users.
- **Invited users only.** Registering on the website needs an invite. A user sees only what was shared with them.

## Open ports

| Port | Service | Open by default |
| --- | --- | --- |
| 8443 | gateway, encrypted | yes |
| 9443 | Portainer, encrypted with a self-signed certificate, so the browser warns you | yes |
| 8088 | website, **not encrypted** | yes |
| 51413 | torrent traffic | with the torrent client |

**Do not open 8443, 9443 or 8088 to the internet on your router.** From outside, use the
[Cloudflare Tunnel](domain.md) or a VPN.

## What to watch out for

- **The token is like a password.** Whoever has it can reach your files and databases, change the admin password of the website, and run programs in the projects area. Do not send it to anyone.
- **The website holds the logins** of MinIO, PostgreSQL, qBittorrent and the project runner, in a file that only it and the administrator can read. Keep it up to date, especially if it is on the internet.
- **A lost phone:** change the password of its user on the website. This signs out every device.
- **After a leak,** run `sudo home-server new-token`. The gateway also gives the app the passwords of MinIO and PostgreSQL, so whoever had the old token may still know them. They cannot be used from outside without the gateway.
- **The passwords** are in `/etc/home-server/adatok.json`, which only the administrator of the server can read.
- **The backup is not encrypted.** It holds the files of every user and password hashes. On Windows only your user can open the folder, except on a drive without permissions (exFAT). Encrypt an external drive with BitLocker, and do not put the backup into a synced folder.
- **Portainer** can control the whole server. Keep its password safe.

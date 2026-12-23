# Ultron website

A website for the home server. People can register only with an invite code. The admin decides which buckets, folders, files and torrents each person sees, and what they may do with them.

Built with Next.js and TypeScript. The users are in the existing PostgreSQL, in a separate database (`home_server_web`), and the files are in MinIO.

## Installing on the Pi

`home-server-gateway` has to be installed first. On your own computer:

```powershell
cd web
npm install
npm run package       # dist/home-server-web.tgz
cd ..
scp dist/home-server-web.tgz pi/home-server-web.py USER@SERVER-IP:
ssh -t USER@SERVER-IP "sudo python3 home-server-web.py install"
```

You can create the admin account in the desktop app: **Settings → Website admin account**. Without the app, `sudo home-server-web admin-key` prints the address and the key for registering the first admin. Do not send the key to anyone.

Update the same way: if the new version does not start, the previous one is put back.

| Command on the server | What it does |
| --- | --- |
| `sudo home-server-web admin-key` | The key of the first admin, while there is no admin. |
| `sudo home-server-web password NAME` | A single-use link for a new password, valid for one hour. |
| `sudo home-server-web uninstall` | Stops the site. The users and their rights are kept. |

## Domain

[Your own domain](../docs/domain.md) describes the setup step by step.

The site itself speaks unencrypted HTTP, so **do not open a port for it on the router**. On the internet it may only be reachable behind a proxy that adds HTTPS, such as the Cloudflare Tunnel of `pi/home-server-domain.py`. The proxy has to run on the same machine and set `X-Forwarded-For` and `X-Forwarded-Proto: https`. Enter the new address in the admin settings, because the links in emails and invites use it.

## Public links

In the share window of a file, the admin can create a link that lets anyone view and download that one file without an account. Chat apps such as Discord show a preview of it. The link belongs to that one file: if the file is deleted or replaced, the link stops working.

The admin chooses how long a link works: an hour, a day, 7 or 30 days, any time up to a year, or without a limit. The time can be changed later without changing the address. An expired link answers like one that never existed, and is deleted from the database within a minute. A download that is already running when the link expires is allowed to finish.

Set the public https address on the Settings page first, because the links use it.

## Two-factor sign-in

Everyone can turn it on for themselves on the **My account** page, with Google Authenticator or a similar app. The databases and the projects open in the phone app only for an admin who has it turned on. Queries typed there run as the PostgreSQL user `home_server_reader`, which cannot change anything. It can read every table, and with that also the hashed passwords of the PostgreSQL users. A new password does not turn it off. Someone who lost their phone can sign in with a recovery code. Without those, another admin can turn it off on the Users page, or on the server:

```bash
sudo home-server-web two-factor-off NAME
```

## Activity log

Admins see on the **Activity** page who signed in, opened, downloaded, uploaded or shared something, when and from which IP address. Entries are deleted after 90 days (`KEEP_DAYS` in `lib/activity-cleanup.ts`), because IP addresses are personal data. The sign-up page tells people about the log. Opening the same file again within 10 minutes is not a new entry. If a name typed at sign-in belongs to nobody, the name is not logged, because it could be a mistyped password.

Behind Cloudflare, the address comes from its `CF-Connecting-IP` header. It is trusted only when the request came from this machine, which is where the tunnel runs.

## Development

The required environment variables are in `lib/env.ts`. Locally you can put them in a `.env.local` file, which does not go into Git.

```powershell
npm install
npm run dev     # http://localhost:3000
npm test
```

The texts in the code are English. The Hungarian translations are in `lib/hu/`.

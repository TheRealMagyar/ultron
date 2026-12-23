Ultron turns a Raspberry Pi or another Linux machine into a private cloud for your files, databases, torrents and small programs.

**New here?** Follow [Getting started](https://github.com/TheRealMagyar/ultron/blob/main/docs/getting-started.md). It goes through every step with pictures.

## Downloads

| For | File |
| --- | --- |
| **Server**: 64-bit Raspberry Pi OS, Debian, Ubuntu | `home-server-install.sh` |
| Windows 10 or 11 | `Ultron-Setup-1.2.0.exe` |
| macOS, Apple silicon | `Ultron-1.2.0-mac-arm64.dmg` |
| macOS, Intel | `Ultron-1.2.0-mac-x64.dmg` |
| Debian, Ubuntu | `Ultron-1.2.0-linux-amd64.deb` |
| Other Linux | `Ultron-1.2.0-linux-x86_64.AppImage` |
| Android 7 or later, 64-bit | `Ultron-1.2.0-android.apk` |
| iPhone | `Ultron-1.2.0-ios-unsigned.ipa`, which you have to sign yourself: see [Phone app](https://github.com/TheRealMagyar/ultron/blob/main/docs/phone-app.md) |

Install the server with one command, then enter the IP address and the token that it prints in the app:

```bash
sudo bash home-server-install.sh
```

To update, run the newer file the same way. The data, the users and the token are kept.

## New in 1.2.0

- **A phone app** for Android and iPhone: browse, view, play, upload, download and share files and torrents, in English and Hungarian
- **The Manage tab** of the phone app for admins: the state of the server, users, ranks, invites, sharing, the activity log, torrents and buckets
- **Databases and projects on the phone**, only for an admin with two-factor sign-in turned on
- The website has the routes for the phone app, so **update the server first**

## What is in it

- Files, databases, torrents, Node.js projects, a converter and AI questions about the database in one app
- A website for invited users, with ranks, sharing and an activity log
- Public links that expire
- Daily backup to your computer, and restoring from it
- Two-factor sign-in for the app and the website
- Access from anywhere on your own domain through a Cloudflare Tunnel, without opening a port

## Known limits

- Apple allows an app outside the App Store only with your own signature, which lasts 7 days with a free Apple account.
- The phone app was tried on an iPhone. On Android it has only been built, not used on a phone yet.
- The apps are not signed, so Windows and macOS show a warning the first time.
- The backup does not include torrents and the files of the Node.js projects.
- The app does not update itself. Download the newer version and install it over the old one.

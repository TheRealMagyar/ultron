# Development

You need Node.js 24 and Python 3.

```bash
npm install
npm start
```

## Structure

| Folder | Contents |
| --- | --- |
| `electron/` | background process of the app: connections, uploads, playback |
| `src/` | interface of the app (HTML, CSS, JavaScript) |
| `web/` | the website (Next.js, TypeScript) |
| `pi/` | the parts that run on the server, each with its own installer |
| `server/` | the installer that sets up all of them, and the script that packs it |
| `test/` | launch test of the packaged app, backup test, installation test of the server |

In the app, the Hungarian text is the key of each message. The English translations are in `src/i18n-en.js` and in the
script of each page. On the website it is the other way round: the keys are English, and `web/lib/hu/` is the translation.

The converter of the app and of the website build their ffmpeg commands in the same file, `src/convert-plan.js`.
`web/converter.mjs` copies it to the website, together with the WebAssembly build of ffmpeg.

## Building the downloads

| Command | Result in `dist/` |
| --- | --- |
| `npm run installer` | the app for the system you are on |
| `npm run website` | `home-server-web.tgz` |
| `npm run server-package` | `home-server-install.sh`, needs the website first |

A macOS installer can be built only on a Mac. To build everything at once, open **Actions → Build → Run workflow** on
GitHub. It builds the app on Windows, macOS and Linux and starts it once on each. It packs the server installer, and
installs, updates, removes and reinstalls it on fresh Debian 12, Debian 13 (both on ARM, like Raspberry Pi OS) and
Ubuntu 24.04 systems.

On a private repository this uses the free Actions minutes of the account, and macOS minutes count more.

## Tests

```bash
cd web && npm test                                       # website
node test/backup.js                                       # backup and restore, needs Docker
npm run test:launch -- "dist/linux-unpacked/home-server"   # packaged app
```

The test of the server package installs and removes the whole server, so run it only on a throwaway machine:

```bash
sudo bash test/server-install.sh dist/home-server-install.sh
```

The pictures and GIFs in `docs/media/` were recorded on a demo server with made-up data. Never put your own address,
token or files into them.

## Releases

1. Set the new version in `package.json` (`npm version <version> --no-git-tag-version`), and describe the changes in
   `docs/release-notes.md`.
2. Open **Actions → Build → Run workflow**, and choose **published** or **draft** under **Release**. A draft is visible
   only to people with write access, until someone publishes it.

The release is made only if every build and test passes. It holds the apps, the server installer and `SHA256SUMS.txt`.

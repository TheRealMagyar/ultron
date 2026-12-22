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
| `test/` | launch test of the packaged app |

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
GitHub. It builds the app on Windows, macOS and Linux, starts it once on each, and packs the server installer. With the
**draft release** box ticked, it also puts the files into a draft release that is not public until someone publishes it.

On a private repository this uses the free Actions minutes of the account, and macOS minutes count more.

## Tests

```bash
cd web && npm test                                       # website
node test/backup.js                                       # backup and restore, needs Docker
npm run test:launch -- "dist/linux-unpacked/home-server"   # packaged app
```

The server package has no automatic test. Try it on a fresh virtual machine before a release: install, install again
over it, `uninstall`, then install once more and check that the data is still there.

## Versions

The version is in `package.json`. Change it before a release, and describe the changes in `docs/release-notes.md`.

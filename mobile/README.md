# Ultron phone app

The files and torrents of your server on your phone. One code base for iOS and Android, written with React Native, Expo and TypeScript. iOS comes first: that is where it is tried.

The app signs in to the [website](../web/README.md) with the same username, password and two-factor code, and sees exactly what that user may see there. It never gets the token of the desktop app. The website has to be a version that has the `/api/app` addresses.

## What it can do

- browse buckets, folders and torrents
- show pictures, play films and music while they download
- open other files, save them to the phone or send them on
- upload pictures, videos and files, in parts that are sent again if the connection drops
- delete files, and create, change and stop public links (admins)
- for admins, the Manage tab: the state of the server, users, ranks, invites, sharing, the activity log, buckets and torrents
- for admins with two-factor sign-in turned on: the rows of the databases, queries that only read, and starting, stopping and following the projects
- Hungarian and English, dark and extra dark

Backup, the converter, the connection of Claude, uploading projects and changing the structure of tables stay in the desktop app.

## Running it on your own iPhone

You need a Mac with Xcode, CocoaPods and Node.js 24, and an Apple account in Xcode.

```bash
cd mobile
npm install
npx expo run:ios --device --configuration Release
```

With a free Apple account the app works for 7 days, then it has to be installed again. For a longer time, TestFlight or the App Store you need the paid Apple Developer Program.

For Android, with Android Studio installed: `npx expo run:android --device --variant release`.

## Development

| Command | What it does |
| --- | --- |
| `npm start` | development server |
| `npm run typecheck` | checks the types |
| `npm test` | tests of the parts without a screen |
| `node test/server.mjs` | a stand-in for the website with made-up files |
| `maestro test .maestro/tour.yaml` | goes through the screens on a simulator, against that server |

The `ios/` and `android/` folders are generated from `app.json`, so they are not in Git and must not be edited.

| Folder | Contents |
| --- | --- |
| `src/app/` | the screens, one file for each address (Expo Router) |
| `src/components/` | parts of the screens |
| `src/lib/` | the connection to the server, transfers, languages, colours |

The key of each text is English, the Hungarian translation is in `src/lib/hu.ts`. A missing translation is a type error.

## Using little battery, memory and data

- The tab bar, the headers, scrolling and the menus are the system's own. On iOS 26 and later they are Liquid Glass.
- Long folders arrive 200 items at a time, and only the rows near the screen exist.
- Files go between the disk and the network in native code. A film is never held in memory as a whole.
- Pictures are decoded at the size of the screen, and stay on the disk, at most 400 MB. The next picture is fetched in advance only on Wi-Fi.
- A film is loaded 40 seconds ahead, not as a whole.
- Nothing runs in the background, except music and a transfer that has already started. The torrent list asks again only while it is on the screen and something is downloading.
- Extra dark is fully black, where an OLED screen uses no power.

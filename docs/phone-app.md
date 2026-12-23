# Phone app

Ultron on Android and iPhone. It signs in to the **website** of your server, so the server has to be at least version
1.2.0. [Updating the server](server.md) keeps your data.

## Android

You need a 64-bit phone with Android 7 or later.

1. Open the [latest release](../../../releases/latest) on the phone, and download `Ultron-<version>-android.apk`.
2. Open the file. Android asks once whether the browser may install apps: allow it, then go back and tap **Install**.
3. To update, install the newer file the same way. You stay signed in.

The app has been built for Android, but it has only been used on an iPhone so far. Please open an issue if something is wrong.

## iPhone

Apple lets an app onto an iPhone only from the App Store, or with the signature of the person who installs it. There are
two ways, and both need a free Apple account. With a free account the app works for **7 days**, then you have to install it
again. Your sign-in is kept.

**With a Mac and Xcode**, from the source. This is the way that was tried:

1. Connect the iPhone with a cable, and turn on **Settings → Privacy & Security → Developer Mode** on it.
2. Follow the commands in the [README of the app](../mobile/README.md#running-it-on-your-own-iphone).
3. On the iPhone, trust yourself under **Settings → General → VPN & Device Management**.

**With the file of the release**, `Ultron-<version>-ios-unsigned.ipa`. A signing program, for example AltStore or
Sideloadly, puts your signature on it. These are made by others and ask for your Apple account, and this way was not tried.

## Signing in

| Field | What to enter |
| --- | --- |
| Address of the website | your [domain](domain.md), for example `cloud.example.com`, or the IP address at home, for example `192.168.50.10` |
| Username, password | the same as on the website |
| Code | only if two-factor sign-in is on for your account |

An IP address works only on your home network, and that connection is not encrypted. From anywhere else, use a domain.

## What it can do

Everyone sees what was shared with them: files, pictures, films, music and torrents. They can save, send and upload files
as far as their rank allows.

Admins also get the **Manage** tab: the state of the server, users, ranks, invites, links and sharing, and the activity log.
New buckets and torrents are added with the plus sign on the **Files** and **Torrents** tabs.

**Databases** and **Projects** open only if two-factor sign-in is on for your account. Turn it on under **My account** on
the website. Queries on the phone can only read. Rows are changed on the page of the table.

These stay in the desktop app: backup, the converter, AI questions, uploading a project, and creating databases and tables.

## Problems

| Message or problem | What to do |
| --- | --- |
| There is no Ultron at this address, or its website has to be updated first | Check the address. If it is right, update the server. |
| The server cannot be reached | At home, check the Wi-Fi. On the iPhone, allow **Settings → Apps → Ultron → Local Network**. |
| This opens only if two-factor sign-in is on for your account | Turn it on under **My account** on the website. |
| The app does not open any more on the iPhone | The signature has expired. Install it again. |

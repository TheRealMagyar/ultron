# Desktop app

## Windows

Download the files from the [Releases](../../../releases/latest) page. Run the `.exe` file. The installer is not signed, so Windows may show a warning: choose **More info → Run anyway**.

## macOS

Choose `arm64` for a Mac with Apple silicon (M1 or newer) and `x64` for an Intel Mac. Open the `.dmg` file and drag
Ultron to Applications.

The app is not notarized by Apple, so macOS refuses to open it the first time. Go to **System Settings → Privacy &
Security**, find the message about Ultron and click **Open Anyway**.

## Linux

On Debian or Ubuntu, install the package:

```bash
sudo apt install ./Ultron-<version>-linux-amd64.deb
```

On other systems, use the AppImage:

```bash
chmod +x Ultron-<version>-linux-x86_64.AppImage
./Ultron-<version>-linux-x86_64.AppImage
```

The AppImage cannot add the database to the Claude desktop app, because it has no fixed place on the disk. Without a
keyring, such as GNOME Keyring, the app does not save the token, and asks for it at each start.

## Connecting

1. Open **Settings** and enter the **IP address** of the server and the **token**. The installer prints both. For a new token, run `sudo home-server new-token` on the server.
2. Click **Save and connect**.

The operating system encrypts the saved token.

On the same page you can also:

- switch between English and Hungarian. At first the app uses Hungarian on a Hungarian system, and English on any other,
- turn on the [automatic backup](backup.md),
- turn on two-factor sign-in, so that the token alone is not enough,
- create the admin account of the website, or change its name and password,
- choose the look of the app.

## Activity and notifications

The **Activity** page shows what people do on the website: sign-ins, wrong passwords, opened, downloaded, uploaded and
deleted files, sharing and other admin changes, with the time, the IP address and the device. Changes made on the
**People** page are there too. The app can notify you about sign-ins, registrations and uploads while it is running,
see **Settings → Notifications**.

## People and sharing

The **People** page manages the users of the website: ranks, invites, password links, and everything that is shared.
The share button on the **Files** and **Torrents** pages opens the same choices as on the website.

- Set the public address of the website on the **Invites** tab first. Invites and links are made with it.
- A link that anyone can open is made for single files. The app can copy its own links again, but only on the computer
  that made them. Links made on the website can be copied there.
- A link can expire after an hour, a day, 7 or 30 days, or any time up to a year. The time can be changed later.
- For videos, a link made on the website also has a preview picture in chat apps. One made in the app does not.

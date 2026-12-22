# Getting started

This guide takes you from an empty Raspberry Pi to a working private cloud. Plan about half an hour, most of which is
waiting for downloads. You need no Linux knowledge: every command can be copied as it is.

1. [Prepare the Raspberry Pi](#1-prepare-the-raspberry-pi)
2. [Install the server with one command](#2-install-the-server-with-one-command)
3. [Install the app](#3-install-the-app)
4. [Connect the app](#4-connect-the-app)
5. [Upload your first files](#5-upload-your-first-files)
6. [Open the website](#6-open-the-website)
7. [Make it safe](#7-make-it-safe)
8. [Reach it from anywhere](#8-reach-it-from-anywhere-optional) (optional)

Something does not work? See [Troubleshooting](troubleshooting.md).

> The pictures on this page come from a demo server with made-up files. Your address, token and key will be different.

## What you need

- A Raspberry Pi 4 or 5, or any 64-bit PC with Debian or Ubuntu. If you have a PC, start at step 2.
- A drive with at least 64 GB. An SSD is faster and lasts longer than a memory card.
- The official power supply. A weaker one slows the Pi down and can damage data.
- A Windows, macOS or Linux computer on the same network.
- From the [Releases](../../../releases/latest) page: `home-server-install.sh`, and the app for your computer.

## 1. Prepare the Raspberry Pi

Connect the drive or the memory card to your computer, and start
[Raspberry Pi Imager](https://www.raspberrypi.com/software/).

1. **Device:** choose your Raspberry Pi model.
2. **OS:** choose **Raspberry Pi OS Lite (64-bit)**. It is in the category of the other Raspberry Pi OS versions. The
   Lite version has no desktop, and a server does not need one.
3. **Storage:** choose the drive. Everything on it will be erased.
4. **Customisation:**
   - **Hostname:** for example `raspberrypi`.
   - **User:** choose a user name and a strong password. This guide uses the name `pi`.
   - **Wi-Fi:** fill it in only if you do not use a network cable. A cable is faster and more reliable.
   - **Remote access:** turn on **Enable SSH** and choose **Use password authentication**.
5. **Writing:** check the summary and write the drive.

Put the drive into the Pi, connect the network cable and the power, and wait two minutes.

**Find the address of the Pi.** On your computer, open a terminal (on Windows: **PowerShell**) and try this, with the
hostname from above:

```bash
ping raspberrypi.local
```

The answer shows the IP address, such as `192.168.50.10`. If there is no answer, look for the Pi in the device list of
your router. While you are there, reserve this address for the Pi, so that it does not change later.

## 2. Install the server with one command

Open the terminal in the folder where you downloaded `home-server-install.sh`, and copy it to the Pi. Use your own user
name and address:

```bash
scp home-server-install.sh pi@192.168.50.10:
```

The first time, answer `yes` to the question about the fingerprint. Then start the installation:

```bash
ssh -t pi@192.168.50.10 "sudo bash home-server-install.sh"
```

![The installation in the terminal, from the check of the machine to the IP address and the token](media/install.gif)

*The waiting is shortened here.* The command installs Docker and Portainer, creates the stacks with PostgreSQL and
MinIO, generates every password, and starts the website and the other services. How long it takes depends mostly on your
internet connection.

At the end it prints four things:

| Printed | What it is for |
| --- | --- |
| **IP address** and **Token** | connecting the app, in step 4 |
| **Address** and **Key** | the first registration on the website. You can skip it and use the app in step 6 instead. |

**Copy the token now**, preferably into a password manager. It is like a password, and it is shown only once. If you
lose it, ask for a new one at any time. The old one then stops working:

```bash
ssh -t pi@192.168.50.10 "sudo home-server new-token"
```

## 3. Install the app

| System | File | First start |
| --- | --- | --- |
| Windows 10 or 11 | `Ultron-Setup-<version>.exe` | At the blue warning, click **More info → Run anyway**. |
| macOS, Apple silicon | `Ultron-<version>-mac-arm64.dmg` | [Allow it once](desktop-app.md#macos) in the system settings. |
| macOS, Intel | `Ultron-<version>-mac-x64.dmg` | [Allow it once](desktop-app.md#macos) in the system settings. |
| Debian, Ubuntu | `Ultron-<version>-linux-amd64.deb` | `sudo apt install ./Ultron-<version>-linux-amd64.deb` |
| Other Linux | `Ultron-<version>-linux-x86_64.AppImage` | Make it executable, then start it. |

The warnings appear because the app is not signed with a paid certificate. [Desktop app](desktop-app.md) explains each
system in detail.

## 4. Connect the app

1. Open **Settings** and scroll to **Server**.
2. Enter the **IP address** and the **token** that the installation printed. Leave the port at 8443.
3. Click **Save and connect**.

![Typing the address and the token in the app, then the home page with the numbers of the server](media/connect.gif)

The dot in the bottom left corner turns green. From now on, the app connects by itself when you start it.

## 5. Upload your first files

1. Open **Files** and click the **+** next to **Buckets**. A bucket is a main folder, for example `photos`.
2. Click **Upload** and choose the files. **Upload folder** takes a whole folder.

![Creating a bucket and uploading pictures into it](media/files.gif)

Click a picture to see it in full size, and a video to play it.

## 6. Open the website

The website is for the people you invite, and for you when you are away from your own computer.

1. In the app, open **Settings → Website admin account**, and choose a name and a password for yourself.
2. In a browser on the same network, open `http://192.168.50.10:8088` with your own address, and sign in.

![The files of the demo server on the website](media/website.jpg)

To invite someone, open **People** in the app, click **New invite**, and send them the invite. They see only what you
share with them. More about this in the [tour](tour.md#people-and-sharing).

## 7. Make it safe

These three take five minutes together, and all of them are in the **Settings** of the app:

- **Two-factor sign-in:** scan the QR code with an authenticator app. After that, the token alone is not enough to get in.
- **Automatic backup:** click **Turn on**. Your files and databases are then copied to your computer every day. Without
  this, there is only one copy of your data. [What is saved](backup.md)
- **Notifications:** the app can tell you when someone signs in to the website or uploads a file.

## 8. Reach it from anywhere (optional)

So far, the server works only on your home network. **Do not open its ports on your router.** With a domain of your own in a
Cloudflare account, one command puts the website on the internet with encryption:

```bash
ssh -t pi@192.168.50.10 "sudo home-server domain --web cloud.example.com"
```

[Your own domain](domain.md) describes it step by step, also for the app and for databases.

## What next?

- [Tour](tour.md): everything the app can do, with pictures.
- [Settings](settings.md): every setting and environment variable, and where to find it.
- [Server](server.md): commands, updates and where the data is.
- [Security](security.md): what protects the server, and what to watch out for.

# Tour

A demo of what Ultron can do, on a server with made-up data. To set up your own, follow
[Getting started](getting-started.md).

[Home](#home) · [Files](#files) · [Public links](#public-links) · [People and sharing](#people-and-sharing) ·
[Database](#database) · [Projects](#projects) · [Converter](#converter) · [Torrents](#torrents) · [Ask](#ask) ·
[Activity](#activity) · [Website](#website)

## Home

![The home page with a black hole and a planet for each service](media/home.jpg)

Every planet is a service and shows its most important numbers. Click one to see more. On the left, **Needs attention**
lists what you should look at, and below it are the temperature, the load, the storage and the supply voltage of the
server.

## Files

![A bucket with pictures](media/files.jpg)

- Upload several files at once, or whole folders.
- Pictures get a preview. Films play in the app without downloading them first.
- If a file with the same name exists, the app asks what to do.

## Public links

![Creating a link that expires after a day](media/share.gif)

Point at a file, click the share button, choose how long the link should work, and click **Create link**. Anyone with
the link can view and download that one file without an account, and nothing else. You can change the time later without
changing the link, or turn the link off at once.

This is what the other person sees:

![The page of a public link with a picture and a download button](media/public-link.jpg)

Links work outside your home only if the server is [on your own domain](server.md#your-own-domain). Then enter the
https address under **People → Invites** first.

## People and sharing

![The invites on the People page](media/people.jpg)

| Tab | What it is for |
| --- | --- |
| **Users** | who has an account, their rank and their last sign-in |
| **Ranks** | what a group of users may do, for example download but not upload |
| **Invites** | invites for new users. Each one can expire, and works for as many people as you set. |
| **Shares** | everything that is shared, in one list, where you can also take it back |

Nobody can register without an invite. To share something with an account or a rank, use the share button on the
**Files** or **Torrents** page.

## Database

![A table opened in the app](media/database.jpg)

This is a full PostgreSQL. You can create tables, add, edit and delete rows, and link tables without writing any code.
For everything else, there is the **Query** tab for SQL.

Under **Databases** you can create separate databases for your own applications. Each gets its own user and password,
and the **Connect** tab shows how an application can reach it. With your own domain it can also have an address on the
internet.

## Projects

![Uploading a Node.js bot, which then starts and writes its log](media/project.gif)

Upload the folder of a Node.js program, for example a Discord bot. The server installs its packages, starts it, and
starts it again after a crash or a restart of the server. The log is right below the list. Each project runs separately
from the others and cannot reach your home network.

## Converter

![Turning a part of a video into a GIF](media/converter.gif)

Cut a part out of a video and save it as a GIF, WebP or MP4, or convert pictures between formats, including HEIC photos.
The files do not leave your computer. The website has the same converter, and it works in the browser.

## Torrents

The server downloads and seeds even when your computer is off. You set how much space it may use, the speed limits, and
how many torrents run at the same time. Download only what you have the right to.

## Ask

Ask about your database in your own words, for example *Which table has the most rows?* Choose the AI in the settings:
Claude with your own API key, or any other AI that supports the OpenAI format, including one that runs on your own
computer. The AI can only read. Your question and the data it reads are sent to the AI you choose.

## Activity

![The list of what happened on the website](media/activity.jpg)

Who signed in, opened, downloaded, uploaded or shared something on the website, when, and from which address. Entries
are deleted after 90 days.

## Website

![The website with the files of a bucket](media/website.jpg)

The people you invite need only a browser. They see the folders, files and torrents that you shared with them, and can
turn on two-factor sign-in for themselves.

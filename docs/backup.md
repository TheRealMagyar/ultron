# Backup

The desktop app copies the data of the server to your computer. Turn it on in **Settings → Automatic backup**.

## What is saved

| Saved | Not saved |
| --- | --- |
| Every PostgreSQL database, including the users and shares of the website | Torrents and their files |
| Every file in the buckets, unless you leave out a bucket | Files of the Node.js projects |
| | Passwords, token and settings of the server itself |

The backup runs only while the app is open and connected. If one was missed, it starts about a minute after the next
start of the app. Nothing has to be installed on the server. The copying is limited to 10 MB/s to keep the load low.

## Where it goes

The default is the `Home Server Backup` folder in your user folder. You can choose another drive.

| Folder | Contents |
| --- | --- |
| `files/` | the files, readable without the app |
| `deleted/` | files that were deleted or replaced on the server, kept for the time you set |
| `databases/` | the last 14 dumps of each database, in the custom format of `pg_dump` |
| `backup.json` | the index. Without it the app cannot use the backup. |

After the first time only new and changed files are copied. If many files disappear from the server at once, or it was
reinstalled, the automatic backup stops and asks you, so an empty server cannot replace a good backup.

## Restoring

Click **Restore…** in the same place.

- **Database:** it becomes a new database next to the present one, or takes its place. In that case the present one is kept under another name.
- **Missing files:** uploads what is in the backup but not on the server. It never overwrites a file.
- **Deleted or replaced file:** find it in the list. If its name is taken, it gets the date in its name.

**After the drive of the server fails:** install the server again, connect the app with the new token, choose the old
backup folder if needed, then restore the databases with **Put it in place of the present one** and upload the missing
files. If you go on with a different server, the app asks before the next backup.

Without the app, a dump can be restored with `pg_restore -d DATABASE FILE.dump`.

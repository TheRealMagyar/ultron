First version of Home Server.

**Server:** copy `home-server-install.sh` to a fresh 64-bit Raspberry Pi OS, Debian or Ubuntu machine and run
`sudo bash home-server-install.sh`.

**App:** choose the file for your system.

| System | File |
| --- | --- |
| Windows 10 or 11 | `Home-Server-Setup-1.0.0.exe` |
| macOS, Apple silicon | `mac-arm64.dmg` |
| macOS, Intel | `mac-x64.dmg` |
| Debian, Ubuntu | `linux-amd64.deb` |
| Other Linux | `linux-x86_64.AppImage` |

Known limits:

- The installers are not signed, so Windows and macOS show a warning the first time.
- The server package was tested on Ubuntu 24.04 (x86), not yet on a freshly installed Raspberry Pi.
- There is no built-in backup.

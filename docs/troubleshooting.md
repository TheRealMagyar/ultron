# Troubleshooting

Start with the state of the server. Every service should say `running`:

```bash
ssh -t pi@192.168.50.10 "sudo home-server status"
```

## Installing the server

| Message or problem | What to do |
| --- | --- |
| `ssh: connect to host … port 22` | The Pi is not ready, the address is wrong, or SSH was not turned on in Raspberry Pi Imager. Wait two minutes and check the address. If that does not help, write the drive again with SSH turned on. |
| `Permission denied` | The user name or the password is not the one you chose in Raspberry Pi Imager. |
| `REMOTE HOST IDENTIFICATION HAS CHANGED` | Normal if you have just reinstalled the Pi. Run `ssh-keygen -R 192.168.50.10` with your address, then try again. |
| `A 64-bit system is needed` | Write the drive again with a **64-bit** Raspberry Pi OS. |
| `Not enough space` | Use a larger drive, or leave out the torrent client with `--without-torrent`. |
| `These ports are already in use` or `These containers already exist` | Something else is installed on the machine. Use a freshly installed system. |
| `This part failed, but the rest works` | Run the same command again. It continues where it stopped, and keeps your data. |
| The connection broke during the installation | Run the same command again. |

## Connecting the app

| Problem | What to do |
| --- | --- |
| The server cannot be reached | Check that the computer is on the same network as the server, and that the address is right. It may have changed if you have not reserved it in the router. |
| The token is not accepted | A newer token was made since. Get another one with `sudo home-server new-token`. |
| It asks for a code and the phone is lost | Run `sudo home-server-gateway two-factor-off` on the server. |
| The app does not reconnect after an update of the server | Click **Save and connect** in the settings. |
| Linux asks for the token at each start | There is no keyring on the system, such as GNOME Keyring, so the app does not store the token. |

## Website

| Problem | What to do |
| --- | --- |
| Forgotten admin password | Set a new one in the app: **Settings → Website admin account**. |
| A user forgot their password | Make a password link in the app: **People → Users**. |
| Links do not open outside your home | The server needs [a domain](server.md#your-own-domain), and its https address has to be entered under **People → Invites**. |
| The browser warns about Portainer | Its certificate is self-signed. On your home network you can go on. |

## Logs

| Part | Command on the server |
| --- | --- |
| Gateway | `sudo journalctl -u home-server-atjaro -n 50` |
| Everything else | Portainer at `https://192.168.50.10:9443`, sign in with `sudo home-server passwords` |

Logs can hold addresses and names. Look through them before you send them to anyone.

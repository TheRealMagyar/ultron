# Your own domain

With your own domain you reach the server from anywhere, for example at `https://cloud.example.com`. The server
connects outwards to Cloudflare through a tunnel, so you do **not** open any port on your router, and your home IP
address is not in the address of the site.

| Part | Example address | Needed? |
| --- | --- | --- |
| [Website](#2-connect-the-website) | `cloud.example.com` | This is the usual choice. |
| [Desktop app](#4-connect-the-desktop-app-optional) | `app.example.com` | Only if you use the app away from home. |
| [Databases](#5-give-addresses-to-databases-optional) | `shop.example.com` | Only if your own programs use a database from elsewhere. |

Replace `example.com` with your own domain everywhere, and `pi@192.168.50.10` with the user name and address of your
server.

## 1. Move the domain to Cloudflare

You need a domain and a free [Cloudflare](https://dash.cloudflare.com) account. If the domain is already in your
Cloudflare account and its state is **Active**, go to step 2.

1. In the Cloudflare dashboard, open **Domains** and click **Onboard a domain**.
2. Enter your domain, continue, and choose the **Free** plan.
3. Compare the DNS records that Cloudflare found with the ones at your present provider. Pay attention to the email
   records (MX, SPF, DKIM, DMARC), because email stops working if they are missing.
4. If DNSSEC is on at the company where you bought the domain, turn it off there first. Otherwise the domain can become
   unreachable.
5. At the same company, replace the nameservers with the two that Cloudflare shows on the **Overview** page of the
   domain.
6. Wait until the domain is **Active**. Cloudflare sends an email. It can take up to 24 hours.

You stay with the company where you bought the domain. Only its DNS moves.

## 2. Connect the website

Choose a name that is not in use yet, such as `cloud`. The command never overwrites an existing DNS record.

```bash
ssh -t pi@192.168.50.10 "sudo home-server domain --web cloud.example.com"
```

1. The command prints a link. Open it in your browser, sign in to Cloudflare, choose the domain and click **Authorize**.
2. Go back to the terminal and wait. The command creates the tunnel and the DNS record, then prints
   `The address of the website: https://cloud.example.com`.
3. Open the address. The sign-in page of the website appears. A new name can take a few minutes to work everywhere.

## 3. Tell Ultron the new address

In the app, open **People → Invites**, enter `https://cloud.example.com` as the **Address of the website**, and click
**Save**. From now on, invites, password links and public links use this address, so they work outside your home too.

From this point anyone on the internet can open the sign-in page. Use a strong password, and turn on two-factor sign-in
on the website under **My account**.

## 4. Connect the desktop app (optional)

The token of the app gives access to everything on the server. That is why the address of the app opens only if
Cloudflare also asks for a sign-in there.

**First, protect the address in Cloudflare:**

1. In the Cloudflare dashboard, open **Zero Trust**. The first time, choose a team name and the **Free** plan.
2. Open **Integrations → Identity providers**. If **One-time PIN** is not in the list, click **Add new identity
   provider** and choose it. This sends the codes by email.
3. Open **Access controls → Applications**, click **Create new application** and choose **Self-hosted and private**.
4. Click **Add public hostname**, and enter `app` with the domain `example.com`.
5. Under **Access policies**, create a policy with the action **Allow**. As the rule, choose **Emails** and enter only
   your own email address.
6. Choose **One-time PIN** as the way to sign in, and create the application.

**Then connect the address.** Name the website again too, because the command replaces the earlier list:

```bash
ssh -t pi@192.168.50.10 "sudo home-server domain --web cloud.example.com --app app.example.com"
```

The command checks that Cloudflare really asks for a sign-in. If it does not, the address stays closed.

**In the app,** open **Settings**, enter `app.example.com` as the address, **443** as the port, and the token. Click
**Save and connect**. A browser window opens, where you enter your email address and the code that you receive.

## 5. Give addresses to databases (optional)

```bash
ssh -t pi@192.168.50.10 "sudo home-server domain --web cloud.example.com --app app.example.com --databases example.com"
```

Leave out `--app` if you do not use it. The command creates a wildcard record (`*.example.com`). Existing records keep
working, and every other name leads to the server, which answers only at the addresses that you give to a database.

Then open **Database** in the app and give an address to a database there. The **Connect** tab shows ready-made settings
for Node.js and for other programs. These addresses have no email code, so keep the long generated password.

## Changing, checking and removing it

| What | Command on the server |
| --- | --- |
| See the addresses and the state of the tunnel | `sudo home-server-domain status` |
| Change the addresses | Run `sudo home-server domain` again with **all** the addresses that you want to keep. |
| Take the server off the internet | `sudo home-server-domain uninstall` |

After removing, you can also delete the `home-server` tunnel and its DNS records in the Cloudflare dashboard. The home
network address of the server works all the time, with or without a domain.

## If something goes wrong

| Problem | What to do |
| --- | --- |
| The command says that a record already exists | The name is in use. Choose another one, or delete the old record in Cloudflare if you no longer need it. |
| `The tunnel did not connect to Cloudflare` | Check the internet connection of the server, and run the command again. |
| `Cloudflare does not ask for a code` | The Access application is missing, or it has a different address. Check step 4, then run the command again. |
| The browser cannot find the address | Wait a few minutes. If it still fails, check that the domain is **Active** in Cloudflare. |
| Error 502 or 1033 | The tunnel or the website is not running. Check it with `sudo home-server status`. |
| Links still show the home address | Enter the https address as in step 3, then create the link again. |

Cloudflare changes its dashboard from time to time, so a button may have a slightly different name. Its own guides:
[adding a domain](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/),
[Access applications](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/),
[codes by email](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/).

Cloudflare sees the traffic of the website and the databases. The traffic of the app is encrypted separately, all the way
to your server.

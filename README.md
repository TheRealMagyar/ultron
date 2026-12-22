# Home Server

Saját otthoni felhő: egy szerver, amelyet egyetlen paranccsal telepítesz, és egy Windows-alkalmazás, amellyel eléred.
A csatlakozáshoz csak a szerver IP-címe és egy token kell.

![A Home Server alkalmazás kezdőképernyője](dokumentacio/kezdokepernyo.png)

## Mit tud?

- **Fájlok:** képek, videók, mappák feltöltése, letöltése, előnézete és filmek lejátszása.
- **Adatbázis:** PostgreSQL-táblák megnézése és szerkesztése, SQL-lekérdezések.
- **Projektek:** Node.js programok, például Discord-botok futtatása a szerveren.
- **Torrentek:** letöltés és seedelés a szerverről (külön telepíthető).
- **Kérdezz:** kérdések az adatbázisodról Claude-dal vagy egy saját AI-jal.
- **Weboldal:** böngészőből elérhető felület meghívott felhasználókkal, rangokkal és megosztásokkal (külön telepíthető, lásd [web/README.md](web/README.md)).
- **Állapot:** a szerver hőmérséklete, terhelése, tárhelye és tápfeszültsége.

## Hogyan épül fel?

```
Windows-gép                         Szerver (Raspberry Pi vagy más Linux gép)
┌─────────────────┐   titkosított   ┌───────────────────────────────────────┐
│ Home Server app │ ──────────────► │ átjáró (8443), a tokent ellenőrzi     │
└─────────────────┘   IP + token    │   ├─ MinIO: fájlok                    │
                                    │   ├─ PostgreSQL: adatbázis            │
                                    │   ├─ PostgreSQL MCP: csak olvasás, AI │
                                    │   ├─ Node.js projektek futtatója      │
                                    │   └─ qBittorrent (ha telepíted)       │
                                    │ Portainer (9443): a konténerek kezelése│
                                    └───────────────────────────────────────┘
```

## 1. A szerver telepítése

Ami kell hozzá:

- 64 bites Raspberry Pi OS, Debian vagy Ubuntu, **frissen telepítve**,
- internetkapcsolat, legalább 15 GB szabad hely,
- Raspberry Pi 4-hez a hivatalos 5,1 V / 3 A-es táp.

Vidd át a `home-server-telepito.sh` fájlt a szerverre, és futtasd. Windowsról, PowerShellből:

```powershell
scp home-server-telepito.sh FELHASZNALO@SZERVER-IP:
ssh -t FELHASZNALO@SZERVER-IP "sudo bash home-server-telepito.sh"
```

A telepítő sorban:

1. megnézi, hogy a gép alkalmas-e, és ha nem, semmit sem változtat,
2. feltelepíti a Dockert a hivatalos csomagforrásból,
3. elindítja a Portainert, és véletlen jelszóval létrehozza benne az admin felhasználót,
4. a Portainerben létrehozza a `home_db` stacket (PostgreSQL, MinIO, PostgreSQL MCP),
5. elindítja az átjárót és a Node.js projektek futtatóját,
6. kiírja az **IP-címet és a tokent**.

Ha a gépen már van Portainer, `home_db` stack vagy kézzel telepített átjáró, a telepítő megáll, és nem nyúl hozzájuk.

### Parancsok a szerveren

| Parancs | Mit csinál? |
| --- | --- |
| `sudo home-server allapot` | Megmutatja, mi fut és mi nem. |
| `sudo home-server uj-token` | Új tokent ad. A régi azonnal megszűnik. |
| `sudo home-server jelszavak` | Kiírja a Portainer, a MinIO és a PostgreSQL belépési adatait. |
| `sudo home-server torrent` | Telepíti a torrent klienst. 15 GB helyet lefoglal, és megnyitja az 51413-as portot a gépen. |
| `sudo home-server eltavolitas` | Mindent leállít. A fájlok és az adatbázis megmaradnak. |

Frissítés: futtasd le ugyanígy az újabb `home-server-telepito.sh` fájlt. Az adatok és a token megmaradnak.

## 2. A Windows-alkalmazás

1. Futtasd a `Home-Server-Telepito-1.0.0.exe` fájlt.
   A telepítő nincs digitálisan aláírva, ezért a Windows figyelmeztethet: **További információ → Futtatás mindenképpen**.
2. Az alkalmazásban nyisd meg a **Beállítások** oldalt, és add meg a szerver **IP-címét** és a **tokent**.
3. Kattints a **Mentés és kapcsolódás** gombra.

A tokent a Windows titkosítva tárolja, legközelebb nem kell beírni.

Ha a weboldal is telepítve van, az admin fiókját szintén a **Beállítások** oldalon hozhatod létre, és később ott adhatsz neki új nevet vagy jelszót.

## Biztonság

- A token olyan, mint egy jelszó. Aki ismeri, eléri a fájljaidat és az adatbázisodat, átírhatja a weboldal admin jelszavát, és programot futtathat a szerveren a projektek elkülönített részében. Ne küldd el senkinek.
- Ha kiszivárgott, kérj újat. Az átjáró kiadja az alkalmazásnak a MinIO és a PostgreSQL jelszavát is, ezért új token után ezek a régi token birtokosánál maradhatnak. Kívülről viszont az átjáró nélkül nem használhatók.
- Saját domainnel otthonon kívülről is elérhető, nyitott port nélkül, Cloudflare Tunnelen át: `pi/home-server-domain.py`. Az alkalmazás címén a Cloudflare a token mellett e-mailes kódot is kér.
- A szerveren két port nyílik meg a hálózat felé: a 8443 (átjáró) és a 9443 (Portainer). A többi szolgáltatás csak a szerveren belül érhető el.
- **Ne nyisd meg ezeket a portokat a routeren az internet felé.** Távolról VPN-nel érd el az otthoni hálózatot.
- A Portainer tanúsítványa önaláírt, ezért a böngésző az első megnyitáskor figyelmeztet.
- A jelszavak a szerveren a `/etc/home-server/adatok.json` fájlban vannak, amelyet csak a rendszergazda olvashat.

## Hol vannak az adatok?

| Hely a szerveren | Tartalom |
| --- | --- |
| `/srv/home-server/minio` | feltöltött fájlok |
| `/srv/home-server/postgres` | adatbázis |
| `/srv/home-server/portainer` | a Portainer beállításai |
| `/srv/projektek` | Node.js projektek |
| `/srv/torrent` | torrentek |
| `/etc/home-server` | jelszavak |

**Biztonsági mentés nincs beépítve.** Pótolhatatlan fájlokból tarts másolatot máshol is.

## Fejlesztés

Node.js 22 vagy újabb és Python 3 kell hozzá.

```powershell
npm install              # függőségek, köztük az ffmpeg
npm start                # az alkalmazás indítása
npm run telepito         # dist/Home-Server-Telepito-<verzió>.exe
npm run szerver-csomag   # dist/home-server-telepito.sh
```

| Mappa | Tartalom |
| --- | --- |
| `electron/` | az alkalmazás háttérfolyamata: kapcsolatok, feltöltés, lejátszás |
| `src/` | a felület (HTML, CSS, JavaScript), magyarul és angolul |
| `szerver/` | a szerver telepítője és a csomagoló |
| `web/` | a webes kezelőfelület (Next.js, TypeScript) |
| `pi/` | a szerveren futó részek: átjáró, projektek futtatója, torrent |

A `dist/` mappa nem kerül a Gitbe, a telepítőket a fenti parancsok készítik el.

## Források

- A Föld és a felhők képe a [three-globe](https://github.com/vasturiano/three-globe) csomagból, a Mars képe az USGS Viking-mozaikjából (OpenPlanetary) származik.
- Betűtípus: Chakra Petch, SIL Open Font License (`src/fonts/OFL.txt`).
- A lejátszáshoz a telepítő tartalmazza az [ffmpeg](https://ffmpeg.org) programot, GPL licenccel.

# Home Server – webes kezelőfelület

Weboldal az otthoni szerverhez. Regisztrálni csak meghívókóddal lehet. Az admin dönti el, hogy ki melyik tárolót, mappát, fájlt és torrentet látja, és mit tehet velük.

Next.js és TypeScript. A felhasználók a meglévő PostgreSQL-ben, külön adatbázisban (`home_server_web`) vannak, a fájlok a MinIO-ban.

## Telepítés a Pi-re

Előbb a `home-server-atjaro` kell. A saját gépeden:

```powershell
cd web
npm install
npm run csomag        # dist/home-server-web.tgz
cd ..
scp dist/home-server-web.tgz pi/home-server-web.py FELHASZNALO@SZERVER-IP:
ssh -t FELHASZNALO@SZERVER-IP "sudo python3 home-server-web.py telepites"
ssh -t FELHASZNALO@SZERVER-IP "sudo home-server-web admin-kulcs"
```

Az utolsó parancs kiírja a címet és a kulcsot, amellyel az első admin regisztrál. A kulcsot ne küldd el senkinek. Frissítés ugyanígy: ha az új változat nem indul el, az előző áll vissza.

| Parancs a szerveren | Mit csinál? |
| --- | --- |
| `sudo home-server-web admin-kulcs` | Az első admin kulcsa, amíg nincs admin. |
| `sudo home-server-web jelszo NÉV` | Egy óráig érvényes, egyszer használható link új jelszóhoz. |
| `sudo home-server-web eltavolitas` | Leállítja az oldalt. A felhasználók és a jogok megmaradnak. |

## Domain

Az oldal most titkosítatlan HTTP-n fut, ezért **csak otthoni hálózaton használd, és ne nyiss hozzá portot a routeren**. Interneten csak HTTPS-t adó proxy mögött legyen elérhető. A proxy állítsa be az `X-Forwarded-Proto: https` fejlécet, az új címet pedig az admin beállításaiban kell megadni, mert az kerül a kiküldött linkekbe.

## Fejlesztés

A szükséges környezeti változók a `lib/env.ts` fájlban vannak, helyben egy `.env.local` fájlba írhatók (nem kerül a Gitbe).

```powershell
npm install
npm run dev     # http://localhost:3000
npm test
```

#!/bin/bash
# Makes the key that signs the Android app, once for this repository: bash mobile/make-android-key.sh
# Keep the folder safe. Without this key, nobody can install a newer version over an installed app.
set -euo pipefail
umask 077

folder="$HOME/ultron-android-key"
[ ! -e "$folder" ] || { echo "There is a key already: $folder" >&2; exit 1; }
mkdir "$folder"
cd "$folder"

openssl rand -hex 24 > password.txt
openssl req -x509 -newkey rsa:4096 -sha256 -days 11000 -nodes -subj "/CN=Ultron" -keyout key.pem -out certificate.pem 2> /dev/null
openssl pkcs12 -export -name ultron -inkey key.pem -in certificate.pem -passout file:password.txt -out ultron-android.p12
base64 < ultron-android.p12 | tr -d '\n' > ultron-android.p12.txt
rm key.pem certificate.pem

echo "The key is in $folder. Keep a copy of the folder in a safe place, and never send it to anyone."

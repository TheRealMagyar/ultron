#!/bin/bash
# Installs the server package on this machine and checks it: sudo bash test/server-install.sh <home-server-install.sh> [options of install]
# It is made for a throwaway machine: it installs, updates, removes and reinstalls the whole server.
set -euo pipefail

package=$1
shift

fail() { echo "FAILED: $*" >&2; exit 1; }
# The output holds the token, the registration key and passwords, so it is never printed.
quiet() { "$@" > /tmp/output 2>&1 || { sed -E 's/hs1_[A-Za-z0-9_-]+/hs1_***/g; s/(Key: +).*/\1***/' /tmp/output; fail "$1 $2"; }; }
sql() { docker exec -i home_db-postgres-1 psql -U homeserver -v ON_ERROR_STOP=1 -qtA; }

token_hash() { python3 -c 'import json; print(json.load(open("/etc/home-server-atjaro/config.json"))["token_sha256"])'; }

all_running() {
  for _ in $(seq 60); do
    home-server status > /tmp/status
    grep -q "NOT RUNNING" /tmp/status || { cat /tmp/status; return; }
    sleep 2
  done
  cat /tmp/status
  fail "a service does not run"
}

echo "== First installation"
quiet bash "$package" "$@"
grep -Eq '^ +Token: +hs1_' /tmp/output || fail "no token was printed"
grep -q 'This part failed' /tmp/output && { sed -n '/This part failed/,/^== /p' /tmp/output; fail "an optional part"; }
all_running
curl -fsS -o /dev/null http://127.0.0.1:8088/login || fail "the website does not answer"

echo "== The phone app gets in only with a sign-in, and its queries can only read"
for route in admin databases projects; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:8088/api/app/$route")
  [ "$code" = 401 ] || fail "/api/app/$route answers $code without a sign-in"
done
reader() {
  local password
  password=$(python3 -c 'import json; print(json.load(open("/srv/home-server-web/beallitasok.json"))["POSTGRES_READER_PASSWORD"])')
  docker exec -i -e PGPASSWORD="$password" home_db-postgres-1 psql -h 127.0.0.1 -U home_server_reader -v ON_ERROR_STOP=1 -qtA -d "$1"
}
[ "$(reader homeserver <<< 'SELECT 1;')" = 1 ] || fail "the reader cannot sign in"
for query in "CREATE TABLE no (a int)" "SELECT pg_read_file('PG_VERSION')" "SET ROLE homeserver" \
  "SELECT set_config('role','none',true), query_to_xml('select pg_read_file(''PG_VERSION'')',true,true,'')"; do
  if reader homeserver <<< "$query;" > /dev/null 2>&1; then fail "the reader may run: $query"; fi
done
if reader home_server_web <<< "SELECT 1;" > /dev/null 2>&1; then fail "the reader can open the database of the website"; fi

echo "== Only the encrypted ports, the website and the torrents may be open to the network"
open=$(ss -Hltn | awk '{print $4}' | grep -Ev '^(127\.|\[::1\])' | sed 's/.*://' | sort -un)
for port in 5432 8000 8092 9010 9011; do
  if grep -qx "$port" <<< "$open"; then fail "port $port is open to the network"; fi
done
for port in 8443 8088 9443; do grep -qx "$port" <<< "$open" || fail "port $port is closed"; done

echo "== Installing again keeps the data and the token"
sql <<< "CREATE TABLE install_test (word text); INSERT INTO install_test VALUES ('kept');"
token=$(token_hash)
quiet bash "$package" "$@"
grep -q 'The earlier token still works' /tmp/output || fail "the token changed"
[ "$(token_hash)" = "$token" ] || fail "the token changed"
[ "$(sql <<< 'SELECT word FROM install_test;')" = kept ] || fail "the data is gone"
all_running

echo "== Removing it leaves nothing running, and a new installation finds the data"
quiet home-server uninstall
[ -z "$(docker ps -q)" ] || { docker ps; fail "containers are still running"; }
quiet bash "$package" "$@"
[ "$(sql <<< 'SELECT word FROM install_test;')" = kept ] || fail "the data is gone"
all_running
sql <<< "DROP TABLE install_test;"

echo "The server package works on $(. /etc/os-release; echo "$PRETTY_NAME"), $(uname -m)."

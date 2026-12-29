#!/bin/bash
# Opens a local control panel; no camera, microphone, admin password or Google secret.
set -eu
umask 077
cd "$(dirname "$0")"
BASE="$HOME/Library/Application Support/KayaliCast24"
mkdir -p "$BASE"
if ! /usr/bin/curl --silent --fail --max-time 2 http://127.0.0.1:18756/ping | /usr/bin/grep -qx 'KayaliCast24-v1'; then
  /usr/bin/nohup /usr/bin/perl "$PWD/kayalicast24.pl" "$BASE" >"$BASE/panel.log" 2>&1 </dev/null &
  for i in {1..20}; do
    /usr/bin/curl --silent --fail --max-time 1 http://127.0.0.1:18756/ping | /usr/bin/grep -qx 'KayaliCast24-v1' && break
    sleep 1
  done
fi
if /usr/bin/curl --silent --fail --max-time 2 http://127.0.0.1:18756/ping | /usr/bin/grep -qx 'KayaliCast24-v1'; then
  /usr/bin/open http://127.0.0.1:18756/
else
  echo 'KayalıCast 24 saat paneli açılamadı. Başka bir uygulama 18756 portunu kullanıyor olabilir.'
  read -r -p 'Kapatmak için Enter tuşuna basın.' _
fi

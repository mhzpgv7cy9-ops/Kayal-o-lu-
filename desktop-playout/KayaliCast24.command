#!/bin/bash
# Opens a local control panel; no camera, microphone, admin password or Google secret.
set -eu
umask 077
cd "$(dirname "$0")"
BASE="$HOME/Library/Application Support/KayaliCast24"
mkdir -p "$BASE"
PANEL='http://127.0.0.1:18756'
ping_panel() { /usr/bin/curl --silent --fail --max-time 2 "$PANEL/ping" 2>/dev/null || true; }
OLD=$(ping_panel)
if [ "$OLD" = 'KayaliCast24-v1' ] || [ "$OLD" = 'KayaliCast24-v2' ] || [ "$OLD" = 'KayaliCast24-v3' ]; then
  # Ask the verified old loopback panel to quit using its own CSRF token.
  # /quit refuses while an encoder/preparation is active; never kill that process.
  TOKEN=$(/usr/bin/curl --silent --fail --max-time 3 "$PANEL/" | /usr/bin/perl -ne 'while (/<input type="hidden" name="token" value="([a-f0-9]{64})">/g){$t{$1}=1}END{print((keys %t)[0]) if keys(%t)==1}' || true)
  case "$TOKEN" in
     ''|*[!0-9a-f]*) CODE='failed' ;;
     *) if [ "${#TOKEN}" -eq 64 ]; then
          CODE=$(printf 'token=%s' "$TOKEN" | /usr/bin/curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}' --header "Origin: $PANEL" --header 'Content-Type: application/x-www-form-urlencoded' --data-binary @- "$PANEL/quit" || true)
        else CODE='failed'; fi ;;
  esac
  unset TOKEN
  if [ "$CODE" != '200' ]; then
    echo 'Eski yerel motor kapatılamadı veya meşgul. Yayını/kurulumu durdurmadan yeni sürüm başlatılmayacak.'
    /usr/bin/open "$PANEL/"
    exit 0
  fi
  for i in {1..8}; do
    [ "$(ping_panel)" != "$OLD" ] && break
    sleep 1
  done
  unset CODE
fi
if [ "$(ping_panel)" != 'KayaliCast24-v4' ]; then
  CURRENT=$(ping_panel)
  if [ "$CURRENT" = 'KayaliCast24-v1' ] || [ "$CURRENT" = 'KayaliCast24-v2' ] || [ "$CURRENT" = 'KayaliCast24-v3' ]; then
    echo 'Eski motor halen çalışıyor. Güvenlik için yeni motor başlatılmadı.'
    /usr/bin/open "$PANEL/"
    exit 0
  fi
  /usr/bin/nohup /usr/bin/perl "$PWD/kayalicast24.pl" "$BASE" >"$BASE/panel.log" 2>&1 </dev/null &
  for i in {1..20}; do
    [ "$(ping_panel)" = 'KayaliCast24-v4' ] && break
    sleep 1
  done
fi
if [ "$(ping_panel)" = 'KayaliCast24-v4' ]; then
  /usr/bin/open "$PANEL/"
else
  echo 'KayalıCast 24 saat paneli açılamadı. Başka bir uygulama 18756 portunu kullanıyor olabilir.'
  read -r -p 'Kapatmak için Enter tuşuna basın.' _
fi

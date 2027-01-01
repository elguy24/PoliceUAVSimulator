#!/usr/bin/env bash
# Build download/PoliceUAVSimulator-Setup.exe for the current version (update/latest.json).
# Needs: python3, node/npx, 7z (p7zip-full), makensis (nsis). Runs on Linux.
# The Electron runtime (Police UAV Simulator.exe 33.2.1 with its icon, DLLs, locales) is taken from the previous installer,
# so only the app inside (resources/app.asar = desktop/app + the split simulator in www/) changes.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
# INSTALLER_TOKEN: the server secret of the same name (see server/cloudflare/wrangler.toml); never commit it.
: "${INSTALLER_TOKEN:?set INSTALLER_TOKEN to the value of the server secret INSTALLER_TOKEN}"
[[ "$INSTALLER_TOKEN" =~ ^[A-Za-z0-9_-]{16,}$ ]] || { echo "INSTALLER_TOKEN: letters, digits, - and _ only, 16 or more"; exit 1; }
if grep -q '@LICENSE_PUBLIC_KEY@' desktop/app/main.js; then echo "desktop/app/main.js has no license public key yet"; exit 1; fi
VERSION="$(python3 -c 'import json;print(json.load(open("update/latest.json"))["version"])')"
OUTFILE="${OUT:-$ROOT/download/PoliceUAVSimulator-Setup.exe}"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
echo "== installer $VERSION"
7z x -y -o"$W/rt" download/PoliceUAVSimulator-Setup.exe -x'!$PLUGINSDIR' -x'!Uninstall.exe' -x'!resources/app.asar' >/dev/null
test -f "$W/rt/Police UAV Simulator.exe"
mkdir -p "$W/app/www"
# The shell files are minified like the simulator; node --check stops a broken result.
python3 - "$W/app" <<'PY'
import sys; sys.path.insert(0,'tools'); import minify
for n in ('main.js','preload.js','phone_server.js'): open(sys.argv[1]+'/'+n,'w',encoding='utf-8').write(minify.js(open('desktop/app/'+n,encoding='utf-8').read()))
PY
for f in main preload phone_server; do node --check "$W/app/$f.js"; done
# adb.exe must sit outside app.asar (next to it, under resources/) - a binary packed inside an asar archive is not a real
# file the OS can spawn as a process.
mkdir -p "$W/rt/resources/vendor/platform-tools/win"
cp desktop/vendor/platform-tools/win/* "$W/rt/resources/vendor/platform-tools/win/"
python3 - "$W/app/package.json" "$VERSION" <<'PY'
import json,sys
p=json.load(open('desktop/app/package.json')); p['version']=sys.argv[2]; json.dump(p,open(sys.argv[1],'w'),indent=2)
PY
python3 tools/build_split.py update/UAV_Simulator.html "$W/app/www" >/dev/null
cp desktop/icon.png "$W/app/www/"
npx -y @electron/asar@3 pack "$W/app" "$W/rt/resources/app.asar"
makensis -V2 -DACTKEY="$INSTALLER_TOKEN" -DVERSION="$VERSION" -DSRC="$W/rt" -DOUT="$OUTFILE" "$ROOT/desktop/installer.nsi"
ls -la "$OUTFILE"

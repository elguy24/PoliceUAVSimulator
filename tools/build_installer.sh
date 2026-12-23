#!/usr/bin/env bash
# Build download/PoliceUAVSimulator-Setup.exe for the current version (update/latest.json).
# Needs: python3, node/npx, 7z (p7zip-full), makensis (nsis). Runs on Linux.
# The Electron runtime (Police UAV Simulator.exe 33.2.1 with its icon, DLLs, locales) is taken from the previous installer,
# so only the app inside (resources/app.asar = desktop/app + the split simulator in www/) changes.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
VERSION="$(python3 -c 'import json;print(json.load(open("update/latest.json"))["version"])')"
OUTFILE="${OUT:-$ROOT/download/PoliceUAVSimulator-Setup.exe}"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
echo "== installer $VERSION"
7z x -y -o"$W/rt" download/PoliceUAVSimulator-Setup.exe -x'!$PLUGINSDIR' -x'!Uninstall.exe' -x'!resources/app.asar' >/dev/null
test -f "$W/rt/Police UAV Simulator.exe"
mkdir -p "$W/app/www"
cp desktop/app/main.js desktop/app/preload.js desktop/app/phone_server.js "$W/app/"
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
ACTKEY="$(node -e "const c=require('crypto');const s=['uav','sim','lock','v1','e7c4'].join('-');console.log(c.createHmac('sha256',s).update('activate|installer').digest('hex'))")"
makensis -V2 -DACTKEY="$ACTKEY" -DVERSION="$VERSION" -DSRC="$W/rt" -DOUT="$OUTFILE" "$ROOT/desktop/installer.nsi"
ls -la "$OUTFILE"

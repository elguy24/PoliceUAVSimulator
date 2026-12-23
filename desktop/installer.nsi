; Police UAV Simulator: Windows installer (NSIS 3, Unicode). Built by tools/build_installer.sh.
; Same install folder, registry keys and shortcuts as the original installer, so it upgrades an existing installation in place.
; The pilot data (accounts, results, settings) lives in %APPDATA%\PoliceUAVSimulator and is never touched.
Unicode true
!include "MUI2.nsh"
!ifndef VERSION
  !error "pass /DVERSION=x.y.z"
!endif
!ifndef SRC
  !error "pass /DSRC=<folder with the packed app>"
!endif
!ifndef ACTKEY
  !error "pass /DACTKEY=<activation key>"
!endif
!ifndef OUT
  !define OUT "PoliceUAVSimulator-Setup.exe"
!endif
!define NAME_HE 'סימולטור מדור כטב$\"מ'
!define EXE "Police UAV Simulator.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PoliceUAVSimulator"

Name "${NAME_HE}"
Caption "התקנת ${NAME_HE} ${VERSION}"
OutFile "${OUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\PoliceUAVSimulator"
InstallDirRegKey HKCU "Software\PoliceUAVSimulator" "InstallDir"
SetCompressor /SOLID lzma
SetCompressorDictSize 64
ShowInstDetails nevershow
BrandingText "Police UAV Unit"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1037 "ProductName" "Police UAV Simulator"
VIAddVersionKey /LANG=1037 "FileDescription" "Police UAV Simulator Setup"
VIAddVersionKey /LANG=1037 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "CompanyName" "Police UAV Unit"
VIAddVersionKey /LANG=1037 "LegalCopyright" "Police UAV Unit"

!define MUI_ICON "${__FILEDIR__}/setup.ico"
!define MUI_UNICON "${__FILEDIR__}/setup.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${__FILEDIR__}/modern-wizard.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${__FILEDIR__}/modern-wizard.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "ברוכים הבאים להתקנת ${NAME_HE}"
!define MUI_WELCOMEPAGE_TEXT "האשף יתקין את ${NAME_HE} גרסה ${VERSION} במחשב.$\r$\n$\r$\nאם הסימולטור כבר מותקן, הוא יעודכן במקום. החשבונות, התוצאות וההגדרות נשמרים.$\r$\n$\r$\nהמשחק עובד גם בלי חיבור לאינטרנט. מומלץ לחבר את שלט ה-DJI או גיימפאד לפני ההפעלה.$\r$\n$\r$\nלחץ הבא כדי להמשיך."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "הפעל את ${NAME_HE} עכשיו"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

Section "Install"
  nsExec::Exec 'taskkill /F /IM "${EXE}"'
  Sleep 800
  SetOutPath "$INSTDIR"
  ; the simulator inside the app (resources\app.asar) is replaced as a whole; nothing else of the old version is needed
  Delete "$INSTDIR\resources\app.asar"
  File /r "${SRC}/*.*"
  ; bind this install to this computer (see the install lock in main.js); a copied folder has no valid license.dat
  Delete "$INSTDIR\license.dat"
  nsExec::Exec '"$INSTDIR\${EXE}" --uavsim-activate=${ACTKEY}'
  Pop $0
  IfFileExists "$INSTDIR\license.dat" +2 0
    MessageBox MB_OK|MB_ICONSTOP "לא ניתן היה לרשום את ההתקנה במחשב הזה, והסימולטור לא יופעל. נסה להריץ את ההתקנה שוב."
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\PoliceUAVSimulator" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${NAME_HE} (Police UAV Simulator)"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Police UAV Unit"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  CreateShortCut "$DESKTOP\${NAME_HE}.lnk" "$INSTDIR\${EXE}"
  CreateDirectory "$SMPROGRAMS\${NAME_HE}"
  CreateShortCut "$SMPROGRAMS\${NAME_HE}\${NAME_HE}.lnk" "$INSTDIR\${EXE}"
  CreateShortCut "$SMPROGRAMS\${NAME_HE}\הסרת ההתקנה.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM "${EXE}"'
  Sleep 800
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\${NAME_HE}.lnk"
  RMDir /r "$SMPROGRAMS\${NAME_HE}"
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\PoliceUAVSimulator"
SectionEnd

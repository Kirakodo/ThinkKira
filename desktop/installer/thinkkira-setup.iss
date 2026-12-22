; Installationsdatei für das ThinkKira-PC-Programm (Windows 10/11, x64), aufgebaut wie jarvis-setup.iss (Jarvis_AMP).
; Gebaut von .github/workflows/pc-programm.yml (Inno Setup 6.3 oder neuer), Ergebnis im Release "pc-programm":
;   https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe
; Inhalt: das fertige Electron-Programm aus dist-desktop\win-unpacked (electron-builder, Ziel "dir").
; Installiert nur ins Benutzerprofil (%LOCALAPPDATA%\Programs\ThinkKira), keine Administratorrechte nötig.
; Aussehen wie Design C: dunkel, Grund #0E1116, Bilder aus make_images.py (assets/logo.png).
;
; Nur für Tests (CI), ohne Fenster: thinkkira-setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART

#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif

[Setup]
AppId={{3C9A6E21-7B4F-4E8D-9A15-2F6B8D0C4E77}
AppName=ThinkKira
AppVersion={#AppVersion}
AppVerName=ThinkKira {#AppVersion}
AppPublisher=devsven.de
AppPublisherURL=https://devsven.de/Key/ThinkKira
AppSupportURL=https://devsven.de/Key/ThinkKira
AppUpdatesURL=https://github.com/Kirakodo/ThinkKira/releases/tag/pc-programm
AppCopyright=Copyright (C) 2026 devsven.de
VersionInfoCompany=devsven.de
VersionInfoCopyright=Copyright (C) 2026 devsven.de
VersionInfoDescription=ThinkKira Installation
VersionInfoProductName=ThinkKira
VersionInfoProductVersion={#AppVersion}
VersionInfoVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\ThinkKira
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=no
PrivilegesRequired=lowest
OutputDir=..\..\ausgabe
OutputBaseFilename=thinkkira-setup
SetupIconFile=..\..\assets\icon.ico
UninstallDisplayIcon={app}\ThinkKira.exe
UninstallDisplayName=ThinkKira
CloseApplications=yes
Compression=lzma2
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; ThinkKira-Look
WizardImageFile=build\wizard-1x.bmp,build\wizard-2x.bmp
WizardSmallImageFile=build\wizard-small-1x.bmp,build\wizard-small-2x.bmp
WizardImageBackColor=$16110E
#if Ver >= EncodeVer(6, 6, 0)
WizardStyle=modern dark
#else
WizardStyle=modern
#endif
#if Ver >= EncodeVer(6, 7, 0)
WizardBackColor=#0E1116
#endif

[Languages]
Name: "de"; MessagesFile: "compiler:Languages\German.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktop"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Messages]
de.WelcomeLabel1=ThinkKira auf diesem PC
de.WelcomeLabel2=Ein Programm für ThinkKira M5, SX und GAT: Firmware aufspielen, Gerät einstellen, Bildschirm gestalten und Karten.%n%nVerbindung per WLAN, Bluetooth oder USB.
en.WelcomeLabel1=ThinkKira on this PC
en.WelcomeLabel2=One program for ThinkKira M5, SX and GAT: install firmware, configure the device, design the screen and maps.%n%nConnect via Wi-Fi, Bluetooth or USB.

[Files]
Source: "..\..\dist-desktop\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\ThinkKira"; Filename: "{app}\ThinkKira.exe"
Name: "{userdesktop}\ThinkKira"; Filename: "{app}\ThinkKira.exe"; Tasks: desktop

[Run]
Filename: "{app}\ThinkKira.exe"; Description: "{cm:LaunchProgram,ThinkKira}"; Flags: nowait postinstall skipifsilent
; Selbst-Update aus dem Programm (still): danach wieder starten
Filename: "{app}\ThinkKira.exe"; Flags: nowait runasoriginaluser; Check: WizardSilent

[Code]
// Vor dem Kopieren: laufendes ThinkKira beenden (Selbst-Update startet den Installer aus dem Programm heraus;
// sonst sind Dateien belegt und der stille Installer bricht ab). Ohne /T, damit der Installer selbst weiterläuft.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  R: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM ThinkKira.exe', '', SW_HIDE, ewWaitUntilTerminated, R);
  Sleep(1500);
  Result := '';
end;

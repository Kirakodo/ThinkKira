# ThinkKira – Phasenplan

Stand: 20.12.2026. Status: **Phase 2 fertig (lokal), wartet auf Svens OK für Phase 3.**

| Phase | Titel | Inhalt | Status |
|---|---|---|---|
| 1 | Bauwege wie die Vorlagen | Android-Signatur wie WeatherNow/Regalblick (4 Secrets), Windows-Installer mit Inno Setup wie Jarvis + Portable, Logo/Symbole | fertig |
| 2 | Werkzeuge einbinden | Loader, Konfigurator, Designer, Karte aus den Releases von M5/SX/GAT; firmware.php im Programm nachgebaut | fertig |
| 3 | Verbinden | WLAN (Standard, Suche per mDNS), Bluetooth (PC + Android), USB (PC) zentral im Programm | offen |
| 4 | Update ohne Kabel | M5/SX per Befehl `upd|go` über WLAN/Bluetooth, GAT per Bluetooth-DFU | offen |
| 5 | Firmware anpassen | wo nötig, z. B. Update über WLAN ohne Internet am Gerät | offen |
| 6 | Design + Sprache | Design C fertig, alle Texte DE/EN | offen (Grundlage steht) |
| 7 | Prüfen | Actions: EXE installieren/starten, APK im Emulator, Push nach Svens Ja | offen |
| 8 | README | Logo, echte Screenshots PC + Handy, Sprunglinks | offen (Grundlage steht) |

## Notizen

### Phase 1
- `android/app/build.gradle`: Signatur aus `THINKKIRA_KEYSTORE`, `THINKKIRA_KEYSTORE_PASSWORD`, `THINKKIRA_KEY_ALIAS`, `THINKKIRA_KEY_PASSWORD`; versionCode = Commits + 1000 (wie Regalblick).
- `android-app.yml`: ohne Secrets nur Test-APK, kein Release.
- `pc-programm.yml`: electron-builder (Ordner + Portable) → Inno Setup (`desktop/installer/thinkkira-setup.iss`) → Installieren/Starten/Entfernen im Lauf → Release `pc-programm`.
- Logo „HUD-Ring“ in `assets/`, Android-Symbole und Startbild neu.

### Phase 2
- `app/src/quelle.js` beantwortet die Abrufe der Werkzeuge an `https://tkfw.invalid/<gerät>/firmware.php` selbst (wie `web/flash/firmware.php`), lädt direkt von GitHub (PC: Hauptprogramm, Android: CapacitorHttp) und speichert Werkzeuge für offline.
- Getestet: Browser (Desktop + Handy-Größe, DE/EN) und PC-Programm (Electron unter Linux): alle Werkzeuge von M5, SX, GAT laden.
- Noch offen: SX hat keine Karte im Firmware-Repo. GAT-Werkzeuge sind nur Deutsch. Wetter (GAT) geht im Programm noch nicht. Android-Bau erst in Actions prüfbar.
- Offen für Sven: 4 Secrets anlegen, Push freigeben.

# ThinkKira – Phasenplan

Stand: 20.12.2026. Status: **Phase 4 fertig (main), wartet auf Svens OK für Phase 5.**

| Phase | Titel | Inhalt | Status |
|---|---|---|---|
| 1 | Bauwege wie die Vorlagen | Android-Signatur wie WeatherNow/Regalblick (4 Secrets), Windows-Installer mit Inno Setup wie Jarvis + Portable, Logo/Symbole | fertig |
| 2 | Werkzeuge einbinden | Loader, Konfigurator, Designer, Karte aus den Releases von M5/SX/GAT; firmware.php im Programm nachgebaut | fertig |
| 3 | Verbinden | WLAN (Standard, Suche per mDNS), Bluetooth (PC + Android), USB (PC) zentral im Programm | fertig (Test am echten Gerät offen) |
| 4 | Update ohne Kabel | M5/SX per Befehl `upd|go` über WLAN/Bluetooth, GAT per Bluetooth-DFU | fertig (Test am echten Gerät offen) |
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
- Offen für Sven: 4 Secrets anlegen, Push freigeben. → Secrets angelegt, Signatur geprüft.

### Phase 3
- Startseite „Verbindung“: WLAN ist Standard. Adresse eintragen oder **Im Netz suchen** (mDNS `_meshtastic._tcp`, die Firmware meldet `tk_model` + Version). Auswahl setzt `tk-wlan-host` (lesen die Werkzeuge) und wählt das Gerät passend.
- PC: Anfragen an Geräte im Heimnetz laufen über das Hauptprogramm (`tk-lan`, nur private Adressen und `.local`), Suche mit `multicast-dns` (`tk-suche`).
- Android: Plugin `TkNetz` (NsdManager) für die Suche, Klartext-HTTP im Heimnetz erlaubt. Bluetooth über `app/src/ble-bruecke.js` (baut `navigator.bluetooth` mit `@capacitor-community/bluetooth-le` nach).
- Getestet: PC-Programm mit nachgebautem Gerät (mDNS + HTTP-API): Suche findet es, Konfigurator verbindet per WLAN und tauscht Daten.
- Noch offen: Test mit echtem M5 (WLAN, Bluetooth am Handy, USB am PC).

### Phase 4
- Seite Firmware: Bereich „Update ohne Kabel“ (`app/src/update.js`).
- M5/SX: Programm verbindet per WLAN (Standard), Bluetooth oder USB (`app/src/geraet/live.js`, aus ThinkKiraM5 übernommen) und sendet `upd` / `upd|check` / `upd|go` auf Port 287. Das Gerät lädt die Firmware selbst aus GitHub → **braucht WLAN mit Internet**.
- GAT: Bluetooth-DFU (Nordic Legacy, `app/src/geraet/ble-dfu.js`) mit `thinkkira-gat-ota.zip`, nur Android. Chrome/Electron sperren den DFU-Dienst für Web Bluetooth → am PC per USB im Loader.
- PC: Bluetooth-Kopplung mit PIN (Electron `setBluetoothPairingHandler`, Abfrage in der Oberfläche).
- Getestet: PC-Programm mit nachgebautem Gerät (Meshtastic-HTTP + Port 287): verbinden, `upd`, `upd|check`, `upd|go` mit richtigen Anzeigen. GAT-DFU und Android nur gebaut, nicht am Gerät getestet.
- Für Phase 5: Update ohne Internet am Gerät (Programm schickt die .bin selbst) braucht eine Firmware-Änderung.


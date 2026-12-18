# ThinkKira – Phasenplan

Stand: 18.12.2026. Status: **Phase 1 fertig.**

| Phase | Titel | Inhalt | Status |
|---|---|---|---|
| 1 | Grundgerüst | Gemeinsame Oberfläche, PC-Programm (Electron), Android-App (Capacitor), Geräteliste M5/SX/GAT mit neuester Firmware, Bau + Download per GitHub Actions, Versionsnummer, KeyLink-Entwurf | fertig |
| 2 | Firmware installieren | Loader aus den Firmware-Repos einbinden: M5/SX per esptool-js, GAT per DFU. Version wählen, „Gerät komplett löschen“ standardmäßig aus. Nur PC | offen |
| 3 | Konfigurieren + Designer | Konfigurator und Designer per USB (PC) und Bluetooth (PC + Android) | offen |
| 4 | Android-Bluetooth | Verbindung über `@capacitor-community/bluetooth-le` statt Web Bluetooth, Rechte-Abfrage | offen |
| 5 | Karten, Wegpunkte, Routen | Karten-Werkzeug einbinden, Offline-Karten aufs Gerät | offen |
| 6 | Sichern + Update-Hinweis | Einstellungen sichern/wiederherstellen, Hinweis bei neuer Firmware und neuer Programm-Version | offen |
| 7 | Version 1.0 | Fester Signatur-Schlüssel, Handy- und PC-Test mit echten Geräten, KeyLink freischalten, `version-basis.txt` → 1.0 | offen |

## Notizen pro Phase

### Phase 1
- Gebaut: `app/` (Vite), `desktop/` (Electron, USB-/Bluetooth-Auswahl im Programm, Downloads über das Hauptprogramm), `android/` (Capacitor 9, Bluetooth-Rechte), Workflows `pc-programm.yml`, `android-app.yml`, `version-tag.yml`.
- KeyLink-Entwurf: `keylink/ThinkKira/` (Download, Anleitung), `web/download.php`.
- Getestet: Oberfläche im Browser zeigt M5, SX und GAT mit neuester Version.
- Offen für Sven: Secrets `THINKKIRA_KEYSTORE_B64`/`THINKKIRA_KEYSTORE_PASS` anlegen, Key „ThinkKira“ inaktiv anlegen, KeyLink-Dateien hochladen.

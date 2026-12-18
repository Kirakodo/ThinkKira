# ThinkKira

**Ein Programm für alle ThinkKira-Geräte, am PC und am Handy.**

ThinkKira installiert, aktualisiert und konfiguriert die ThinkKira-Firmwares. Designer, Karten, Wegpunkte und Routen sind auch drin. Am PC über USB und Bluetooth, am Android-Handy über Bluetooth.

<p align="center">
  <a href="https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe"><img src="https://img.shields.io/badge/Windows-herunterladen-2F6BFF?style=for-the-badge&logo=windows&logoColor=white" alt="Für Windows herunterladen"></a>
  <a href="https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk"><img src="https://img.shields.io/badge/Android-APK%20laden-34A853?style=for-the-badge&logo=android&logoColor=white" alt="Android-App herunterladen"></a>
  <a href="https://devsven.de/Key/ThinkKira"><img src="https://img.shields.io/badge/devsven.de-KeyLink-4FD1FF?style=for-the-badge&logo=googlechrome&logoColor=white" alt="KeyLink auf devsven.de"></a>
</p>

> **Stand: Phase 1 (Grundgerüst).** Zeigt die Geräte und die neueste Firmware. Die Werkzeuge kommen ab Phase 2. Plan: [docs/PHASENPLAN.md](docs/PHASENPLAN.md).

## Geräte

| Gerät | Board | Firmware |
| --- | --- | --- |
| ThinkKira M5 | Elecrow ThinkNode M5 (ESP32-S3) | [ThinkKiraM5](https://github.com/Kirakodo/ThinkKiraM5) |
| ThinkKira SX | LoRa V4 Kit (SX1262 + ESP32-S3) | [ThinkKiraSX](https://github.com/Kirakodo/ThinkKiraSX) |
| ThinkKira GAT | GAT562 30S T9 (nRF52840) | [ThinkKiraGAT](https://github.com/Kirakodo/ThinkKiraGAT) |

## Was ThinkKira kann

| Wo | Was |
| --- | --- |
| PC (Windows) | Firmware installieren und updaten, Konfigurator, Designer, Karten, Einstellungen sichern. USB und Bluetooth |
| Handy (Android) | Konfigurator, Designer, Karten, Wegpunkte. Bluetooth |

- **Installieren / Update:** holt die neueste Firmware direkt aus dem GitHub-Release des Geräts. Gerät komplett löschen nur auf Wunsch.
- **Konfigurieren:** Funk, Rollen, WLAN, Energie, SOS und alle anderen Einstellungen.
- **Designer:** Seiten, Startseite und Statuszeile gestalten.
- **Karten:** Offline-Karten, Wegpunkte und Routen planen und aufs Gerät laden.
- **Sichern:** Einstellungen speichern und auf ein anderes Gerät übertragen.

## Einrichtung

1. **Windows:** [thinkkira-setup.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe) herunterladen und starten (ohne Installation: [thinkkira-portable.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-portable.exe)).
2. **Android:** [thinkkira.apk](https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk) am Handy öffnen und installieren.
3. ThinkKira öffnen, Gerät per USB oder Bluetooth verbinden, Aktion wählen.

Details: [docs/ANLEITUNG.md](docs/ANLEITUNG.md).

## Updates

Jeder Stand auf `main` baut automatisch ein neues PC-Programm und eine neue App unter denselben Links. Die Versionsnummer (`X.Y.N`) steht oben im Programm.

## Für Entwickler

| Ordner | Inhalt |
| --- | --- |
| `app/` | gemeinsame Oberfläche (Vite, JavaScript), Geräteliste in `app/src/geraete.js` |
| `desktop/` | PC-Programm (Electron) |
| `android/` | Android-App (Capacitor) |
| `keylink/ThinkKira/` | Karten für devsven.de/Key/ThinkKira |
| `web/download.php` | Download-Proxy für den KeyLink |
| `.github/workflows/` | `pc-programm.yml`, `android-app.yml`, `version-tag.yml` |

```bash
npm install           # Node 24
npm run pc            # PC-Programm starten
npm run pc:bauen      # Windows-Installer in dist-desktop/
npm run android:sync  # Oberfläche ins Android-Projekt kopieren
```

Regeln für KI-Agenten: [CLAUDE.md](CLAUDE.md). Lizenz: GPL-3.0-only.

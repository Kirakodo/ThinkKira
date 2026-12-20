<p align="center"><img src="docs/bilder/banner.png" alt="ThinkKira" width="100%"></p>

# ThinkKira

**Ein Programm für alle ThinkKira-Geräte (M5, SX, GAT), am PC und am Handy.**

<p align="center">
  <a href="https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe"><img src="https://img.shields.io/badge/Windows-herunterladen-3B82F6?style=for-the-badge&logo=windows&logoColor=white" alt="Für Windows herunterladen"></a>
  <a href="https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk"><img src="https://img.shields.io/badge/Android-APK%20laden-2DD4BF?style=for-the-badge&logo=android&logoColor=white" alt="Android-App herunterladen"></a>
  <a href="https://devsven.de/Key/ThinkKira"><img src="https://img.shields.io/badge/devsven.de-KeyLink-0E1116?style=for-the-badge&logo=googlechrome&logoColor=white" alt="KeyLink auf devsven.de"></a>
</p>

> **Stand: v0.1 (Phase 5 von 8 fertig).** Werkzeuge, Verbinden (WLAN, Bluetooth, USB) und Update ohne Kabel (auch ohne Internet am Gerät) sind drin. Plan: [docs/PHASENPLAN.md](docs/PHASENPLAN.md).

## Inhalt

- [Funktionen](#funktionen)
- [Download](#download)
- [Installation](#installation)
- [Bedienung](#bedienung)
- [Geräte](#geräte)
- [Changelog](#changelog)
- [Für Entwickler](#für-entwickler)

## Funktionen

<p align="center"><img src="docs/bilder/pc-start.png" alt="ThinkKira am PC: Gerät wählen" width="80%"></p>

- **Firmware:** neueste Version aus dem GitHub-Release des Geräts aufspielen oder updaten. „Gerät komplett löschen“ nur auf Wunsch.
- **Update ohne Kabel:** M5 und SX per WLAN, Bluetooth oder USB anstoßen (Gerät lädt selbst), GAT per Bluetooth in der Android-App.
- **Konfigurator:** Funk, Kanäle, WLAN, Energie, SOS und alle anderen Einstellungen.
- **Designer:** Bildschirm-Seiten, Startseite und Menüs gestalten.
- **Karte:** Wegpunkte, Routen, Tracks und eigene Offline-Karten (M5 und GAT).
- **Verbinden:** WLAN ist Standard, Geräte im eigenen Netz werden gefunden. Dazu Bluetooth (PC und Android) und USB (PC).
- **Selbst-Update:** Das Programm meldet neue Versionen oben mit „Jetzt installieren“ (Android-App und installierte PC-Version, wie bei Jarvis).
- **Deutsch und Englisch** (oben rechts umschalten).

Die Werkzeuge kommen unverändert aus den Firmware-Repos, genau wie auf devsven.de. Neues Firmware-Release = Programm automatisch aktuell.

| | PC (Windows) | Android |
|---|---|---|
| Firmware aufspielen (USB) | ja | nein |
| Update ohne Kabel | M5/SX (WLAN, Bluetooth) | M5/SX (WLAN, Bluetooth), GAT (Bluetooth) |
| Konfigurator, Designer, Karte | ja | ja |
| Verbindung | WLAN, Bluetooth, USB | WLAN, Bluetooth |

## Download

| Datei | Für |
|---|---|
| [thinkkira-setup.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe) | Windows 10/11, mit Installation |
| [thinkkira-portable.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-portable.exe) | Windows, ohne Installation |
| [thinkkira.apk](https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk) | Android 8 oder neuer |

Oder alles über **https://devsven.de/Key/ThinkKira**.

## Installation

1. **Windows:** `thinkkira-setup.exe` herunterladen und starten. Keine Administratorrechte nötig. Das Programm landet im Startmenü.
2. **Android:** `thinkkira.apk` am Handy öffnen und installieren. Android fragt einmal, ob Installationen aus dieser Quelle erlaubt sind.
3. Updates: einfach die neue Datei über die alte installieren. Einstellungen bleiben erhalten.

## Bedienung

<p align="center"><img src="docs/bilder/pc-firmware.png" alt="Firmware aufspielen" width="48%"> <img src="docs/bilder/pc-designer.png" alt="Designer" width="48%"></p>

<p align="center"><img src="docs/bilder/handy-start.png" alt="ThinkKira am Handy: Gerät wählen" width="30%"> <img src="docs/bilder/handy-konfigurator.png" alt="ThinkKira am Handy: Konfigurator" width="30%"></p>

1. Unter **Start** das Gerät wählen (M5, SX oder GAT).
2. **WLAN (Standard):** rechts unter „Verbindung“ **Im Netz suchen** und das Gerät antippen, oder die Adresse eintragen.
3. Unten im Menü das Werkzeug wählen: **Firmware**, **Konfigurator**, **Designer** oder **Karte**.
4. Im Werkzeug oben **WLAN**, **Bluetooth** oder **USB** wählen und verbinden.

**Update ohne Kabel:** Seite Firmware → „Update ohne Kabel“ → verbinden → **Nach Update suchen** → **Update installieren**. Hat das Gerät kein Internet: **Ohne Internet** (das Programm gibt die Firmware im WLAN weiter).

<p align="center"><img src="docs/bilder/pc-update.png" alt="Update ohne Kabel" width="80%"></p>

Mehr: [docs/ANLEITUNG.md](docs/ANLEITUNG.md).

## Geräte

| Gerät | Board | Verbindung | Firmware |
|---|---|---|---|
| ThinkKira M5 | Elecrow ThinkNode M5 (ESP32-S3) | WLAN, Bluetooth, USB | [ThinkKiraM5](https://github.com/Kirakodo/ThinkKiraM5) |
| ThinkKira SX | LoRa V4 Kit (SX1262 + ESP32-S3) | WLAN, Bluetooth, USB | [ThinkKiraSX](https://github.com/Kirakodo/ThinkKiraSX) |
| ThinkKira GAT | GAT562 30S T9 (nRF52840) | Bluetooth, USB | [ThinkKiraGAT](https://github.com/Kirakodo/ThinkKiraGAT) |

## Changelog

### 0.1 (in Arbeit)
- Neues Design „Platine“ (dunkel, Elektro-Blau), Logo, Menü unten wie in den anderen Apps.
- Firmware, Konfigurator, Designer und Karte aus den Firmware-Releases eingebunden (M5, SX, GAT).
- Deutsch und Englisch.
- Verbinden: WLAN als Standard mit Gerätesuche im Netz, Bluetooth auch in der Android-App, USB am PC.
- Update ohne Kabel: M5/SX per WLAN/Bluetooth/USB, GAT per Bluetooth (Android). Bluetooth-Kopplung mit PIN am PC.
- Fix: Menüleiste unten wird von der Karte nicht mehr verdeckt (Android).
- Update ohne Internet am Gerät: Programm lädt die Firmware und gibt sie im WLAN weiter (M5 ab 0.9.4, SX ab 0.8.2).
- Selbst-Update: „Update verfügbar“ oben, ein Tipp installiert (Android: Paket-Installer, PC: still, startet neu).
- Windows: Installer (Inno Setup) und Portable-Version. Android: signiert wie WeatherNow und Regalblick.

## Für Entwickler

| Ordner | Inhalt |
|---|---|
| `app/` | gemeinsame Oberfläche (Vite, JavaScript). Geräte und Werkzeuge: `app/src/geraete.js` |
| `app/src/quelle.js` | lädt Firmware und Werkzeuge aus den GitHub-Releases (ersetzt `firmware.php`) |
| `desktop/` | PC-Programm (Electron), Installer in `desktop/installer/` |
| `android/` | Android-App (Capacitor) |
| `assets/` | Logo und Symbole |
| `keylink/ThinkKira/`, `web/download.php` | Karten und Download-Proxy für devsven.de |

```bash
npm install           # Node 24
npm run dev           # Oberfläche im Browser
npm run pc            # PC-Programm starten
npm run android:sync  # Oberfläche ins Android-Projekt kopieren
```

Regeln für KI-Agenten: [CLAUDE.md](CLAUDE.md). Lizenz: GPL-3.0-only.

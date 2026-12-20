# ThinkKira – Anleitung

## Installieren

**Windows:** [thinkkira-setup.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe) herunterladen und starten. Ohne Installation: [thinkkira-portable.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-portable.exe).

**Android:** [thinkkira.apk](https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk) am Handy öffnen und installieren. Android fragt einmal, ob Installationen aus dieser Quelle erlaubt sind.

Oder alles über **https://devsven.de/Key/ThinkKira**.

## Bedienen

1. Unter **Start** das Gerät wählen (M5, SX oder GAT).
2. **WLAN (Standard, M5 und SX):** rechts unter „Verbindung“ auf **Im Netz suchen** tippen und das Gerät antippen. Oder die Adresse eintragen (steht am Gerät unter Menü → WLAN & Web) und **Übernehmen**. Gerät und PC/Handy im selben WLAN.
3. Unten im Menü das Werkzeug wählen: **Firmware**, **Konfigurator**, **Designer**, **Karte**.
4. Im Werkzeug oben verbinden:
   - **WLAN:** Adresse ist schon eingetragen, nur **WLAN** drücken.
   - **Bluetooth:** Gerät aus der Liste wählen. Am Handy einmal Bluetooth erlauben.
   - **USB** (nur PC): Gerät per USB-C anschließen, Anschluss wählen (meist „USB Serial“, „CP210x“ oder „nRF“).

## Update ohne Kabel

- **M5 / SX:** Seite **Firmware** → oben „Update ohne Kabel“ → **WLAN** (oder Bluetooth/USB) → **Nach Update suchen** → **Update installieren**. Das Gerät lädt die Firmware selbst und startet neu. Es muss in einem WLAN mit Internet sein.
- **Ohne Internet am Gerät (M5/SX):** statt „Update installieren“ den Knopf **Ohne Internet** drücken. Das Programm lädt die Firmware und gibt sie dem Gerät im selben WLAN. Programm offen lassen. Am PC beim ersten Mal die Windows-Firewall-Frage mit „Zulassen“ beantworten.
- **GAT:** in der Android-App Seite **Firmware** → **Per Bluetooth updaten** → Gerät wählen → beim ersten Mal PIN eingeben (steht am Gerät). Am PC per USB im Werkzeug darunter.

## Programm aktuell halten

Gibt es eine neue Version, erscheint oben **Update verfügbar**. **Jetzt installieren** tippen. Android fragt beim ersten Mal, ob ThinkKira Apps installieren darf: erlauben. Am PC installiert sich das Programm still und startet neu. Die Portable-Version lädt nur die neue Datei herunter.

Sprache: oben rechts **DE / EN**.

## Was wo geht

| Funktion | PC | Android |
|---|---|---|
| Firmware installieren / updaten | ja | nein (Update per WLAN am Gerät) |
| Konfigurator, Designer | ja | ja |
| Karten, Wegpunkte, Routen | ja | ja |

## Updates

- **Firmware:** kommt immer aus dem neuesten Release des Firmware-Repos (ThinkKiraM5, ThinkKiraSX, ThinkKiraGAT).
- **Programm und App:** neue Version über dieselben Download-Links. Einstellungen bleiben erhalten.

## Fehlersuche

- **Kein Anschluss in der Liste:** anderes USB-Kabel (Datenkabel) probieren, Treiber für CP210x/CH340 installieren.
- **App lässt sich nicht über die alte installieren:** alte App deinstallieren (passiert nur, solange es noch keinen festen Signatur-Schlüssel gibt).

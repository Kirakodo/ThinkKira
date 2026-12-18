# ThinkKira – Anleitung

## Installieren

**Windows:** [thinkkira-setup.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe) herunterladen und starten. Ohne Installation: [thinkkira-portable.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-portable.exe).

**Android:** [thinkkira.apk](https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk) am Handy öffnen und installieren. Android fragt einmal, ob Installationen aus dieser Quelle erlaubt sind.

Oder alles über **https://devsven.de/Key/ThinkKira**.

## Gerät verbinden

- **PC, USB:** Gerät per USB-C anschließen, beim Gerät eine Aktion wählen, im Fenster den Anschluss wählen (meist „USB Serial“ oder „CP210x“).
- **PC und Handy, Bluetooth:** Bluetooth einschalten, Aktion wählen, Gerät aus der Liste wählen. Am Handy einmal Bluetooth erlauben.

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

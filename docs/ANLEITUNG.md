# ThinkKira – Anleitung

## Installieren

**Windows:** [thinkkira-setup.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe) herunterladen und starten. Ohne Installation: [thinkkira-portable.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-portable.exe).

**Android:** [thinkkira.apk](https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk) am Handy öffnen und installieren. Android fragt einmal, ob Installationen aus dieser Quelle erlaubt sind.

Oder alles über **https://devsven.de/Key/ThinkKira**.

## Bedienen

1. Unter **Start** das Gerät wählen (M5, SX oder GAT).
2. Rechts unter **Gerät verbinden** einmal verbinden:
   - **WLAN (Standard, M5 und SX):** **Im Netz suchen** und das Gerät antippen. Oder die Adresse eintragen (steht am Gerät unter Menü → WLAN & Web) und **Verbinden**. Gerät und PC/Handy im selben WLAN.
   - **Bluetooth:** Gerät aus der Liste wählen. Am Handy einmal Bluetooth erlauben, beim ersten Mal PIN eingeben (steht am Gerät).
   - **USB** (nur PC): Gerät per USB-C anschließen, Anschluss wählen (meist „USB Serial“, „CP210x“ oder „nRF“).
3. Fertig. Das Programm merkt sich das Gerät (**Gemerkte Geräte**) und verbindet sich beim nächsten Start und nach Abbrüchen im Hintergrund von selbst neu. Oben rechts steht, womit es verbunden ist (antippen = zur Verbindung).
4. Unten im Menü das Werkzeug wählen: **Firmware**, **Konfigurator**, **Designer**, **Karte**. Alle nutzen die Verbindung automatisch, kein Verbinden/Trennen mehr im Werkzeug.
5. **Trennen** nur bei Bedarf (Start → Gerät verbinden). **Vergessen** (Papierkorb) entfernt ein gemerktes Gerät.

Hinweis: Die Werkzeuge nutzen die zentrale Verbindung ab Firmware M5 0.9.5, SX 0.8.3 und GAT 0.9.7. Bei älteren Werkzeugen wird im Werkzeug selbst verbunden. Zum Aufspielen per USB gibt das Programm den USB-Anschluss auf der Seite Firmware frei.

## Gerät orten

1. Gerät verbinden (Start → Gerät verbinden).
2. Unten im Menü **Ortung** tippen.
3. Die Karte zeigt das Gerät (blau) und dich (türkis). Unten stehen Entfernung und Richtung.
4. **Piepen**: Gerät piept und blinkt 30 Sekunden. Taste am Gerät drücken = aus.
5. **Hinführen** öffnet die Karten-App, **Teilen** schickt die Position.

Hat das Gerät keinen GPS-Fix, zeigt die Seite die letzte bekannte Position (grau). Piepen braucht M5 0.9.6, SX 0.8.4 oder GAT 0.9.8.

## Update ohne Kabel

- **M5 / SX:** Seite **Firmware** → oben „Update ohne Kabel“ (nutzt die Verbindung von Start) → **Nach Update suchen** → **Update installieren**. Das Gerät lädt die Firmware selbst und startet neu. Es muss in einem WLAN mit Internet sein.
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

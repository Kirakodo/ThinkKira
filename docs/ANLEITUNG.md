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

## Mehrere Geräte gleichzeitig

1. Unter **Start → Gerät verbinden** einfach weitere Geräte verbinden. Alle bleiben verbunden, oben rechts steht die Anzahl.
2. Welches Gerät du bearbeitest: unter Start **Bearbeiten** tippen, oder oben im Werkzeug auf den Chip des Geräts. Ist es ein anderer Typ (M5/SX/GAT), öffnet sich das passende Werkzeug.
3. **Für alle übernehmen** (neben **Speichern** im Konfigurator, im Designer neben „Aufs Gerät übertragen“): Geräte ankreuzen → **An N Geräte senden**. Jedes Gerät bekommt einen Haken oder „Fehler“.
4. Die Geräte bleiben verbunden, bis du sie trennst, auch beim Wechsel zwischen den Seiten. Nur wenn du auf der Seite Firmware „Mit Kabel“ öffnest, wird USB kurz freigegeben und danach von selbst wieder verbunden.
5. WLAN und Sicherheit (Schlüssel) gehen nicht an andere Geräte. Ein Design geht nur an Geräte desselben Typs.

Braucht Firmware M5 0.9.7, SX 0.8.5 oder GAT 0.9.9 (Werkzeuge kommen mit dem Release).

## Gerät orten

1. Gerät verbinden (Start → Gerät verbinden).
2. Unten im Menü **Ortung** tippen.
3. Die Karte zeigt alle Geräte (blau, gewähltes mit türkisem Ring) und dich (türkis). Unten stehen Entfernung und Richtung zum gewählten Gerät, darunter die Liste aller Geräte. Gerät antippen = wählen. Gemerkte, nicht verbundene Geräte stehen grau mit ihrer letzten Position.
4. **Piepen**: Gerät piept und blinkt 30 Sekunden. Taste am Gerät drücken = aus.
5. **Hinführen** öffnet die Karten-App, **Teilen** schickt die Position.

Hat das Gerät keinen GPS-Fix, zeigt die Seite die letzte bekannte Position (grau). Piepen braucht M5 0.9.6, SX 0.8.4 oder GAT 0.9.8.

## Update ohne Kabel

- **M5 / SX:** Seite **Firmware** → oben „Update ohne Kabel“ (nutzt die Verbindung von Start) → **Nach Update suchen** → **Update installieren**. Das Gerät lädt die Firmware selbst und startet neu. Es muss in einem WLAN mit Internet sein.
- **Ohne Internet am Gerät (M5/SX):** statt „Update installieren“ den Knopf **Ohne Internet** drücken. Das Programm lädt die Firmware und gibt sie dem Gerät im selben WLAN. Programm offen lassen. Am PC beim ersten Mal die Windows-Firewall-Frage mit „Zulassen“ beantworten.
- **GAT:** in der Android-App Seite **Firmware** → **Per Bluetooth updaten** → Gerät wählen → beim ersten Mal PIN eingeben (steht am Gerät). Am PC per USB im Werkzeug darunter.

## Programm aktuell halten

Gibt es eine neue Version, erscheint oben **Update verfügbar**. **Jetzt installieren** tippen. Android fragt beim ersten Mal, ob ThinkKira Apps installieren darf: erlauben. Am PC lädt das Programm das Update (Fortschritt oben), installiert still und startet neu, auch die Portable-Version. Den Installer musst du nicht mehr selbst laden. Von Hand prüfen: **Start → Status → Programm aktualisieren**.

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

# ThinkKira – Anleitung

## Installieren

**Windows:** [thinkkira-setup.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe) herunterladen und starten. Ohne Installation: [thinkkira-portable.exe](https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-portable.exe).

**Android:** [thinkkira.apk](https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk) am Handy öffnen und installieren. Android fragt einmal, ob Installationen aus dieser Quelle erlaubt sind.

Oder alles über **https://devsven.de/Key/ThinkKira**.

## Bedienen

1. Unter **Start** das Gerät wählen (M5, SX oder GAT).
2. Unter **Start** steht **Verbunden** (oben) und **Geräte** (darunter). Das Programm sucht beim Öffnen von selbst (WLAN, am Handy auch Bluetooth; am PC Bluetooth nach Tipp auf **Nochmal suchen**).
   - Gerät in der Liste antippen: Kreis dreht sich, teal = verbunden. Gemerkte Geräte stehen immer in der Liste, bis du sie mit dem Papierkorb löschst.
   - Umschalter **Alle · WLAN · Bluetooth · USB** zeigt nur Geräte dieser Art.
   - **USB (PC):** Ein neu angestecktes Gerät steht nach etwa 2 Sekunden in der Liste („angesteckt, antippen zum Verbinden“). Umschalter **USB** → **USB-Geräte suchen** verbindet alle angesteckten ThinkKira-Geräte auf einmal, egal an welchem Anschluss.
   - **Gerät manuell hinzufügen …:** WLAN-Adresse eintippen (steht am Gerät unter Menü → WLAN & Web), oder **Bluetooth** / **USB** (nur PC) über das Auswahlfenster. Bluetooth beim ersten Mal: PIN vom Gerät eingeben. Es gilt die 6-stellige PIN, die beim Koppeln am Gerät erscheint; 123456 nur im Bluetooth-Modus „Fester PIN“. „Abbrechen“ gilt: Gefragt wird erst wieder, wenn du das Gerät selbst antippst.
3. Fertig. Das Programm merkt sich das Gerät und verbindet sich beim nächsten Start und nach Abbrüchen im Hintergrund von selbst neu. Oben rechts steht, womit es verbunden ist (antippen = zur Verbindung).
4. Unten im Menü das Werkzeug wählen. Ohne Gerät zeigt die Seite **Kein Gerät verbunden** und den Knopf **Verbindung einrichten**, der zu Start → Verbinden springt.
5. **Trennen:** oben bei **Verbunden** auf **✕**. **Vergessen:** Papierkorb in der Liste.

Hinweis: Die Werkzeuge nutzen die zentrale Verbindung ab Firmware M5 0.9.5, SX 0.8.3 und GAT 0.9.7. Bei älteren Werkzeugen wird im Werkzeug selbst verbunden. Zum Aufspielen per USB gibt das Programm den USB-Anschluss auf der Seite Firmware frei.

## Mehrere Geräte gleichzeitig

1. Unter **Start → Gerät verbinden** einfach weitere Geräte verbinden. Alle bleiben verbunden, oben rechts steht die Anzahl.
2. Welches Gerät du bearbeitest: unter Start **Bearbeiten** tippen, oder oben im Werkzeug auf den Chip des Geräts. Ist es ein anderer Typ (M5/SX/GAT), öffnet sich das passende Werkzeug.
3. **Für alle übernehmen** (neben **Speichern** im Konfigurator, im Designer neben „Aufs Gerät übertragen“): Geräte ankreuzen → **An N Geräte senden**. Jedes Gerät bekommt einen Haken oder „Fehler“.
4. Die Geräte bleiben verbunden, bis du sie trennst, auch beim Wechsel zwischen den Seiten. Jedes Gerät behält seine offene Seite: Umschalten verliert keine Eingabe, am Chip steht dann **nicht gespeichert**.
5. WLAN und Sicherheit (Schlüssel) gehen nicht an andere Geräte. Ein Design geht nur an Geräte desselben Typs.
6. Bekommt ein Gerät gerade Firmware, sind nur seine Seiten gesperrt. Die anderen kannst du weiter bearbeiten und auch dort Firmware aufspielen.

Braucht Firmware M5 0.9.7, SX 0.8.5 oder GAT 0.9.9 (Werkzeuge kommen mit dem Release).

## Alle Geräte zusammen einstellen

Beispiel: Die Live-Adresse hat sich geändert.

1. Unten **Gerät** tippen, dann oben **Alle Geräte** (ganz vorne, erscheint ab zwei Geräten).
2. **Live-Standort** antippen und die neue Adresse eintragen. Bei **Unterschiedlich** steht darunter, was jedes Gerät bisher hat.
3. Weiter unten **An N Geräte senden** tippen. Ein Gerät, das nichts bekommen soll, vorher abwählen.
4. Jedes Gerät meldet **Übernommen**. Startet es dabei neu, prüft das Programm danach, ob alles angekommen ist.

- Übertragen wird nur das Geänderte und nur an Geräte, die diese Einstellung haben. Unter **Ohne:** steht, was ein Gerät nicht kann.
- Ist ein Gerät nicht da, steht dort **Vorgemerkt**: Es bekommt die Änderung beim nächsten Verbinden. Passwörter und Schlüssel bleiben nur vorgemerkt, bis du das Programm schließt.
- Name, eigene Schlüssel und fester Standort bleiben bei jedem Gerät, wie sie sind.
- **Funk** und **Kanäle** am besten nur senden, wenn alle Geräte da sind. Sonst hören sie sich nicht, bis das letzte die Änderung hat.
- Ab Firmware M5 0.9.19: Licht aus nach. Ab GAT 0.9.22: SOS-Countdown, Wiederholen, Kanal und LED-Auswahl.

## GAT an der Pi-Brücke von Jarvis

Das GAT steckt per USB am Raspberry Pi (Home Assistant mit der Jarvis-Integration ab 1.5.0, oder Jarvis-Knoten) und erscheint im PC-Programm und in der App im selben WLAN.

1. GAT per USB an den Pi stecken, etwa eine halbe Minute warten.
2. Programm oder App → **Start** → **Nochmal suchen**. Den Pi („Pi-Brücke“) antippen.
3. Code holen (oder zu Jarvis sagen: „Zeig mir den ThinkKira-Code“):
   - Home Assistant: Einstellungen → Geräte & Dienste → **ThinkKira** (ab 0.3.0, sonst **Jarvis**) → Zahnrad → **ThinkKira-Programm oder App koppeln**.
   - Jarvis-Knoten: in Jarvis **Funktionen** → **Werkzeuge** → **Knoten** → Reiter **ThinkKira** → **Code zeigen**.
4. Code eintippen → **Koppeln**.

- Der Code gilt 10 Minuten und für ein Programm. PC und Handy brauchen jeweils einmal einen eigenen.
- PC und Handy können gleichzeitig mit dem GAT arbeiten. **Firmware** → **Aktualisieren** spielt über den Pi auf.
- Taucht der Pi nicht auf: **Gerät manuell hinzufügen …** → WLAN-Adresse des Pi eintippen.
- Programm wieder entfernen: dort, wo auch der Code steht.
- Die Verbindung zum Pi ist im Heimnetz nicht verschlüsselt. Den Port 8287 nie im Router öffnen. Von unterwegs geht der Weg über Home Assistant (nächster Abschnitt) oder Jarvis.

## Unterwegs über Home Assistant

Einmal am PC und einmal am Handy einrichten:

1. In Home Assistant die Integration ThinkKira ab Version 0.2.0 haben und alle Geräte dort hinzufügen, auch das GAT.
2. Internet-Adresse nachsehen: **Einstellungen** → **Home Assistant Cloud** → **Fernzugriff** (endet auf `.ui.nabu.casa`). Eine eigene https-Adresse geht auch.
3. ThinkKira → **Start** → **Unterwegs einrichten** → Adresse einfügen → **Bei Home Assistant anmelden**.
4. Mit einem Konto mit Administrator-Rechten anmelden.

- Test: am Handy WLAN ausschalten. Nach kurzer Zeit steht oben „Du bist unterwegs“.
- Zu Hause geht alles wieder direkt. Ist etwas nicht gespeichert oder läuft ein Update, wartet das Umschalten darauf.
- Zugriff wegnehmen: **Abmelden** im Programm, oder in Home Assistant im eigenen Profil → **Sicherheit** den Eintrag löschen.

## ThinkKira-Programm in Jarvis

1. Jarvis öffnen (PC, Browser oder App) → **Funktionen** → **Werkzeuge** → **Geräte (ESP)** → **ThinkKira-Programm**. Oder sagen: „Öffne ThinkKira“.
2. Die Geräte aus Jarvis verbinden sich beim ersten Mal von selbst. Fehlt eins: **Nochmal suchen**.
3. Weiter wie gewohnt: **Karte**, **Gerät**, **Designer**, **Firmware**.

- Geht auch von unterwegs. Zu Hause müssen dafür der PC mit Jarvis, ein Jarvis-Knoten oder Home Assistant laufen.
- Firmware: M5 und SX laden über WLAN selbst. Was per USB am Knoten oder PC steckt, spielt Jarvis auf, das GAT auch am Rechner mit Home Assistant. Ein GAT, das nur per Bluetooth erreichbar ist, geht dort nicht.
- Nicht dabei: MQTT für das GAT, „Ohne Internet“, neue Geräte ohne ThinkKira.

## ThinkKira in Home Assistant

1. Integration [ThinkKira für Home Assistant](https://github.com/Kirakodo/ThinkKiraHA#installation) ab Version 0.2.0 installieren und Home Assistant neu starten.
2. **Einstellungen → Geräte & Dienste**: die gefundenen ThinkKira-Geräte hinzufügen.
3. Links im Menü **ThinkKira** öffnen (nur für Administratoren).

- Nicht dabei: MQTT für das GAT, „Ohne Internet“, neue Geräte ohne ThinkKira.

## Einstellungen ändern

1. Gerät verbinden (Start), dann unten im Menü **Gerät** tippen.
2. Einstellung suchen (Feld oben) oder in den Gruppen antippen. Unter jedem Namen steht der aktuelle Wert.
3. Ändern und **Speichern**. Manche Einstellungen starten das Gerät kurz neu, das Programm verbindet sich von selbst wieder. Mit dem Pfeil oben links zurück zur Liste (am PC bleibt die Liste links stehen).
4. **Töne** und **Blaue LED** schaltest du direkt in der Liste, ohne Speichern.
5. **Einstellungen sichern** legt eine Datei an, **Sicherung einspielen** lädt sie wieder. Name, Kanäle und Einstellungen kommen auf jedes Gerät, der Schlüssel nur auf das Gerät, von dem die Sicherung stammt.
6. **Animationen:** Gruppe **App** → **Animationen** → Voll, Dezent oder Aus.

Der neue Aufbau braucht Firmware M5 0.9.8, SX 0.8.6, GAT 0.9.10 oder neuer.

### Zwei Geräte haben dieselbe Mesh-Nummer

Dann gelten sie im Funknetz als ein Gerät. Gib einem davon eine neue Nummer (Firmware ab M5 0.9.12, SX 0.8.10, GAT 0.9.14):

1. Nur eines der beiden Geräte bearbeiten: **Gerät** → **Sicherheit**.
2. **Neue Mesh-Nummer** tippen und bestätigen.
3. Warten, bis das Gerät neu gestartet ist. Name, Kanäle und Einstellungen bleiben, andere sehen es als neues Gerät.

## Konsole: Befehle ans Gerät

1. Gerät verbinden, dann **Gerät** → oben **Konsole**.
2. `help` antippen: Es erscheinen alle Befehle dieses Geräts.
3. Befehl antippen oder eintippen, z. B. `status`. Die Antwort steht darunter.

Steht dort „Ältere Firmware hat noch keine Konsole“: erst unter **Firmware** aktualisieren (ab M5 0.9.16, SX 0.8.15, GAT 0.9.19).

## Gerät orten

1. Gerät verbinden (Start → Gerät in der Liste antippen).
2. Unten im Menü **Karte** tippen, oben **Orten** wählen (daneben **Karten & Routen** für Wegpunkte, Routen und Kartenpaket).
3. Die Karte zeigt alle Geräte (blau, gewähltes mit türkisem Ring) und dich (türkis). Unten stehen Entfernung und Richtung zum gewählten Gerät, darunter die Liste aller Geräte. Gerät antippen = wählen. Gemerkte, nicht verbundene Geräte stehen grau mit ihrer letzten Position.
4. **Piepen**: Gerät piept und blinkt 30 Sekunden. Taste am Gerät drücken = aus.
5. **Hinführen** öffnet die Karten-App, **Teilen** schickt die Position.

Hat das Gerät keinen GPS-Fix, zeigt die Seite die letzte bekannte Position (grau). Piepen braucht M5 0.9.6, SX 0.8.4 oder GAT 0.9.8.

## Gerät ohne GPS

1. **Gerät** → **GPS** (M5, GAT) oder **Standort** (SX) öffnen.
2. Bei **Fester Standort** Breite und Länge eintragen, z. B. `52.3906, 13.0645` (Google Maps: Rechtsklick auf den Ort). Am Handy geht auch **Meinen Standort einsetzen**.
3. **Standort speichern** tippen. Andere im Mesh sehen diese Position. **Ausschalten** nimmt sie wieder weg.

Braucht Firmware M5 0.9.13, SX 0.8.11 oder GAT 0.9.15.

## Wetter am GAT

1. **Gerät** → **Wetter** öffnen.
2. Server-Adresse und API-Token deines WeatherNow-Servers eintragen.
3. Hat das GAT keine Position: bei **Ort** einen Namen oder Koordinaten eintragen. Dann **Speichern**.
4. **Wetter holen und ans Gerät senden** tippen.

Braucht Firmware GAT 0.9.15.

## Live-Standort

1. Adresse für alle Geräte: in Home Assistant **KiraPortal** → **Live-Seiten** → Seite anlegen und den Link kopieren. Für unterwegs den Link über Home Assistant Cloud nehmen.
2. **M5, SX** (senden selbst per WLAN): **Gerät** → **GPS** (M5) oder **Standort** (SX) → **Live-Standort** → Adresse einfügen, einschalten, speichern.
3. **GAT** (sendet über das Programm): GAT verbinden → **Gerät** → **GPS** → **Live-Standort** → Adresse einfügen, einschalten, **Speichern**. Ab Firmware 0.9.16 merkt sich das GAT die Angaben: Sie gelten dann auch am Handy bzw. PC. Das Senden bleibt auch nach einem Neustart an, bis du es ausschaltest (ab M5 0.9.15, SX 0.8.13, GAT 0.9.18).
4. Karte ansehen: im Portal anmelden. Wer die Seite sehen darf, stellst du in **KiraPortal** → **Benutzer** ein. Der Link ist geheim: Wer ihn kennt, kann Positionen senden und abrufen.

M5 und SX zeigen über WLAN auch die anderen Geräte derselben Live-Seite und deren SOS.

Nach dem Einschalten meldet sich jedes Gerät einmal, auch wenn es noch keine Position hat (ab M5 0.9.15, SX 0.8.13, GAT 0.9.18). Auf der Live-Seite steht dann „Eingeschaltet, noch keine Position“. Eine frühere Position bleibt dort stehen. M5 und SX brauchen dafür WLAN, das GAT das verbundene Programm.

Beim GAT muss das Programm offen und das Gerät verbunden bleiben. Bei einem GAT vor 0.9.16 ist das Senden nach einem Neustart des Programms aus.

## MQTT

Ab Firmware M5 0.9.14, SX 0.8.12 und GAT 0.9.16. Vorher gibt es die Seite nicht.

1. Gerät verbinden → **Gerät** → **MQTT**.
2. **Server**: Adresse (z. B. `mqtt.example.com:8883`), Benutzer und Passwort eintragen, **TLS** passend zum Port. Leere Adresse = öffentlicher Meshtastic-Server, dort können Fremde mitlesen.
3. **Senden** und **Holen**: einschalten, was du willst.
4. **Kanäle**: mindestens einen Kanal auf senden oder holen stellen.
5. **MQTT einschalten** → **Speichern**. Das Gerät startet neu.

M5 und SX brauchen WLAN. Beim GAT muss das Programm oder die App offen und das Gerät verbunden bleiben. Die Zeile **Status** zeigt, ob es klappt.

## Firmware

1. Seite **Firmware** öffnen. Alle Geräte stehen untereinander, mit installierter und neuer Version. Neue Versionen erscheinen von selbst, solange die Seite offen ist (Suche alle 2 Minuten).
2. Beim Gerät **Aktualisieren** antippen, oder oben **Alle aktualisieren**. Mehrere Geräte laufen gleichzeitig.
3. Warten, bis **Fertig** dasteht. Du kannst dabei die Seite wechseln und an den anderen Geräten weiterarbeiten. Programm nicht schließen, Kabel nicht abziehen.

Beim Gerät steht der laufende Schritt (z. B. **Schritt 3 von 4: Schreiben**), Prozent und wie lange es noch dauert.

- **M5 / SX per WLAN oder Bluetooth:** Das Gerät lädt die Firmware selbst und startet neu. Es muss in einem WLAN mit Internet sein.
- **Am USB-Kabel (PC):** Das Programm spielt auf (M5 und SX meist 1 bis 2 Minuten). Klappt es nicht, startet es das Gerät neu und macht von selbst einen zweiten, langsameren Versuch (ca. 5 Minuten). Einstellungen, Bluetooth-Kopplung und Design bleiben erhalten.
- **GAT:** am PC mit Kabel, in der Android-App per Bluetooth (beim ersten Mal PIN eingeben, steht am Gerät), an der Pi-Brücke von PC und Handy aus.
- **Mehr → Ohne Internet (M5/SX):** Das Programm lädt die Firmware und gibt sie dem Gerät im selben WLAN. Programm offen lassen. Am PC beim ersten Mal die Windows-Firewall-Frage mit „Zulassen“ beantworten.
- **Mehr → Mit Kabel (PC):** Neu aufspielen, Ältere Version, Sicherung (Backup erstellen und zurückspielen).
- **Neues Gerät mit Kabel aufspielen (PC):** für ein Gerät, auf dem noch kein ThinkKira ist.
- **wartet:** Mehrere GAT oder mehrere SX am Kabel, GAT per Bluetooth und „Ohne Internet“ gehen nur nacheinander. Das Programm macht von selbst weiter.

## Programm aktuell halten

Gibt es eine neue Version, erscheint oben **Update verfügbar**. **Jetzt installieren** tippen. Android fragt beim ersten Mal, ob ThinkKira Apps installieren darf: erlauben. Am PC lädt das Programm das Update (Fortschritt oben), installiert still und startet neu, auch die Portable-Version. Den Installer musst du nicht mehr selbst laden. Von Hand prüfen: **Start → Status → Programm aktualisieren**.

Sprache: oben rechts **DE / EN**.

## Was wo geht

| Funktion | PC | Android |
|---|---|---|
| Firmware aktualisieren | ja (Kabel, WLAN, Bluetooth, Home Assistant) | ja (WLAN, Bluetooth, Home Assistant) |
| Von unterwegs (Home Assistant) | ja | ja |
| Neu aufspielen, Sicherung | ja (Kabel) | nein |
| Konfigurator, Designer | ja | ja |
| Alle Geräte zusammen einstellen | ja | ja |
| Karten, Wegpunkte, Routen | ja | ja |

## Updates

- **Firmware:** kommt immer aus dem neuesten Release des Firmware-Repos (ThinkKiraM5, ThinkKiraSX, ThinkKiraGAT).
- **Programm und App:** neue Version über dieselben Download-Links. Einstellungen bleiben erhalten.

## Im Hintergrund

- Verbindungen bleiben bestehen, wenn du die Seite wechselst, das Fenster minimierst oder am Handy in eine andere App gehst.
- Android zeigt dafür eine Benachrichtigung „ThinkKira: … ist verbunden“. Antippen öffnet die App. Beim ersten Mal fragt Android nach „Geräte in der Nähe“ (gilt für WLAN und Bluetooth).
- Läuft unter Firmware gerade etwas (Aktualisieren, Auslesen, Backup), läuft es auch beim Seitenwechsel weiter. Danach verbindet sich das Gerät von selbst wieder mit dem Programm.

## Fehlersuche

- **Firmware zeigt „Version wird gelesen …“:** Das Gerät hat noch nicht geantwortet, das Programm fragt von selbst weiter. **Aktualisieren** geht trotzdem.
- **Firmware per USB bricht ab:**
  1. Kabel abziehen.
  2. Reset-Taste am Gerät einmal kurz drücken, 20 Sekunden warten.
  3. Kabel direkt am PC anstecken, nicht am Hub.
  4. **Nochmal** antippen.
  5. Geht es wieder nicht: Datei `%APPDATA%\ThinkKira\firmware.log` schicken, darin steht der genaue Ablauf.
- **Kein Anschluss in der Liste:** anderes USB-Kabel (Datenkabel) probieren, Treiber für CP210x/CH340 installieren.
- **App lässt sich nicht über die alte installieren:** alte App deinstallieren (passiert nur, solange es noch keinen festen Signatur-Schlüssel gibt).

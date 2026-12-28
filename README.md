<p align="center"><img src="docs/bilder/banner.png" alt="ThinkKira" width="100%"></p>

# ThinkKira

**Ein Programm für alle ThinkKira-Geräte (M5, SX, GAT), am PC und am Handy.**

<p align="center">
  <a href="https://github.com/Kirakodo/ThinkKira/releases/download/pc-programm/thinkkira-setup.exe"><img src="https://img.shields.io/badge/Windows-herunterladen-3B82F6?style=for-the-badge&logo=windows&logoColor=white" alt="Für Windows herunterladen"></a>
  <a href="https://github.com/Kirakodo/ThinkKira/releases/download/android-app/thinkkira.apk"><img src="https://img.shields.io/badge/Android-APK%20laden-2DD4BF?style=for-the-badge&logo=android&logoColor=white" alt="Android-App herunterladen"></a>
  <a href="#-testversion-holen-google-play"><img src="https://img.shields.io/badge/Google%20Play-Testversion%20(bald)-6B7280?style=for-the-badge&logo=googleplay&logoColor=white" alt="Testversion über Google Play, in Vorbereitung"></a>
  <a href="https://devsven.de/Key/ThinkKira"><img src="https://img.shields.io/badge/devsven.de-KeyLink-0E1116?style=for-the-badge&logo=googlechrome&logoColor=white" alt="KeyLink auf devsven.de"></a>
</p>

> **Stand: 0.1.x (23.12.2026).** Alle 8 Phasen sind fertig: einmal verbinden mit gemerkten Geräten (WLAN, Bluetooth, USB), mehrere Geräte gleichzeitig, Ortung, Einstellungen als Liste mit Suche und Update ohne Kabel (auch ohne Internet am Gerät). Deine genaue Version steht im Programm oben neben dem Namen. Plan: [docs/PHASENPLAN.md](docs/PHASENPLAN.md).

## 📲 Testversion holen (Google Play)

> [!IMPORTANT]
> **ThinkKira ist noch nicht bei Google Play. Die Testversion ist in Vorbereitung.**
> Schritt 1 geht schon jetzt, Schritt 2 und 3 schalten wir frei, sobald der Test startet.
> Du brauchst ein **Android-Handy** und ein **Google-Konto (Gmail)**.
> Nutze bei allen 3 Schritten **dasselbe Google-Konto**, mit dem du auch im Play Store angemeldet bist.
>
> **Nicht warten?** Die App gibt es schon als [APK](#download), für Windows das [PC-Programm](#download).

### Schritt 1 von 3: Google-Gruppe beitreten

<a href="https://groups.google.com/g/devsven"><img src="https://img.shields.io/badge/Schritt%201-Gruppe%20beitreten-3B82F6?style=for-the-badge&logo=google&logoColor=white" alt="Schritt 1: Google-Gruppe beitreten"></a>

Knopf antippen → mit deinem Google-Konto anmelden → **„Gruppe beitreten“** antippen → bestätigen.
Damit bist du für den Test vorgemerkt. Du bekommst keine Werbung und keine Rundmails.

### Schritt 2 von 3: Tester werden (noch nicht verfügbar)

<p><img src="https://img.shields.io/badge/Schritt%202-Tester%20werden%20(bald)-6B7280?style=for-the-badge&logo=googleplay&logoColor=white" alt="Schritt 2: Tester werden, noch nicht verfügbar"></p>

Sobald der Test startet, steht hier der Link: Knopf antippen → **„Tester werden“** antippen.

### Schritt 3 von 3: App installieren (noch nicht verfügbar)

<p><img src="https://img.shields.io/badge/Schritt%203-Im%20Play%20Store%20installieren%20(bald)-6B7280?style=for-the-badge&logo=googleplay&logoColor=white" alt="Schritt 3: Im Play Store installieren, noch nicht verfügbar"></p>

Sobald der Test startet: Knopf **auf dem Android-Handy** antippen → im Play Store **„Installieren“**.
Das geht erst nach Schritt 1 und 2.

> [!NOTE]
> Für den Test gilt dann: die App bitte **mindestens 14 Tage installiert lassen**, das verlangt Google für die Freigabe.
> **Klappt etwas nicht?** Meist war ein anderes Google-Konto aktiv. Schreib ein [Issue](https://github.com/Kirakodo/ThinkKira/issues).

## Inhalt

- [Testversion (Google Play)](#-testversion-holen-google-play)
- [Funktionen](#funktionen)
- [Download](#download)
- [Installation](#installation)
- [Bedienung](#bedienung)
- [Geräte](#geräte)
- [Changelog](#changelog)
- [Für Entwickler](#für-entwickler)

## Funktionen

<p align="center"><img src="docs/bilder/pc-start.png" alt="ThinkKira am PC: Gerät wählen" width="80%"></p>

- **Mehrere Geräte gleichzeitig:** Alle gemerkten Geräte bleiben verbunden. Oben in den Werkzeugen schaltest du mit einem Tipp zwischen ihnen um, jedes behält seine offene Seite. Während eines Firmware bekommt, arbeitest du an den anderen weiter. **Für alle übernehmen** schickt Einstellungen, Kanäle oder ein Design an mehrere Geräte.
- **Alle Geräte zusammen einstellen:** Der Knopf **Alle Geräte** ganz vorne im Umschalter zeigt jede Einstellung, die es auf mehreren Geräten gibt: Live-Standort, Funk, Kanäle, SOS, MQTT, WLAN, LEDs, Wecker und mehr. Einmal eintragen, an alle senden ([so geht es](#alle-geraete)).
- **Ortung:** Wo sind meine Geräte? Karte mit allen Geräten und eigenem Standort, Entfernung und Richtung, **Piepen** (Gerät piept und blinkt, das SX hat keinen Ton und blinkt nur), **Hinführen** (Karten-App) und **Teilen**. Ohne GPS-Fix: letzte bekannte Position.
- **Konsole:** Unter **Gerät** → **Konsole** Befehle ans Gerät schicken, am PC, am Handy und in Jarvis. `help` zeigt alle Befehle des Geräts, `info`, `status`, `version`, `update`, `neustart`, `nodes`, `funk`, `suchen` und mehr gibt es bei M5, SX und GAT (ab Firmware M5 0.9.16, SX 0.8.15, GAT 0.9.19).
- **Live-Standort für das GAT:** Es hat kein WLAN. Solange es per Bluetooth oder USB (PC) verbunden ist, schickt das Programm seine Position an deine Webhook-Adresse (**Gerät** → **GPS** → **Live-Standort**). Ab GAT 0.9.16 stehen die Angaben im GAT und gelten für PC und Handy; sind beide verbunden, wird nicht doppelt gesendet. M5 und SX senden selbst per WLAN. SOS meldet das GAT nicht an die Live-Seite. Beim Verbinden bekommt das GAT auch die Uhrzeit vom PC oder Handy.
- **MQTT für das GAT:** Es hat kein WLAN. Solange es per Bluetooth oder USB (PC) verbunden ist, reicht das Programm seine MQTT-Meldungen an den Server weiter und holt von dort. Server, Inhalte und Kanäle stehen unter Gerät → **MQTT** (ab Firmware M5 0.9.14, SX 0.8.12, GAT 0.9.16). M5 und SX verbinden sich selbst per WLAN.
- **Firmware:** alle Geräte untereinander, jedes mit eigenem Knopf und Fortschritt, dazu **Alle aktualisieren**. Mehrere Geräte gleichzeitig, die Firmware kommt aus dem GitHub-Release des Geräts. „Gerät komplett löschen“ nur auf Wunsch.
- **GAT an der Pi-Brücke von Jarvis:** Steckt das GAT per USB am Raspberry Pi (Home Assistant mit der Jarvis-Integration oder Jarvis-Knoten), erscheint es im Programm und in der App im selben WLAN wie jedes andere Gerät, mit Einstellungen, Designer, Karte und Firmware-Update. Einmal mit einem Code koppeln ([so geht es](#pi-brücke)).
- **Auch direkt in Jarvis:** Dieselbe Oberfläche läuft im Fenster Geräte von Jarvis, auch von unterwegs, mit allen ThinkKira-Geräten, die Jarvis erreicht ([so geht es](#in-jarvis)).
- **Auch in Home Assistant:** Mit der Integration [ThinkKira für Home Assistant](https://github.com/Kirakodo/ThinkKiraHA) steht dieselbe Oberfläche dort im Menü, dazu Werte, Schalter und Updates für jedes Gerät ([so geht es](#in-home-assistant)).
- **Von unterwegs auf deine Geräte:** Einmal bei deinem Home Assistant anmelden. Unterwegs gehen PC-Programm und App dann von selbst über Home Assistant, zu Hause wieder direkt, mit Einstellungen, Karte, Designer, Ortung, Konsole und Firmware-Update ([so geht es](#unterwegs)).
- **Update ohne Kabel:** M5 und SX per WLAN, Bluetooth oder USB anstoßen (Gerät lädt selbst), GAT per Bluetooth in der Android-App.
- **Einstellungen (Konfigurator):** Funk, Kanäle, WLAN, Energie, SOS und alles andere als Liste mit Suche. Unter jedem Namen steht der aktuelle Wert, Töne und LED schaltest du direkt in der Liste.
- **Ohne GPS:** Unter GPS (M5, GAT) oder Standort (SX) trägst du einen festen Standort ein. Das GAT bekommt sein Wetter auch für einen eingetragenen Ort.
- **Designer:** Bildschirm-Seiten, Startseite und Menüs gestalten.
- **Karte:** Wegpunkte, Routen und Tracks (M5 und GAT), eigene Offline-Karten (nur M5, das GAT hat keinen Kartenspeicher).
- **Einmal verbinden:** Gerät unter Start verbinden, das Programm merkt es sich, bis du es mit dem Papierkorb löschst, und verbindet im Hintergrund neu. Alle Werkzeuge nutzen diese eine Verbindung. WLAN ist Standard (Geräte im Netz werden gefunden), dazu Bluetooth (PC und Android) und USB (PC).
- **Selbst-Update:** Das Programm meldet neue Versionen oben mit „Jetzt installieren“ (Android-App, installierte und portable PC-Version).
- **Animationen:** HUD-Ring beim Start, Radar bei der Suche, Licht um das Gerät beim Verbinden, Sonar-Wellen beim Piepen, Datenfluss beim Update. Stufen **Voll**, **Dezent** und **Aus** unter Gerät → App.
- **Deutsch und Englisch** (oben rechts umschalten).

Die Werkzeuge kommen unverändert aus den Firmware-Repos, genau wie auf devsven.de. Neues Firmware-Release = Programm automatisch aktuell.

| | PC (Windows) | Android |
|---|---|---|
| Firmware aufspielen (USB) | ja | nein |
| Update ohne Kabel | M5/SX (WLAN, Bluetooth, Home Assistant), GAT (Pi-Brücke, Home Assistant) | M5/SX (WLAN, Bluetooth, Home Assistant), GAT (Bluetooth, Pi-Brücke, Home Assistant) |
| Einstellungen, Designer, Karte | ja | ja |
| Ortung | ja (eigener Standort je nach PC) | ja (mit Handy-GPS) |
| Live-Standort des GAT weitersenden | ja (USB, Bluetooth) | ja (Bluetooth) |
| MQTT des GAT weiterreichen | ja (USB, Bluetooth) | ja (Bluetooth) |
| Verbindung | WLAN, Bluetooth, USB, Pi-Brücke, Home Assistant | WLAN, Bluetooth, Pi-Brücke, Home Assistant |
| Von unterwegs (über Home Assistant) | ja | ja |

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
3. **Updates:** Das Programm meldet neue Versionen oben mit **Jetzt installieren**. Von Hand prüfen: Start → Status → **Programm aktualisieren**. Einstellungen bleiben erhalten.

## Bedienung

<p align="center"><img src="docs/bilder/pc-designer.png" alt="Designer am PC" width="48%"> <img src="docs/bilder/pc-ortung-alle.png" alt="Karte am PC: Orten mit allen Geräten" width="48%"></p>

<p align="center"><img src="docs/bilder/handy-start.png" alt="Start am Handy: Verbinden und Status" width="30%"> <img src="docs/bilder/handy-konfigurator.png" alt="Einstellungen am Handy: Funk" width="30%"></p>

<p align="center"><img src="docs/bilder/pc-verbinden.png" alt="Verbinden unter Start: verbundene Geräte, Umschalter, Geräteliste" width="62%"> <img src="docs/bilder/handy-verbinden.png" alt="Verbinden am Handy" width="26%"></p>

1. **Start** öffnen. Oben steht, was verbunden ist, darunter sucht das Programm von selbst über WLAN und Bluetooth.
2. In der Liste **Geräte** das Gerät antippen: Der Kreis dreht sich, wird er teal, ist das Gerät verbunden. Der Umschalter **Alle · WLAN · Bluetooth · USB** filtert die Liste.
3. Per Kabel (PC): Ein neu angestecktes Gerät steht nach etwa 2 Sekunden in der Liste, einfach antippen. Umschalter **USB** → **USB-Geräte suchen** verbindet alle angesteckten ThinkKira-Geräte, egal an welchem Anschluss.
4. Nicht in der Liste? **Gerät manuell hinzufügen …**: WLAN-Adresse eintippen oder per Bluetooth bzw. USB auswählen.
5. Bluetooth fragt beim ersten Mal nach einer PIN: die 6 Ziffern eintippen, die dann auf dem Bildschirm des Geräts stehen. 123456 gilt nur im Modus **Fester PIN** (**Gerät** → **Bluetooth**). M5 und SX haben Bluetooth nur, solange ihr WLAN aus ist.
6. Unten im Menü wählen: **Karte** (Orten und Karten & Routen), **Gerät** (Einstellungen), **Designer** oder **Firmware**. Alles ist sofort verbunden. Ohne Gerät zeigt die Seite **Kein Gerät verbunden** mit dem Knopf **Verbindung einrichten**, der direkt hierher springt.

<p align="center"><img src="docs/bilder/handy-kein-geraet.png" alt="Unterseite ohne Gerät mit Knopf Verbindung einrichten" width="26%"> <img src="docs/bilder/handy-firmware-kein-geraet.png" alt="Firmware ohne Gerät" width="26%"></p>

<a id="pi-brücke"></a>**GAT an der Pi-Brücke (Home Assistant oder Jarvis-Knoten):** GAT per USB an den Raspberry Pi stecken. PC oder Handy müssen im selben WLAN sein.

1. Unter **Start** steht in der Liste **Geräte** der Pi mit „Pi-Brücke, antippen zum Koppeln“. Antippen.
2. Code holen:
   - **Pi mit Home Assistant:** Einstellungen → Geräte & Dienste → **ThinkKira** (Integration ab 0.3.0, sonst **Jarvis** ab 1.5.0) → Zahnrad → **ThinkKira-Programm oder App koppeln**.
   - **Jarvis-Knoten:** in Jarvis **Funktionen** → **Werkzeuge** → **Knoten** → Reiter **ThinkKira** → **Code zeigen**.
3. Code eintippen → **Koppeln**. Das GAT verbindet sich, ab jetzt immer von selbst.

Der Code ist je Programm nur einmal nötig (PC und Handy jeweils einmal). M5 und SX laufen weiter über ihr WLAN. Von unterwegs geht der Weg über [Home Assistant](#unterwegs) oder Jarvis.

<p align="center"><img src="docs/bilder/handy-bruecke-koppeln.png" alt="Pi-Brücke mit Code koppeln" width="26%"> <img src="docs/bilder/handy-bruecke-start.png" alt="GAT über die Pi-Brücke verbunden" width="26%"></p>

<a id="in-jarvis"></a>**In Jarvis:** Jarvis → **Funktionen** → **Werkzeuge** → **Geräte (ESP)** → **ThinkKira-Programm**, oder sagen: „Öffne ThinkKira“. Kein Koppeln nötig. Ein GAT am Jarvis-Knoten erscheint von selbst, M5 und SX aus der Geräteliste von Jarvis auch. **Nochmal suchen** durchsucht das Heimnetz. Nur dort nicht dabei: MQTT für das GAT, „Ohne Internet“ und neue Geräte ohne ThinkKira aufspielen.

<p align="center"><img src="docs/bilder/jarvis-start.png" alt="ThinkKira-Programm in Jarvis, GAT am Pi und SX verbunden" width="26%"></p>

<a id="in-home-assistant"></a>**In Home Assistant:** Die Integration [ThinkKira für Home Assistant](https://github.com/Kirakodo/ThinkKiraHA#installation) installieren (ab Version 0.2.0) und die Geräte dort hinzufügen. Danach steht **ThinkKira** links im Menü, für Administratoren. Kein Koppeln nötig. Nicht dabei sind MQTT für das GAT, „Ohne Internet“ und neue Geräte ohne ThinkKira aufspielen.

<p align="center"><img src="docs/bilder/home-assistant.png" alt="ThinkKira-Oberfläche im Menü von Home Assistant" width="70%"></p>

<a id="unterwegs"></a>**Unterwegs über Home Assistant:** PC-Programm und App erreichen deine Geräte auch, wenn du nicht zu Hause bist.

Das brauchst du: Home Assistant mit der Integration [ThinkKira](https://github.com/Kirakodo/ThinkKiraHA#installation) ab Version 0.2.0, deine Geräte dort hinzugefügt, und eine Internet-Adresse mit `https://` (Home Assistant Cloud oder eine eigene).

1. **Adresse nachsehen:** in Home Assistant **Einstellungen** → **Home Assistant Cloud** → **Fernzugriff**. Sie endet auf `.ui.nabu.casa`. Eine eigene https-Adresse geht auch.
2. Im Programm oder in der App: **Start** → unter der Geräteliste **Unterwegs einrichten**.
3. Adresse einfügen → **Bei Home Assistant anmelden**.
4. Auf der Seite von Home Assistant mit einem Konto mit Administrator-Rechten anmelden. Fertig.

Ab jetzt schaltet es von selbst um: zu Hause direkt, unterwegs über Home Assistant. Oben steht dann „Du bist unterwegs“. Ein GAT am USB von Home Assistant erscheint so auch zu Hause, ohne Code. Die Pi-Brücke von Jarvis geht weiter wie bisher, jedes Gerät steht nur einmal in der Liste. PC und Handy brauchen die Anmeldung jeweils einmal. **Abmelden** steht an derselben Stelle.

ThinkKira speichert dein Passwort nicht, nur einen Schlüssel, verschlüsselt auf dem Gerät. Am Router ist nichts zu ändern. Port 8287 der Pi-Brücke bitte nie ins Internet öffnen. Nur direkt am Gerät gehen: neue Geräte zum ersten Mal einrichten, Bluetooth, USB-Kabel und „Ohne Internet“.

<p align="center"><img src="docs/bilder/handy-unterwegs-anmelden.png" alt="Unterwegs einrichten: Adresse von Home Assistant eingeben" width="26%"> <img src="docs/bilder/handy-unterwegs-angemeldet.png" alt="Bei Home Assistant angemeldet, drei Geräte erreichbar" width="26%"> <img src="docs/bilder/handy-unterwegs.png" alt="Unterwegs: alle Geräte über Home Assistant verbunden" width="26%"></p>

<p align="center"><img src="docs/bilder/pc-unterwegs.png" alt="PC-Programm unterwegs über Home Assistant verbunden" width="62%"></p>

**Mehrere Geräte:** Weitere Geräte einfach dazu verbinden, alle bleiben verbunden (oben rechts steht die Anzahl). Unter Start → **Bearbeiten** oder oben im Werkzeug über die Geräte-Chips wählst du, welches Gerät du bearbeitest. Neben **Speichern** steht **Für alle übernehmen**: Geräte ankreuzen → **An N Geräte senden**. WLAN und Sicherheit bleiben je Gerät, ein Design geht nur an Geräte desselben Typs.

<p align="center"><img src="docs/bilder/pc-mehrere-geraete.png" alt="Mehrere Geräte gleichzeitig verbunden" width="62%"> <img src="docs/bilder/handy-umschalter.png" alt="Umschalter oben im Werkzeug, ein Gerät bekommt gerade Firmware" width="26%"></p>

<p align="center"><img src="docs/bilder/handy-fuer-alle.png" alt="Für alle übernehmen" width="30%"> <img src="docs/bilder/handy-ortung-alle.png" alt="Ortung mit allen Geräten" width="30%"></p>

<p align="center"><img src="docs/bilder/handy-karte-orten.png" alt="Karte: Orten" width="26%"> <img src="docs/bilder/handy-karte-routen.png" alt="Karte: Karten und Routen" width="26%"></p>

<a id="alle-geraete"></a>
**Alle Geräte zusammen einstellen** (zum Beispiel eine neue Live-Adresse): Menü → **Gerät** → oben **Alle Geräte**.

1. Bereich antippen, zum Beispiel **Live-Standort**. Steht dort **Unterschiedlich**, siehst du darunter, welches Gerät was eingestellt hat.
2. Neuen Wert eintragen. Du kannst auch in mehreren Bereichen etwas ändern.
3. Unten **An N Geräte senden**. Geräte ohne Haken bekommen nichts.

Gesendet wird nur, was du geändert hast, und nur an Geräte, die diese Einstellung haben. Ein Gerät, das gerade nicht da ist, bekommt die Änderung beim nächsten Verbinden (Passwörter und Schlüssel nur, solange das Programm offen bleibt). Name, eigene Schlüssel und fester Standort bleiben je Gerät. Das GAT hat kein WLAN, das SX kein GPS, keinen Ton und keine Karte; diese Einstellungen gehen nur an die anderen. Manches braucht neuere Firmware: „Licht aus nach“ am M5 ab 0.9.19, SOS-Countdown, Wiederholen, Kanal und LED-Auswahl am GAT ab 0.9.22.

<p align="center"><img src="docs/bilder/pc-alle-geraete.png" alt="Alle Geräte am PC: Live-Adresse einmal eintragen" width="62%"> <img src="docs/bilder/handy-alle-geraete.png" alt="Alle Geräte am Handy" width="26%"></p>

**Ortung:** Menü → **Karte** → oben **Orten** (der Umschalter merkt sich, was zuletzt offen war; **Karten & Routen** ist das Karten-Werkzeug fürs Gerät). Oben die Karte mit allen Geräten, unten Entfernung und Richtung zum gewählten Gerät und die Liste aller Geräte (antippen = wählen, Lautsprecher = Piepen). **Piepen** lässt das Gerät 30 Sekunden piepen und blinken (Taste am Gerät = aus). Beim SX heißt der Knopf **Blinken**, es hat keinen Ton. **Hinführen** öffnet die Karten-App, **Teilen** schickt die Position. **Neu holen** fragt die Position sofort neu ab.

**Firmware:** Menü → **Firmware** → beim Gerät **Aktualisieren**, oder oben **Alle aktualisieren**. Per WLAN oder Bluetooth lädt das Gerät (M5, SX) die Firmware selbst, am USB-Kabel spielt das PC-Programm sie auf. Jedes Gerät zeigt den laufenden Schritt, Prozent und wie lange es noch dauert. GAT: am PC mit Kabel, in der Android-App per Bluetooth, an der Pi-Brücke von beiden aus. Unterwegs läuft das Update über [Home Assistant](#unterwegs). Solange ein Gerät Firmware bekommt, sind nur seine eigenen Seiten gesperrt.

Unter **Mehr**: **Ohne Internet** (M5, SX: das Programm gibt die Firmware im WLAN weiter) und am PC **Neu aufspielen**, **Ältere Version**, **Sicherung**. Einige Schritte gehen nur nacheinander, dann steht dort **wartet**: mehrere GAT oder mehrere SX am Kabel, GAT per Bluetooth, Ohne Internet.

<p align="center"><img src="docs/bilder/pc-firmware.png" alt="Firmware: zwei Geräte bekommen gleichzeitig ein Update" width="80%"></p>

**Einstellungen:** Menü → **Gerät**. Oben suchen (auch nach einzelnen Feldern, z. B. „Hops“), darunter Karten mit Gruppen: Einstellungen, Mesh und Alltag, Direkt schalten, Sichern und Wiederherstellen, Fortgeschritten, App. Antippen öffnet den Bereich, der Pfeil oben links führt zurück. Am PC steht die Liste links und der Bereich rechts. Ohne Gerät ist die Liste grau, nur die Gruppe **App** (Sprache, Programm-Update) geht. Neuer Aufbau ab Firmware M5 0.9.8, SX 0.8.6, GAT 0.9.10; ältere Firmware zeigt noch die Kacheln.

<p align="center"><img src="docs/bilder/handy-einstellungen.png" alt="Einstellungen am Handy: Suche und Karten mit aktuellem Wert" width="26%"> <img src="docs/bilder/pc-einstellungen.png" alt="Einstellungen am PC: Liste links, Bereich rechts" width="62%"></p>

**Konsole:** Menü → **Gerät** → oben **Konsole**. `help` eintippen oder antippen: Die Liste zeigt, was dieses Gerät kann. Einen Befehl in der Liste antippen führt ihn aus, bei Befehlen mit Auswahl (z. B. `live [an|aus]`) steht er zum Ergänzen im Feld. Pfeil hoch holt frühere Befehle zurück. `update` sucht eine neue Version, `update start` installiert sie (M5, SX). Beim GAT führt der Knopf **Zur Firmware** zum Update.

<p align="center"><img src="docs/bilder/pc-konsole.png" alt="Konsole am PC: Befehl status" width="62%"> <img src="docs/bilder/handy-konsole.png" alt="Konsole am Handy" width="26%"></p>

**Animationen:** Menü → **Gerät** → Gruppe **App** → **Animationen**: **Voll** (Standard), **Dezent** (nur wenn etwas passiert, spart Strom) oder **Aus**. Ist am Gerät „Bewegung verringern“ eingestellt, startet das Programm mit **Aus**.

<p align="center"><img src="docs/bilder/handy-suche-radar.png" alt="Radar während der Gerätesuche" width="26%"></p>

**App-Stil:** Firmware als Liste aller Geräte. Designer mit fester Vorschau und Bereichen als Chips. Karte groß mit Suche darüber.

<p align="center"><img src="docs/bilder/handy-firmware-app.png" alt="Firmware im App-Stil" width="30%"> <img src="docs/bilder/handy-designer-app.png" alt="Designer mit fester Vorschau" width="30%"></p>

Mehr: [docs/ANLEITUNG.md](docs/ANLEITUNG.md).

## Geräte

| Gerät | Board | Verbindung | Firmware |
|---|---|---|---|
| ThinkKira M5 | Elecrow ThinkNode M5 (ESP32-S3) | WLAN, Bluetooth, USB | [ThinkKiraM5](https://github.com/Kirakodo/ThinkKiraM5) [![neueste Version](https://img.shields.io/github/v/release/Kirakodo/ThinkKiraM5?label=neu&color=2DD4BF)](https://github.com/Kirakodo/ThinkKiraM5/releases/latest) |
| ThinkKira SX | LoRa V4 Kit (SX1262 + ESP32-S3) | WLAN, Bluetooth, USB | [ThinkKiraSX](https://github.com/Kirakodo/ThinkKiraSX) [![neueste Version](https://img.shields.io/github/v/release/Kirakodo/ThinkKiraSX?label=neu&color=2DD4BF)](https://github.com/Kirakodo/ThinkKiraSX/releases/latest) |
| ThinkKira GAT | GAT562 30S T9 (nRF52840) | Bluetooth, USB, Pi-Brücke | [ThinkKiraGAT](https://github.com/Kirakodo/ThinkKiraGAT) [![neueste Version](https://img.shields.io/github/v/release/Kirakodo/ThinkKiraGAT?label=neu&color=2DD4BF)](https://github.com/Kirakodo/ThinkKiraGAT/releases/latest) |

## Changelog

### 0.1 (in Arbeit)
- **Akku-Hinweis:** Die Geräte melden beim Laden „bitte abstecken“, bei 80 %, 90 % oder vollem Akku. Einstellbar im Konfigurator und unter **Alle Geräte** → Energie für alle zusammen. Braucht M5 0.9.21, SX 0.8.19 oder GAT 0.9.23 (dort nach 4 Stunden am Strom). Soll das Laden von selbst enden: [Ladestation in Home Assistant](https://github.com/Kirakodo/ThinkKiraHA#ladestation).
- **Alle Geräte zusammen einstellen:** neuer Knopf **Alle Geräte** unter Gerät. Eine Einstellung einmal ändern und an alle Geräte senden, die sie haben. Nicht verbundene Geräte bekommen sie beim nächsten Verbinden. PC, Android, Jarvis und Home Assistant.
- Fix: Auf der Seite **Karte** erscheint beim SX nicht mehr „Gerät meldet: unbekannter Befehl“. Das Programm fragte im Hintergrund alle 10 Sekunden etwas ab, das nur M5 und GAT kennen. **Neu holen** liest beim SX jetzt wirklich die aktuelle Position, **Piepen**/**Blinken** steht nur da, wenn die Firmware es kann.
- **ThinkKira in Home Assistant:** dieselbe Oberfläche im Menü von Home Assistant, über die Integration ThinkKira ab Version 0.2.0.
- Fix: Oben steht „4 verbunden“ statt „Verbinde …“, wenn nur das zuletzt gewählte Gerät fehlt.
- Fix Konsole: Lange Befehle in `help` laufen nicht mehr in die Beschreibung, das Eingabefeld liegt nicht mehr hinter dem Menü, auch mit offener Tastatur und großer Schrift.
- **Konsole** unter Gerät: `help`, `info`, `status`, `update`, `neustart` und mehr auf jedem Gerät, gleich am PC, am Handy und in Jarvis (ab Firmware M5 0.9.16, SX 0.8.15, GAT 0.9.19).
- Neues Design „Platine“ (dunkel, Elektro-Blau), Logo, Menü unten wie in den anderen Apps.
- Firmware, Konfigurator, Designer und Karte aus den Firmware-Releases eingebunden (M5, SX, GAT).
- Deutsch und Englisch.
- Verbinden: WLAN als Standard mit Gerätesuche im Netz, Bluetooth auch in der Android-App, USB am PC.
- Update ohne Kabel: M5/SX per WLAN/Bluetooth/USB, GAT per Bluetooth (Android). Bluetooth-Kopplung mit PIN am PC.
- Fix: Menüleiste unten wird von der Karte nicht mehr verdeckt (Android).
- Update ohne Internet am Gerät: Programm lädt die Firmware und gibt sie im WLAN weiter (M5 ab 0.9.4, SX ab 0.8.2).
- Selbst-Update: „Update verfügbar“ oben, ein Tipp installiert (Android: Paket-Installer, PC: still, startet neu).
- Einmal verbinden: Gerät unter Start verbinden, Geräte werden gemerkt, Neu-Verbinden im Hintergrund, Anzeige oben rechts. Konfigurator, Designer, Karte und Update nutzen diese Verbindung (ab Firmware M5 0.9.5, SX 0.8.3, GAT 0.9.7).
- **Live-Standort bleibt an:** Einmal eingeschaltet, sendet er auch nach einem Neustart des Geräts weiter, bis du ihn ausschaltest (ab M5 0.9.15, SX 0.8.13, GAT 0.9.18).
- **GAT meldet sich nach jedem Verbinden** einmal bei der Live-Seite, auch ohne Position und ohne Neustart des GAT.
- **Meldung beim Einschalten:** Mit eingeschaltetem Live-Standort meldet sich jedes Gerät einmal bei der Live-Seite, auch wenn es noch keine Position hat. Die letzte Position dort bleibt stehen (ab M5 0.9.15, SX 0.8.13, GAT 0.9.18).
- **Live-Standort im GAT gespeichert** (ab GAT 0.9.16): Einmal unter **Gerät** → **GPS** eintragen, dann senden PC und Handy, je nachdem womit das GAT verbunden ist.
- **Live-Standort für das GAT:** Das Programm schickt die Position über die bestehende Verbindung (Bluetooth, USB) an deine Live-Seite. Die Einstellung steht auch unter **Gerät** → **App**, mit klarer Meldung beim Speichern.
- **MQTT für das GAT** über das Programm oder die App (Bluetooth, USB), mit Stand der Verbindung in den Einstellungen. Ab Firmware GAT 0.9.16; M5 0.9.14 und SX 0.8.12 verbinden sich selbst per WLAN.
- **Wetter für das GAT** geht jetzt auch im Programm (PC und Android), auch ohne GPS: einfach einen Ort eintragen (ab Firmware GAT 0.9.15).
- **Fester Standort** für Geräte ohne GPS oder ohne Empfang: Koordinaten unter GPS bzw. Standort eintragen (ab Firmware M5 0.9.13, SX 0.8.11, GAT 0.9.15).
- Alle Texte des Programms auf Deutsch und Englisch (auch Bluetooth-Kopplung und GAT-Update).
- Windows: Installer (Inno Setup) und Portable-Version. Android: signiert wie WeatherNow und Regalblick.
- Neue Seite **Ortung**: Gerät auf der Karte, Entfernung und Richtung vom Handy, Piepen + Blinken (Firmware-Befehl `find`, ab M5 0.9.6, SX 0.8.4, GAT 0.9.8), Hinführen, Teilen. Menü jetzt: Start, Ortung, Karte, Gerät, Designer, Firmware.
- App-Stil: Firmware-Seite mit Versions-Kacheln, ein Hauptknopf, Erklärung hinter „i“, „Mit Kabel“ als Liste (Anleitung im Werkzeug eingeklappt). Gerät als Kacheln (Handy) bzw. Liste links (PC), Designer mit fester Vorschau und Chips, Karte mit Suche über der Karte. Die Werkzeug-Teile wirken ab Firmware M5 0.9.6, SX 0.8.4, GAT 0.9.8.
- Werkzeuge ohne eigenen Geräte-Kasten: Verbinden nur noch zentral, ohne Verbindung ein schmaler Hinweis mit „Verbinden“. Fix: „nur am PC“ auf der Firmware-Seite wird nicht mehr abgeschnitten.
- Mehrere Geräte gleichzeitig verbunden: Liste unter Start (Aktiv/Bearbeiten/Trennen), Anzahl oben rechts, Umschalter oben in den Werkzeugen (wechselt auch zwischen M5, SX und GAT). Ortung zeigt alle Geräte mit Entfernung und Piepen je Gerät, gemerkte Geräte mit letzter Position. **Für alle übernehmen** in Konfigurator und Designer (ab Firmware M5 0.9.7, SX 0.8.5, GAT 0.9.9).
- Fix: Geräte bleiben verbunden, auch auf der Seite Firmware (vorher wurde ein per USB verbundenes Gerät dort getrennt und nicht wieder verbunden). USB wird nur noch kurz freigegeben, solange „Mit Kabel“ offen ist, danach verbindet es sich von selbst wieder. Umschalter jetzt auch auf der Seite Firmware.
- Firmware → „Mit Kabel“: Jede Zeile (Neu aufspielen, Ältere Version, Sicherung) klappt nur ihren eigenen Bereich direkt darunter auf, mit den passenden Aktionen und einem kurzen Schritt-Hinweis.
- Verbinden nur noch unter Start: Unterseiten haben keinen eigenen Verbinden-Knopf mehr (ohne Gerät: „Unter Start verbinden“). „Mit Kabel“ verbindet von selbst mit dem angesteckten Gerät (gemerktes USB-Gerät oder das einzige angesteckte), ohne Auswahlfenster.
- Verbindungen und Vorgänge laufen weiter: Seitenwechsel bricht Auslesen/Aufspielen/Backup nicht ab, danach übernimmt das Programm das USB-Gerät von selbst (kein „port is already open“ mehr). PC: läuft minimiert weiter. Android: Benachrichtigung „ThinkKira: … ist verbunden“, die App bleibt im Hintergrund verbunden.
- Status überall gleich: Während „Mit Kabel“ steht oben „Per Kabel verbunden“ statt „Kein Gerät verbunden“.
- Android: kein Auswahlfenster „Gerät zum Verbinden auswählen“ mehr bei der WLAN-Suche. Die App fragt einmal nach „Geräte in der Nähe“ (gilt für WLAN und Bluetooth), danach suchen beide direkt in der App und landen in derselben Liste.
- Fix Mit Kabel: Knopf **Installieren / Aktualisieren** (und Gerät auslesen) war versteckt. Beim Verlassen gibt der Loader den USB-Anschluss frei, das Gerät verbindet sich wieder. Lebenszeichen alle 60 s, damit USB-Verbindungen nicht nach 15 Minuten abbrechen.
- Firmware ohne Gerät: „Kein Gerät verbunden“ mit **Verbindung einrichten** wie auf den anderen Seiten, darunter weiter **Mit Kabel (USB)** für neue Geräte.
- Karte und Ortung sind ein Menüpunkt **Karte** mit Umschalter oben (**Orten** · **Karten & Routen**). Menü jetzt: Start, Karte, Gerät, Designer, Firmware.
- Verbinden neu (wie die Verbindungsseite der Meshtastic-App): oben die verbundenen Geräte, darunter Umschalter **Alle · WLAN · Bluetooth · USB** als Filter, Suche über WLAN und Bluetooth gleichzeitig und **eine** Liste mit gefundenen und gemerkten Geräten (Kreis antippen = verbinden). **Gerät manuell hinzufügen …** für Adresse, Bluetooth oder USB. Am Handy steht Verbinden ganz oben.
- Unterseiten ohne Gerät: „Kein Gerät verbunden“ mit Knopf **Verbindung einrichten** (springt zum Verbinden).
- Einstellungen neu, aufgebaut wie in der Meshtastic-App: Suche, Gruppen, Karten mit aktuellem Wert, Schalter direkt in der Liste, Gruppe **App** mit Sprache und Programm-Update (ab Firmware M5 0.9.8, SX 0.8.6, GAT 0.9.10).
- Fix: Meldungen wie „Gespeichert“ stehen über der Menüleiste statt dahinter.
- Programm-Update im Programm: Leiste oben „Jetzt installieren“ lädt mit Fortschritt und startet neu, jetzt auch bei der Portable-Version. Unter Start → Status: **Programm aktualisieren** prüft von Hand.
- README: Bereich **Testversion holen (Google Play)** mit 3 Schritten wie bei WeatherNow. Schritt 1 (Google-Gruppe) geht schon, Schritt 2 und 3 folgen mit dem Start bei Google Play.
- Fix Einstellungen: Ein geänderter Name (und jede andere Eingabe) wird beim Tippen nicht mehr vom alten Wert überschrieben und steht nach dem Speichern sofort überall richtig. Zu lange Texte werden schon beim Tippen begrenzt, statt dass das Gerät sie verwirft. „Gespeichert“ kommt sofort, Schalter und Schnellantworten (M5) bleiben gespeichert (ab Firmware M5 0.9.10, SX 0.8.8, GAT 0.9.12).
- Nach dem Speichern startet das Gerät neu, das Programm verbindet sich jetzt schneller wieder. Fix: Vorschau im Designer passt am Handy in die Breite (SX, GAT).
- Ortung: Beim SX heißt der Knopf „Blinken“ statt „Piepen“ (kein Tongeber).
- README: alle Bilder neu mit dem heutigen Menü (Start, Karte, Gerät, Designer, Firmware), Texte zu Offline-Karten, Updates und Ortung richtiggestellt.
- Einstellungen zeigen nur noch, was das jeweilige Gerät kann (SX ohne GPS, Töne und Sensoren, GAT ohne wirkungslose Module). Neuer Schalter **Geräte-Telemetrie ins Netz senden** (ab Firmware M5 0.9.11, SX 0.8.9, GAT 0.9.13).
- Fix Firmware → „Mit Kabel“: Am Handy überlappt der Text nicht mehr mit dem Schild „nur am PC“.
- Fix **Update ohne Kabel**: Die Anzeige bleibt nach dem Update nicht mehr bei „Update läuft“ hängen. Das Programm meldet sich nach dem Neustart selbst wieder am Gerät an (auch wenn der M5 am USB-Kabel hängt) und zeigt „Fertig. v… ist installiert.“ oder dass es nicht geklappt hat. Per WLAN verbundene Geräte lassen sich auf der Seite Firmware wieder updaten.
- Fix gemerkte Geräte: Ein neues Gerät verdrängt kein altes mehr. USB-Geräte bekommen eine eigene Kennung und verbinden sich nach dem Neustart von selbst, Bluetooth-Geräte am PC ebenfalls. PC und Android: keine Obergrenze mehr, und bekommt ein anderes Gerät dieselbe WLAN-Adresse, bleibt das alte in der Liste. Entfernt wird nur, was du mit dem Papierkorb löschst. Geräte, die schon verschwunden sind, einmal neu verbinden.
- **Animationen** auf PC und Android: Programmstart, Menü, Suche (Radar), Verbinden, „Kein Gerät verbunden“, Piepen, Entfernung und Richtung, Firmware-Update. Umschaltbar unter Gerät → App (Voll, Dezent, Aus). Im Hintergrund pausiert die Dauerbewegung.
- Suche: WLAN-Geräte erscheinen sofort in der Liste, nicht erst nach der Bluetooth-Suche. Fix: Lange Angaben in der Geräteliste laufen nicht mehr unter den Kreis, die rechte Spalte behält ihre Breite.
- Fix mehrere Geräte: Zwei gleiche Geräte (z. B. zwei M5) bleiben beide in der Liste und gleichzeitig verbunden, auch wenn sie dieselbe Mesh-Nummer haben. Das Programm erkennt jedes Gerät an seinem Chip, egal an welchem USB-Anschluss es steckt (gilt auch für WLAN und Bluetooth, PC und Android).
- USB: **USB-Geräte suchen** verbindet alle angesteckten ThinkKira-Geräte auf einmal. Wo eine Auswahl nötig ist, stehen Gerätenamen statt „USB Serial“. Stecken bei „Mit Kabel“ mehrere gleiche Geräte, fragt das Programm, welches gemeint ist.
- Automatische Prüfung nach jedem Bau: APK im Android-Emulator und Installer unter Windows werden wirklich gestartet (Workflow „Prüfen“).
- Doppelte Mesh-Nummer: Knopf „Neue Mesh-Nummer“ unter Gerät → Sicherheit, Sicherungen kopieren den Schlüssel nicht mehr auf ein anderes Gerät (Firmware ab M5 0.9.12, SX 0.8.10, GAT 0.9.14).
- Geräteliste unter Start breiter, lange Gerätenamen sind immer ganz zu lesen.
- USB: Neu angesteckte ThinkKira-Geräte (M5, SX, GAT) stehen sofort in der Geräteliste, auch unter „Alle“ und ohne Suche. Startet ein SX oder GAT beim Verbinden neu, wartet das Programm darauf und macht weiter.
- **Alle Geräte gleichzeitig:** Die Seite Firmware zeigt alle Geräte untereinander, jedes mit eigenem Knopf und Fortschritt, dazu **Alle aktualisieren**. Aufspielen läuft auf mehreren Geräten gleichzeitig, auch auf zwei gleichen. Die anderen Geräte bleiben dabei verbunden und bedienbar, oben steht, wie viele Updates laufen.
- Einstellungen, Designer und Karte bleiben je Gerät offen: Umschalten verliert keine Eingabe mehr. Am Umschalter steht, wo etwas **nicht gespeichert** ist und wie weit ein Update ist.
- Aktualisieren mit Kabel behält Bluetooth-Kopplung und Design auf dem Gerät (M5, SX). „Neu aufspielen“, „Ältere Version“ und „Sicherung“ stehen je Gerät unter **Mehr**, ein leeres Gerät unter **Neues Gerät mit Kabel aufspielen**.
- GAT: Das Programm erkennt den Gerätetyp jetzt richtig (USB und Bluetooth). Einstellungen, Designer, Karte und Firmware-Update erscheinen damit auch beim GAT.
- Einstellungen, Designer und Karte zeigen immer das verbundene Gerät, auch wenn unter Start ein anderer Typ angetippt ist.
- PC: Das Fenster „Bluetooth-Gerät wählen“ öffnet sich nur noch, wenn du unter **Gerät manuell hinzufügen** auf Bluetooth klickst, nicht mehr beim Suchen oder Neuverbinden.
- WLAN: In der Suche gefundene M5 und SX lassen sich wieder verbinden (PC und Android), auch wenn der Router ihnen eine neue Adresse gegeben hat. Vorher kam „nicht erreichbar“ mit einer Adresse, die auf `:4403` endet.
- **Fix Firmware per USB (M5, SX):** Das Update blieb bei „Lese Chip, Speicher und installierte Firmware“ stehen oder meldete „USB-Anschluss ist belegt“. Das Programm gibt den Anschluss jetzt sicher frei, spart das unnötige Auslesen und überträgt beim M5 langsamer. Klappt es nicht, startet es das Gerät neu und versucht es einmal allein und langsam.
- **Firmware zeigt je Gerät den Schritt** (Laden, Verbinden, Schreiben, Neustart), Prozent und Restzeit. Antwortet ein Gerät nicht, steht dort seit wann und wann das Programm eingreift. Nach einem Fehler steht der Schritt dabei, in dem es passiert ist.
- **Fix: Version und „Aktualisieren“ fehlten** auf der Seite Firmware, vor allem beim SX über WLAN. Das Programm fragt jetzt weiter, bis das Gerät seine Version nennt, und holt beim Verbinden die lange Knotenliste nicht mehr mit. Gilt für M5, SX und GAT, am PC und in der Android-App. Verbinden und Updates über WLAN beginnen dadurch schneller.
- **GAT an der Pi-Brücke von Jarvis:** erscheint im PC-Programm und in der Android-App, auf beiden gleichzeitig. Einmal koppeln mit dem Code aus Jarvis, Firmware-Update inklusive. Braucht Jarvis und den Jarvis-Knoten mit dem Stand vom 24.12.2026 oder neuer.
- **Pi mit Home Assistant als Pi-Brücke:** Das GAT darf auch am Rechner mit Home Assistant stecken, Firmware-Update über das Kabel inklusive. Das Programm zeigt beim Koppeln, wo der Code steht. Braucht die Jarvis-Integration 1.5.0.
- **ThinkKira-Programm in Jarvis:** gleiche Oberfläche im Fenster Geräte, mit Einstellungen, Designer, Karte und Firmware-Update für alle Geräte über Jarvis. Braucht Jarvis mit dem Stand vom 24.12.2026 oder neuer.
- **Von unterwegs auf die Geräte:** PC-Programm und App melden sich einmal bei Home Assistant an und schalten von selbst um, zu Hause direkt, unterwegs über Home Assistant. Firmware-Update inklusive. Braucht die Integration ThinkKira 0.2.0 in Home Assistant.
- Fix: **Alle aktualisieren** zählt und aktualisiert jetzt auch Geräte, deren Version noch gelesen wird. Vorher stand dort eins zu wenig.
- **Firmware sucht von selbst nach neuen Versionen:** alle 2 Minuten, solange die Seite offen ist, sonst alle 15 Minuten und immer, wenn das Programm oder die App wieder nach vorne kommt. Trennen und neu verbinden ist nicht mehr nötig. Oben steht, wann zuletzt gesucht wurde.
- PC: Ablauf jedes USB-Updates steht zur Fehlersuche in `%APPDATA%\ThinkKira\firmware.log`.
- Bluetooth: „Abbrechen“ bei der PIN gilt jetzt, die Abfrage kommt erst wieder, wenn du das Gerät selbst antippst (App und PC). Die App lässt genug Zeit zum Eintippen (vorher brach sie nach 5 Sekunden ab) und erklärt vorher, wo die PIN steht. Nicht gekoppelte Geräte landen nicht mehr in der Liste.
- Geräteliste: Das Schild (M5, SX, GAT) kommt nur noch vom Gerät selbst, nie geraten. Ein verbundenes Gerät steht unter **Alle** nur einmal da, mit dem Hinweis „auch per Bluetooth da“; der Filter **Bluetooth** zeigt den Eintrag weiter. Bei verbundenen Geräten steht immer die Version.

## Für Entwickler

| Ordner | Inhalt |
|---|---|
| `app/` | gemeinsame Oberfläche (Vite, JavaScript). Geräte und Werkzeuge: `app/src/geraete.js` |
| `app/src/quelle.js` | lädt Firmware und Werkzeuge aus den GitHub-Releases (ersetzt `firmware.php`) |
| `app/src/firmware.js` | Seite Firmware: ein Vorgang je Gerät (Kabel, ohne Kabel, Bluetooth) |
| `app/src/bruecke.js` | Geräte an der Pi-Brücke von Jarvis: koppeln, Verbindung, Update. In Jarvis selbst: alle Geräte über `/j/tk/app/api/`, in Home Assistant über `/api/thinkkira/app/` (Repo ThinkKiraHA) |
| `app/src/unterwegs.js`, `unterwegsdialog.js` | Anmeldung und Verbindung über Home Assistant. Den Schlüssel hält nur `desktop/haus.cjs` (PC) bzw. `HausPlugin.java` (Android) |
| `app/src/schritte.js` | Schritte und Restzeit der Firmware-Updates |
| `app/src/geraet/anschluss.js` | USB-Anschluss sicher öffnen, schließen, Gerät neu starten |
| `app/src/werkzeuge.js` | baut die Werkzeuge ein, eine Ausgabe je Gerät |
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

**Geprüft nach jedem Bau** (Workflow `pruefen.yml`): die veröffentlichte APK läuft im Android-Emulator (Pixel 6, Android 14), der Installer installiert still unter Windows und das Programm startet. Die Bilder landen im Vorab-Release `pruefung`.

<p align="center"><img src="docs/bilder/pc-windows.png" alt="Automatische Prüfung: ThinkKira unter Windows nach der Installation" width="62%"> <img src="docs/bilder/handy-android.png" alt="Automatische Prüfung: ThinkKira im Android-Emulator" width="22%"></p>

Regeln für KI-Agenten: [CLAUDE.md](CLAUDE.md). Lizenz: GPL-3.0-only.

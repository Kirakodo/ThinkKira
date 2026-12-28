# ThinkKira – Phasenplan

Stand: 20.12.2026. Status: **Alle 8 Phasen fertig.** Offen bleibt nur der Test am echten Gerät (Bluetooth, GAT-Update, USB-Flashen).

| Phase | Titel | Inhalt | Status |
|---|---|---|---|
| 1 | Bauwege wie die Vorlagen | Android-Signatur wie WeatherNow/Regalblick (4 Secrets), Windows-Installer mit Inno Setup wie Jarvis + Portable, Logo/Symbole | fertig |
| 2 | Werkzeuge einbinden | Loader, Konfigurator, Designer, Karte aus den Releases von M5/SX/GAT; firmware.php im Programm nachgebaut | fertig |
| 3 | Verbinden | WLAN (Standard, Suche per mDNS), Bluetooth (PC + Android), USB (PC) zentral im Programm | fertig (Test am echten Gerät offen) |
| 4 | Update ohne Kabel | M5/SX per Befehl `upd|go` über WLAN/Bluetooth, GAT per Bluetooth-DFU | fertig (Test am echten Gerät offen) |
| 5 | Firmware anpassen | Update über WLAN ohne Internet am Gerät (`upd|lan|…`) | fertig (M5 0.9.4, SX 0.8.2) |
| 6 | Verbinden zentral + Sprache | Einmal verbinden, Geräte merken, Neu-Verbinden im Hintergrund, Werkzeuge nutzen die Verbindung; alle Texte DE/EN | fertig (M5 0.9.5, SX 0.8.3, GAT 0.9.7) |
| 7 | Prüfen | Workflow „Prüfen“: APK im Android-Emulator starten, Installer unter Windows still installieren und starten, Bilder ins Vorab-Release `pruefung` | fertig |
| 8 | README | Logo, echte Bilder PC + Handy (auch aus Emulator/Windows-Prüfung), Sprunglinks, Changelog | fertig |

## Notizen

### Phase 1
- `android/app/build.gradle`: Signatur aus `THINKKIRA_KEYSTORE`, `THINKKIRA_KEYSTORE_PASSWORD`, `THINKKIRA_KEY_ALIAS`, `THINKKIRA_KEY_PASSWORD`; versionCode = Commits + 1000 (wie Regalblick).
- `android-app.yml`: ohne Secrets nur Test-APK, kein Release.
- `pc-programm.yml`: electron-builder (Ordner + Portable) → Inno Setup (`desktop/installer/thinkkira-setup.iss`) → Installieren/Starten/Entfernen im Lauf → Release `pc-programm`.
- Logo „HUD-Ring“ in `assets/`, Android-Symbole und Startbild neu.

### Phase 2
- `app/src/quelle.js` beantwortet die Abrufe der Werkzeuge an `https://tkfw.invalid/<gerät>/firmware.php` selbst (wie `web/flash/firmware.php`), lädt direkt von GitHub (PC: Hauptprogramm, Android: CapacitorHttp) und speichert Werkzeuge für offline.
- Getestet: Browser (Desktop + Handy-Größe, DE/EN) und PC-Programm (Electron unter Linux): alle Werkzeuge von M5, SX, GAT laden.
- Noch offen: SX hat keine Karte im Firmware-Repo. GAT-Werkzeuge sind nur Deutsch. Android-Bau erst in Actions prüfbar.
- Offen für Sven: 4 Secrets anlegen, Push freigeben. → Secrets angelegt, Signatur geprüft.

### Phase 3
- Startseite „Verbindung“: WLAN ist Standard. Adresse eintragen oder **Im Netz suchen** (mDNS `_meshtastic._tcp`, die Firmware meldet `tk_model` + Version). Auswahl setzt `tk-wlan-host` (lesen die Werkzeuge) und wählt das Gerät passend.
- PC: Anfragen an Geräte im Heimnetz laufen über das Hauptprogramm (`tk-lan`, nur private Adressen und `.local`), Suche mit `multicast-dns` (`tk-suche`).
- Android: Plugin `TkNetz` (NsdManager) für die Suche, Klartext-HTTP im Heimnetz erlaubt. Bluetooth über `app/src/ble-bruecke.js` (baut `navigator.bluetooth` mit `@capacitor-community/bluetooth-le` nach).
- Getestet: PC-Programm mit nachgebautem Gerät (mDNS + HTTP-API): Suche findet es, Konfigurator verbindet per WLAN und tauscht Daten.
- Noch offen: Test mit echtem M5 (WLAN, Bluetooth am Handy, USB am PC).

### Phase 4
- Seite Firmware: Bereich „Update ohne Kabel“ (seit 23.12.2026 `app/src/firmware.js`, siehe unten).
- M5/SX: Programm verbindet per WLAN (Standard), Bluetooth oder USB (`app/src/geraet/live.js`, aus ThinkKiraM5 übernommen) und sendet `upd` / `upd|check` / `upd|go` auf Port 287. Das Gerät lädt die Firmware selbst aus GitHub → **braucht WLAN mit Internet**.
- GAT: Bluetooth-DFU (Nordic Legacy, `app/src/geraet/ble-dfu.js`) mit `thinkkira-gat-ota.zip`, nur Android. Chrome/Electron sperren den DFU-Dienst für Web Bluetooth → am PC per USB im Loader.
- PC: Bluetooth-Kopplung mit PIN (Electron `setBluetoothPairingHandler`, Abfrage in der Oberfläche).
- Getestet: PC-Programm mit nachgebautem Gerät (Meshtastic-HTTP + Port 287): verbinden, `upd`, `upd|check`, `upd|go` mit richtigen Anzeigen. GAT-DFU und Android nur gebaut, nicht am Gerät getestet.
- Für Phase 5: Update ohne Internet am Gerät (Programm schickt die .bin selbst) braucht eine Firmware-Änderung.

### Phase 5
- Firmware M5 + SX (main, noch kein Release): Befehl `upd|lan|http://<IP>:<Port>/….bin`, nur private IPv4-Adressen und `.bin`. M5: Updater erlaubt http im Heimnetz und heißt jetzt `tk-updater-2` (einmal über den Loader installieren, sonst Meldung „Updater zu alt“). SX lädt direkt in die freie Partition.
- Programm: Knopf **Ohne Internet**. PC (`tk-bereitstellen`) bzw. Android (`TkNetz.bereitstellen`) laden die Firmware aus GitHub und stellen sie 15 Minuten unter einer Zufallsadresse im Heimnetz bereit.
- Windows fragt beim ersten Mal nach der Firewall-Freigabe für ThinkKira („Zulassen“ wählen).
- Getestet: PC-Programm mit nachgebautem Gerät: echte thinkkira-m5.bin (2,2 MB) aus GitHub geladen, bereitgestellt und vom „Gerät“ abgeholt.
- Nebenbei: Menüleiste unten wurde auf Android von der Karte verdeckt → behoben.


### Phase 6
- Programm: `app/src/verbindung.js` hält EINE Verbindung (WLAN/Bluetooth/USB), merkt Geräte (`tk-gemerkt`, max. 10) und verbindet im Hintergrund neu (WLAN-Adresse, mDNS-Suche nach Namen, WLAN-IP als Ersatz für BT/USB, freigegebene USB-Ports, Android-Bluetooth per ID).
- Gerätetyp aus hwModel: M5 = 107 (THINKNODE_M5), SX = 110/132 (HELTEC_V4), GAT = 255 (PRIVATE_HW).
- Werkzeuge: `window.ThinkKiraHost` (version 1: verbunden, art, name, geraet, transport(), beiAenderung(fn), verbindenZeigen(), freigeben()). Jedes Werkzeug bekommt einen eigenen virtuellen Meshtastic-Transport; die Pakete des Geräts gehen an alle.
- Firmware-Repos (main): `devicebar.js` zeigt im Programm nur Zustand + „Verbinden“, verbindet automatisch mit Art `host`; Konfigurator/Designer/Karte in M5, SX (Konfigurator, Designer), GAT. Im Browser unverändert.
- Firmware-Seite: USB wird für den Loader freigegeben.
- Getestet: PC-Programm mit nachgebautem Gerät: verbinden, merken, Neustart → verbindet von selbst, Konfigurator + Designer (lokal gebaut aus M5, SX, GAT) sofort verbunden, Trennen/Neu-Verbinden folgen.

### Phase 7
- `.github/workflows/pruefen.yml` läuft nach jedem Bau auf main (und per Hand): APK aus `android-app` im Emulator (Pixel 6, API 34) installieren, starten, Absturz im Log suchen; `thinkkira-setup.exe` aus `pc-programm` still installieren, starten, Bild machen.
- Gefunden und behoben: PC-Bau hing im Prüfschritt (PowerShell `Start-Process -Wait` wartete auch auf das Programm, das der Installer nach dem stillen Update startet). Jetzt `WaitForExit()` + Zeitlimit 40 Min.
- Ergebnis 20.12.: Android v0.1.8 und Windows v0.1.11 starten ohne Absturz.

### Phase 8
- README: echte Bilder aus Emulator und Windows-Prüfung, Bilder „Gerät verbinden“ PC + Handy, Changelog.

## App-Stil + Ortung (Sven 20.12.: Entwurf A „App-Stil“)

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Ortung: Seite + Firmware-Befehl `find` (Piepen/Blinken) | fertig |
| 2 | Menü (6 Punkte) + Firmware-Seite im App-Stil | fertig |
| 3 | Gerät (Konfigurator) im App-Stil (Firmware-Repos) | fertig |
| 4 | Designer + Karte im App-Stil (Firmware-Repos) | fertig |
| 5 | Prüfen, README, Push, Firmware-Release nach Svens „raus“ | fertig (M5 0.9.6, SX 0.8.4, GAT 0.9.8) |

### Phase 1
- `app/src/ortung.js`: Leaflet-Karte (OpenStreetMap), Gerät + eigener Standort (Geolocation), Entfernung, Richtung, Pfeil. Position aus `pos` (M5/GAT), sonst Meshtastic-Position des eigenen Knotens (SX). Letzte Position je Gerät in `tk-ort-<id>`.
- Knöpfe: Piepen (`find|30`, aus = `find|0`, Antwort `F|sek`), Hinführen (Android `geo:`, PC Google Maps zu Fuß), Teilen (Teilen-Menü oder Zwischenablage).
- Firmware (main, noch kein Release): M5 piept + blinkt + Hinweis, SX Hinweis + LED (kein Summer), GAT lauter Ton + LED + „Gesucht!“. Taste am Gerät beendet.
- Android: Standort-Berechtigung für alle Versionen.
- Getestet mit nachgebautem Gerät: M5-Art (pos + find) und SX-Art (nur Meshtastic-Position, alte Firmware ohne find → Hinweis).

### Phase 2–4
- Programm: Firmware-Seite mit Versions-Kacheln, Hauptknopf, „i“ für Erklärung, „Mit Kabel“-Liste klappt den Loader auf (`tk-kabel`, Android nur Hinweis „nur am PC“).
- Firmware-Repos (main): `devicebar.js` hat `appSeiten()` (Konfigurator: Kacheln/Liste) und `appTeile()` (Designer: Chips, feste Vorschau); Loader klappt Anleitung ein; Karte bekommt Klasse `tk-a-karte`. Alles nur, wenn `window.ThinkKiraHost` da ist (devsven.de unverändert). Aussehen kommt aus `app/src/style.css`.
- Wirkt im Programm erst nach Firmware-Release (M5 0.9.6, SX 0.8.4, GAT 0.9.8).
- Getestet mit nachgebautem Gerät und lokal gebauten Werkzeugen (Handy 412 px, PC 1280 px).

## Mehrere Geräte gleichzeitig (Sven 20.12.: „Wie 1 + Für alle übernehmen“)

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Mehrere Verbindungen gleichzeitig + Liste unter Start, Anzahl oben | fertig |
| 2 | Umschalter oben in den Werkzeugen, Typwechsel M5/SX/GAT | fertig |
| 3 | Ortung mit allen Geräten (Karte, Liste, Piepen je Gerät) | fertig |
| 4 | „Für alle übernehmen“ in Konfigurator + Designer (Firmware-Repos, `fueralle.js`) | fertig |
| 5 | Prüfen, README, Push, Firmware-Release M5 0.9.7 / SX 0.8.5 / GAT 0.9.9 | fertig |

- `app/src/verbindung.js`: je Gerät eine Verbindung (`Verbindung`), ein aktives Gerät (`tk-aktiv`), Neu-Verbinden aller gemerkten Geräte im Hintergrund. `ThinkKiraHost.alle()`, `transport(id)` (bleibt beim Umschalten bestehen), `aktivSetzen(id)`.
- Firmware-Repos: `fueralle.js` (gleich in M5 `web/config/src`, SX `web/config/m5`, GAT `web/config/src`): Knopf + Dialog, eigene kurze Verbindung je Gerät. Ohne Programm oder mit nur einem Gerät unsichtbar.
- Getestet mit drei nachgebauten Geräten (M5, SX, GAT) und lokal gebauten Werkzeugen: Funk an 3 Geräte, Design nur an gleichen Typ.

## Verbinden neu (Sven 22.12.: Entwurf B + Umschalter als Filter)

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Start: verbundene Geräte oben, Umschalter Alle/WLAN/Bluetooth/USB, eine Liste (gemerkt + gefunden), Kreis = verbinden, manuell hinzufügen | fertig |
| 2 | Unterseiten ohne Gerät: „Kein Gerät verbunden“ + „Verbindung einrichten“ | fertig |
| 3 | Test PC/Handy-Breite, README, Push, Release | fertig |

- Bluetooth-Suche: Android über `navigator.bluetooth.tkSuche()` (bluetooth-le Scan), PC über `thinkkira.bleSuche()` (Electron sammelt die Liste von `select-bluetooth-device`, braucht einen Klick). Verbinden ohne Auswahlfenster: PC `thinkkira.bleVorwahl(id)`, Android `tkGeraet(id)`.
- Entwürfe: https://claude.ai/artifact/5yXfitEC4CDva6aEkbF8fo

## Einstellungen wie in der Meshtastic-App (Sven 22.12.: Entwurf B „Karten mit aktuellem Wert“)

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Liste mit Suche, Gruppen, Werten und Schaltern (M5, SX, GAT) | fertig |
| 2 | Unterseiten als Karten, ohne Gerät ausgegraut, Gruppe „App“ | fertig |
| 3 | Test PC/Handy-Breite, README, Bilder, Programm-Release | fertig |
| 4 | Firmware-Release M5 0.9.8 / SX 0.8.6 / GAT 0.9.10 | fertig (22.12.) |
| 5 | Name und andere Eingaben bleiben gespeichert, alle Seiten geprüft (M5, SX, GAT) | fertig, Firmware M5 0.9.10 / SX 0.8.8 / GAT 0.9.12 (22.12.) |
| 6 | Seiten mit der Firmware abgeglichen: nur anbieten, was das Gerät kann (bei jeder Version prüfen) | fertig, Firmware M5 0.9.11 / SX 0.8.9 / GAT 0.9.13 (22.12.) |

- Firmware-Repos: `einstellungen.js` (gleich in M5 `web/config/src`, SX `web/config/m5`, GAT `web/config/src`) baut die Liste, `gruppen()` im Konfigurator liefert die Zeilen. Ersetzt `appSeiten()`. Nur mit `window.ThinkKiraHost`, devsven.de bleibt unverändert.
- Programm: Aussehen `tk-e-*` in `app/src/style.css`, Gruppe „App“ über `ThinkKiraHost.appZeilen()`. Die Klassen `tk-a-kachel*`/`tk-a-liste` bleiben für ältere Firmware.
- Getestet mit nachgebauten Geräten (390 px und 1280 px, Deutsch und Englisch) und mit dem Konfigurator aus M5 0.9.7. Mit echtem Gerät noch nicht getestet.
- Entwürfe: https://claude.ai/artifact/XZYTEkUJpJz4gYcxXuxV7v

## Karte + Ortung (Sven 22.12.: Entwurf A „Umschalter oben“)

- Ein Menüpunkt **Karte**; oben Umschalter Orten / Karten & Routen (`karteUmschalter()` in `app/src/main.js`, letzter Teil in `tk-karte-teil`). Intern bleiben die Seiten `ortung` und `karte`. Fertig, Entwürfe: https://claude.ai/artifact/LcD8wpacdAweRYufAFqZHT

## Gemerkte Geräte bleiben (Sven 22.12.: „nie vergessen, außer ich lösche gewollt“)

- Ursache: Alle USB-Geräte teilten sich die Kennung `usb:undefined-undefined`, das neue überschrieb das alte. Bluetooth am PC: Chromium vergibt die id bei jedem Start neu.
- Jetzt: USB `usb:<Knotennummer>`, Bluetooth am PC `ble:<Adresse>` (`thinkkira.bleGewaehlt()`), Neu-Verbinden am PC ohne Klick über `thinkkira.bleGeste(id)`. Alte Einträge werden beim nächsten Verbinden ersetzt.
- Getestet mit nachgebauten Geräten (USB, WLAN, Bluetooth, PC und Android-Oberfläche). Mit echten Geräten noch nicht getestet.

## Animationen (Sven 22.12.: „Voll einbauen“)

- Acht Animationen in `app/src/animation.css` und `animation.js`, Stufe am `<html data-anim>` (`tk-anim`: voll, dezent, aus). Fertig, geprüft mit nachgebautem Gerät in PC- und Handy-Breite, mit echtem Gerät noch nicht.
- Entwurf: https://claude.ai/artifact/W3xY6zMqk2eycomVeWZLns

### Nachtrag 23.12.: zwei M5 mit gleicher Knotennummer

- Svens beide M5 haben dieselbe Knotennummer (kommt aus dem Mesh-Schlüssel) → Kennung ist jetzt die Chip-Nummer `hw` (`MyNodeInfo.device_id`), USB-id `usb:<hw>`. Knotennummer nur noch zusammen mit dem Namen, wenn `hw` fehlt.
- Kein Gerät ist einem USB-Anschluss zugeordnet (Sven). `usbVerbinden()` in `app/src/verbindung.js` öffnet nur Anschlüsse mit ThinkKira-Chips (`USB_CHIPS`) und schon gemerkten Chips.
- `app/src/waehler.js` ersetzt `navigator.serial.requestPort()` durch eine Auswahl mit Gerätenamen (auch für den Loader).
- Getestet mit nachgebauten Geräten: zwei gleiche M5 + SX + GAT, USB/WLAN/Bluetooth gemischt, Kabel vertauscht, Neustart, PC und Android-Oberfläche.

## Alle Geräte gleichzeitig (Sven 23.12.: Entwurf B „Liste aller Geräte“)

- `app/src/firmware.js` ersetzt `update.js` und den Bereich „Mit Kabel“: ein Vorgang je Gerät (`kabel`, `funk`, `lan`, `ble`), Warteschlangen für alles, was sich stören würde (`nacheinander()`).
- `app/src/verbindung.js`: Geräte haben einen festen Schlüssel (`keyVon()` = Chip-Nummer). `reservieren(key)` gibt nur den Anschluss dieses Geräts für das Aufspielen frei, `hostFuer(key)` ist der Host je Gerät, `geraeteStand()` die Liste.
- `app/src/werkzeuge.js`: eine Ausgabe der Werkzeuge je Gerät. `umlenken()` ersetzt im geladenen Werkzeug fensterweite Zugriffe (Host, USB, Suche im Dokument, Speicher). Ändern sich diese Stellen in den Firmware-Repos, hier prüfen.
- `flashTeile()`: Das Komplett-Abbild überschreibt den leeren Bereich 0x9000–0xE000 nicht mehr, so bleiben Bluetooth-Kopplung und SX-Design erhalten.
- Getestet mit nachgebauten Geräten (zwei M5 mit gleicher Mesh-Nummer, SX, GAT; USB und WLAN, PC- und Android-Oberfläche). **Offen:** Test mit echten Geräten, GAT-Update per Bluetooth am Handy.
- Entwürfe: https://claude.ai/artifact/6U1s6QSjiX8f25DUHqvDdH

## Firmware per USB: Hänger und Abbrüche (Sven 23.12.: „man sieht auch nicht, in welchem Schritt er ist und wo es hängt“)

- Gesehen an zwei M5: „USB-Anschluss ist belegt“, danach Stillstand beim Auslesen und „Serial data stream stopped“. Nachgestellt: `port.close()` scheitert, solange der Datenstrom noch gesperrt ist, der Anschluss blieb offen. Warum der M5 beim Auslesen keine Daten mehr schickte, ist ohne Protokoll nicht bewiesen; esptool-js wartet dort 100 s.
- `app/src/geraet/anschluss.js`: `sicherSchliessen`, `sicherOeffnen`, `neustart` (über RTS aus dem Lade-Modus), `werkzeugAnschluss` für die Loader. `serial.js` weicht deshalb von der Vorlage im M5-Repo ab.
- `app/src/werkzeuge.js`: M5 mit 460800 Baud, Lesen höchstens 8 s, kein Auslesen beim automatischen Aufspielen, Chip-Nummer wird direkt vor dem Löschen/Schreiben verglichen.
- `app/src/firmware.js`: `kabelVersuch()` greift nach `STILL` ohne Bewegung ein. M5/SX bekommen einen zweiten Versuch allein mit 115200 Baud.
- `app/src/schritte.js`: Schritte und Restzeit, lernt aus den eigenen Zeiten (`tk-dauer`). Gilt auch für WLAN, Bluetooth und Android.
- `app/src/protokoll.js`: Ablauf nach `%APPDATA%\ThinkKira\firmware.log` (höchstens 512 KB, dazu `.alt`).
- Getestet mit nachgebauten Geräten (einzeln, vier gleichzeitig, Hänger, Abbruch, belegt, falsches Gerät, SX/GAT, WLAN, Ohne Internet, Android-Oberfläche). **Offen:** echte M5.

## SX über WLAN: keine Version, kein „Aktualisieren“ (Sven 23.12.: „sx ist nich möglich über wlan zu updaten“)

- `erkennen()` fragte „get“ genau einmal und wartete 2,5 s. Das Gerät antwortet erst, wenn es alle Einstellungen und Knoten geschickt hat; über WLAN bringt jede Anfrage nur einen Knoten. Mit 120 Knoten nachgestellt: genau Svens Bild, bei M5 und GAT genauso.
- `NUR_EINSTELLUNGEN` (69420): Meshtastic schickt dann keine Knotenliste. Genutzt beim Erkennen und beim Update (`KiraLink.ohneKnoten`). Werkzeuge und Ortung holen die Liste weiter selbst.
- `versionNachholen()` hört weiter zu und fragt nach, bis die Version da ist. Solange steht „Version wird gelesen …“, **Aktualisieren** geht schon.
- Getestet mit nachgebauten M5, SX und GAT (WLAN, USB, PC- und Android-Oberfläche). **Offen:** echte SX, Bluetooth.

## Automatisch nach Firmware suchen (Sven 24.12.: „sollte automatisch nach updates suchen“)

- `versionenBeobachten()` in `firmware.js`: Seite offen alle 2 Minuten, sonst alle 15, dazu beim Zurückkommen, im Hintergrund nicht. Geholt wird `manifest.json` als normaler Release-Download (kein API-Limit).
- `loaderFuer()`: Der Loader merkt sich die neueste Version seines Starts. Gibt es eine neuere, wird er vor dem Aufspielen frisch geladen, sonst käme die alte Firmware aufs Gerät.

## Live-Standort für das GAT (Sven 23.12.: „sendet es über die bestehende Verbindung, also BT oder USB“)

- `app/src/weiterleiten.js`: holt je GAT die Position (`pos`) und schickt sie wie M5/SX als JSON an die eingetragene Adresse. PC über `thinkkira.live()` (Hauptprogramm), Android über das Capacitor-Plugin `CapacitorHttp`, damit die Zielseite keine CORS-Freigabe braucht.
- Ab GAT 0.9.16 stehen an/aus, Adresse, Name und Abstand im Gerät (Sven: „nicht immer mit dem PC verbunden, sondern mal mit dem Handy“): Befehl `live` wie beim M5 (`lv|…`). `live|pos` gibt je Abstand nur eine Meldung aus (`LP|…`), damit PC und Handy zusammen nicht doppelt senden. Bleibt nach einem Neustart an (Sven 24.12., ab M5 0.9.15, SX 0.8.13, GAT 0.9.18, Schlüssel `liveon`; ein SOS schaltet nur vorübergehend ein). Früher im Programm eingetragene Angaben werden einmal übernommen. Ältere GAT: wie bisher nur im Programm.
- Meldung beim Einschalten (Sven 24.12.): ohne Position einmal je Einschalten, das JSON hat dann kein `lat`/`lon`. M5/SX wiederholen im eingestellten Abstand, bis der Server sie annimmt. Das GAT hängt an die erste `LP|0|0|…` ein `|1`, das Programm meldet und wiederholt. Zusätzlich meldet das Programm einmal nach jedem Verbinden, falls die Meldung beim Einschalten verloren ging. Server: `ohneort`, `posrecv`, letzte Position bleibt.
- `app/src/livedialog.js`: Kasten auf der Seite GPS (`kasten` in `appZeilen`, eingebaut in `liveBox()` im Konfigurator des GAT) und als Fenster über Karte → Orten und über Gerät → App (`appZeilen` in `main.js`; `bei` nennt die Zeile, hinter der eine neuere Firmware den Eintrag einsortieren kann).
- Adressfeld bleibt leer (Sven), auch bei M5 und SX.
- Getestet mit nachgebautem GAT in PC- und Handy-Breite gegen die Live-Seite auf einem Testserver. **Offen:** echtes GAT, der Versand über Electron und Android selbst, Android im Hintergrund.

## MQTT für alle Geräte (Sven 23.12.: „baue MQTT für alle Geräte ein“, auswählen, was gesendet und geholt wird)

- Firmware (M5, SX, GAT): `KiraMqtt.h` filtert je Datenart, Befehl `mqtt|maske`. Seite im Konfigurator: `mqtt.js`, in allen drei Repos gleich.
- `app/src/mqtt.js`: MQTT 3.1.1 für Geräte ohne WLAN (Meshtastic „MQTT Client Proxy“). Server, Kanäle und Thema liest es beim Verbinden mit (`beiErkennen` in `verbindung.js`). Leitung: `tk-mqtt-…` in `desktop/main.cjs`, `MqttPlugin.java` auf Android, beide nur für MQTT und mit Prüfung des TLS-Zertifikats.
- Getestet mit nachgebautem GAT gegen einen echten MQTT-Server (Senden, Holen, falsches Passwort, Abbruch, Ausschalten). **Offen:** echtes GAT, TLS, Android selbst, Hintergrund.

## GAT an der Pi-Brücke von Jarvis (Sven 24.12.: „wenn das gat über die Brücke angeschlossen ist soll es auch bei mir in der App oder am pc auftauchen“)

- Zu Hause direkt im Programm und in der App, von unterwegs über Jarvis. Kein eigener Fernzugriff im Programm (überholt, siehe „Unterwegs über Home Assistant“). Zuerst nur das GAT, M5 und SX laufen über WLAN und folgen an der Brücke später.
- Zweites Gegenstück mit gleicher API: Home-Assistant-Integration von Jarvis ab 1.5.0 (`custom_components/jarvis/thinkkira.py`), `/tk/info` meldet `ort: "ha"` (andere Schritte beim Koppeln). Firmware dort über serielles DFU statt Update-Laufwerk. **Offen:** Update am echten GAT.
- Gegenstück: `_tkb_*` in `server/hud/hud_server.py` (Repo Jarvis_AMP), Port 8287, mDNS `_thinkkira._tcp`. Kopplung mit Code, danach eigener Schlüssel je Programm (`tk-bruecken` im Speicher der Oberfläche).
- `app/src/bruecke.js`: Kopplung, Transport (Rahmen als Base64), Update. Verbindungsart `bruecke` in `verbindung.js`, Weg `bruecke` in `firmware.js`. Suche: `tk-suche` (PC) und `NetzPlugin.java` (Android) fragen beide Dienste ab.
- Getestet mit dem echten Brücken-Server aus Jarvis und nachgebautem GAT, Oberfläche PC und Android: finden, falscher Code, koppeln, Einstellungen, Update mit Fehlerfall, Kabel ziehen, Neustart, Kopplung entfernt. **Offen:** echter Pi, echtes GAT, mDNS im echten WLAN.

## ThinkKira-Programm in Jarvis (Sven 24.12.: „ThinkKira-Programm in Jarvis einbauen“)

- Dieselbe Oberfläche, dritte Umgebung `istJarvis()` (`plattform.js`, erkannt am Pfad `/j/tk/app/`). `.github/workflows/oberflaeche.yml` legt sie als `thinkkira-oberflaeche.zip` ins Release `oberflaeche`, Jarvis liefert sie aus (`tka_*` in `server/hud/hud_server.py`).
- Jarvis ist dort die Brücke „jarvis“ in `bruecke.js`: Geräte aus der Geräteliste, ein gemeinsamer Abruf für alle Verbindungen, kein Koppeln. Kennung ist die Nummer aus der Geräteliste, nicht die Chip-Nummer (`anBruecke()`). Weg fürs Update: USB = Jarvis spielt auf, WLAN = Gerät lädt selbst (`wegJarvis` in `firmware.js`).
- Firmware-Dateien und Wetter über `/j/tk/<modell>/fw`, Live-Standort des GAT über Jarvis. Abweichende Texte in `sprache.js` mit `j_…`.
- Getestet mit dem echten Jarvis-Server, SX über WLAN und GAT am Knoten nachgebaut: verbinden, Einstellungen, beide gleichzeitig aktualisieren, Ausfall, Neuladen. **Offen:** echte Geräte, MQTT für das GAT in Jarvis.

## Gerätekonsole (Sven 24.12.: „mach den befehl help in der gerätekonsole überall möglich und so standards wie info update status etc bei jedem gerät“, Entwurf A)

- Firmware: `KiraCli` in M5, SX und GAT gleich (Änderungen immer in allen drei). Port 287: `c|<Befehl>` → `c|zeile\nzeile…`, am Ende `c|end`, Tab trennt Name und Wert. `info`, `upd`, `live` ohne `c|` behalten ihr altes Format.
- `app/src/konsole.js`: Reiter **Einstellungen · Konsole** unter „Gerät“, je Gerät eine eigene Ausgabe. Eingaben mit `|` gehen roh ans Gerät. Beim GAT sucht das Programm die neueste Version.
- Jarvis: Reiter Steuern/Befehle und Sprache nutzen dieselben Befehle (`_tk_konsole` in `server/hud/hud_server.py`).
- Getestet mit nachgebauten M5, SX und GAT, PC und Android-Oberfläche: help, status, update, Neustart, Gerätewechsel, alte Firmware, keine Antwort. **Offen:** echte Geräte.

## ThinkKira-Oberfläche in Home Assistant (Sven 24.12.: „jedes gerät auch in ha verwalten“, eigene Integration)

- Eigene Integration im Repo Kirakodo/ThinkKiraHA. Dieselbe Oberfläche, vierte Umgebung `istHA()` (`plattform.js`, erkannt am Pfad `/thinkkira_app/`). `istJarvis()` gilt dort auch, weil Home Assistant dieselbe Schnittstelle wie Jarvis anbietet, nur unter `/api/thinkkira/app/`. Abweichende Texte in `sprache.js` mit `h_…`.
- `hausFetch` meldet jeden Abruf mit der Anmeldung von Home Assistant an, `hausFirmware` holt Firmware-Dateien über Home Assistant.
- Getestet mit einem echten Home Assistant 2026.12 und vier nachgebauten Geräten, PC- und Handygröße. **Offen:** echte Geräte.

## Unterwegs über Home Assistant (Sven 24.12.: „über die ha Brücke von außen über think kira app auf meine Geräte zugreifen“, alle 4 Phasen freigegeben)

- Ersetzt die frühere Festlegung „kein eigener Fernzugriff“. Jarvis und die Pi-Brücke bleiben daneben, jedes Gerät erscheint nur einmal.
- Anmeldung auf der Seite von Home Assistant (OAuth, `client_id` und `redirect_uri` auf devsven.de; das eigene Fenster fängt die Weiterleitung ab, die Seite wird nie geladen). Den Schlüssel hält nur die native Schicht: `desktop/haus.cjs` (safeStorage), `HausPlugin.java` (AndroidKeyStore). Die Oberfläche bekommt ihn nie. Nur https, nur `/api/thinkkira/`.
- `app/src/unterwegs.js` + `unterwegsdialog.js`, Umschalten in `verbindung.js` (`fernRunde`): direkte Verbindung hat Vorrang. `art: "fern"`, Kennung `fern:<Chip>`, wird nicht gemerkt.
- Schnittstelle `/api/thinkkira/app/` der Integration ThinkKira (Repo ThinkKiraHA), ab 0.2.0, nur Administratoren.
- Getestet mit echtem Home Assistant und nachgebauten M5, SX und GAT. **Offen:** echte Geräte über Home Assistant Cloud.

## Alle Geräte zusammen einstellen (Sven 26.12.: „Mach das mit allen einstellungen die identisch auf den Geräten sind“, Entwurf B)

- Chip **Alle Geräte** im Umschalter (`main.js`), ab zwei Geräten. `alle.js`: Seite, Senden, Vormerken (`tk-alle-offen`, Geheimes nur im Arbeitsspeicher), Kontrolle nach dem Neustart. `alle-geraet.js`: kurze Sitzung je Gerät über die bestehende Verbindung. `alle-felder.js`: Katalog der Felder mit Lesen, Prüfen und Befehl je Modell. `alle-namen.js`: Texte aus `labels.js` der Firmware.
- Neue gemeinsame Einstellung = Eintrag in `alle-felder.js`. Ein Feld erscheint nur, wenn mindestens zwei Geräte es melden; gesendet wird nur das Geänderte.
- Absichtlich je Gerät: Name, eigene Schlüssel, fester Standort, feste IP-Adresse, Anschlüsse.
- Akku-Hinweis (`battnote`, Sven 28.12.: Akkuschutz am Dauerstrom): M5 ab 0.9.21, SX ab 0.8.19, GAT ab 0.9.23. Das GAT kennt nur an/aus (nach 4 h am Strom), darum dort ein eigenes Feld. Das Laden selbst schaltet nur die „Ladestation“ in ThinkKiraHA ab 1.1.0.
- Firmware dafür: M5 0.9.19 (`lightoff`), GAT 0.9.22 (SOS-Countdown, Wiederholen, Kanal, LED-Auswahl). Ältere Firmware: diese Felder fehlen.
- Getestet mit nachgebauten M5, SX und GAT, PC und Android-Oberfläche: lesen, senden, Neustart, Ablehnung, Abbruch, Vormerken, alte Firmware, Englisch. **Offen:** echte Geräte.

## Rechtstexte im Programm (Sven 28.12.: „direkt in die app … nicht als Weiterleitung“)

- Impressum, Datenschutz, Nutzungsbedingungen (DE + EN) als Dateien in `app/src/recht/`, Fenster `app/src/rechtdialog.js`. Geht offline. Zu finden unter Start (Links unter dem Status) und unter Gerät, Gruppe „App“, „Rechtliches“.
- Neue Verbindung nach außen oder neue Berechtigung = `datenschutz.de.md` und `.en.md` anpassen, Stand-Datum mitziehen.

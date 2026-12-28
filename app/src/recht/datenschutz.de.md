# Datenschutz

Diese Erklärung gilt für das Programm ThinkKira für Windows und die ThinkKira-App für Android.

## Verantwortlicher

Sven Wichmann
Nuthestraße 1
14558 Nuthetal
Deutschland
E-Mail: [contact@devsven.de](mailto:contact@devsven.de)
Telefon: +49 (0) 176 4199 3847

## Kurz gesagt

- Kein Konto, keine Werbung, keine Analyse- oder Tracking-Dienste.
- ThinkKira hat keinen eigenen Server. Der Entwickler bekommt keine Daten von dir.
- Deine Geräte, Einstellungen und Schlüssel bleiben auf deinem PC oder Handy und auf deinen Funkgeräten.

## Was auf deinem Gerät gespeichert wird

- Deine Einstellungen im Programm, die Liste deiner Funkgeräte und die Schlüssel gekoppelter Brücken.
- Wenn du dich bei Home Assistant anmeldest: Adresse und Anmelde-Schlüssel, verschlüsselt gespeichert.
- Auf dem PC ein Ablaufprotokoll der Firmware-Updates (firmware.log). Es bleibt auf deinem PC.

Du löschst alles, indem du ThinkKira deinstallierst und die App-Daten entfernst (Windows: Ordner %APPDATA%\ThinkKira).

## Welche Verbindungen ThinkKira aufbaut

- **Deine Funkgeräte:** per USB, Bluetooth oder WLAN, direkt zwischen Programm und Gerät.
- **GitHub (GitHub, Inc., USA):** Das Programm lädt dort Firmware, Werkzeuge und Programm-Updates und fragt beim Start und danach regelmäßig nach neuen Versionen. GitHub sieht dabei deine IP-Adresse.
- **OpenStreetMap:** Die Karten kommen von tile.openstreetmap.org. Dabei werden der Kartenausschnitt und deine IP-Adresse übertragen. Die Ortssuche fragt nominatim.openstreetmap.org mit deinem Suchbegriff.
- **Overpass (overpass-api.de, overpass.private.coffee):** nur wenn du auf der Karte Orte der Umgebung lädst. Übertragen werden der Kartenbereich und deine IP-Adresse.
- **Route:** Der Knopf öffnet Google Maps oder OpenStreetMap mit dem Ziel. Dort gelten deren Datenschutzregeln.

Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (du nutzt die Funktion selbst) und Art. 6 Abs. 1 lit. f DSGVO (sichere und aktuelle Software).

## Verbindungen, die du selbst einschaltest

- **MQTT:** Schaltest du MQTT im Funkgerät ein, gehen Nachrichten und Positionen an den eingestellten Server, beim GAT über dieses Programm. Voreingestellt ist der öffentliche Server mqtt.meshtastic.org. Dort können andere mitlesen, was nicht mit einem eigenen Schlüssel geschützt ist.
- **Live-Standort:** Trägst du eine Adresse ein, gehen Position und Gerätedaten an genau diese Adresse. Ohne Adresse wird nichts gesendet.
- **Wetter:** Das Wetter für dein Funkgerät kommt von dem Dienst oder Server, den du einstellst. Dabei wird der Ort übertragen.
- **Home Assistant und Jarvis:** Koppelst du ThinkKira damit, laufen die Daten über deinen eigenen Server.

Für diese Ziele gelten die Datenschutzregeln des jeweiligen Betreibers.

## Funk

Funkgeräte senden an alle in Reichweite. Name, Position und Nachrichten können andere Geräte im Funknetz empfangen, weiterleiten und speichern. Nutze eigene Kanäle mit eigenem Schlüssel und schalte die Position aus, wenn du das nicht möchtest. Gesendete Nachrichten lassen sich nicht zurückholen.

## Berechtigungen der Android-App

- **Bluetooth / Geräte in der Nähe:** Funkgeräte finden und verbinden.
- **Standort:** Ältere Android-Versionen verlangen ihn für die Bluetooth-Suche. Außerdem für die Ortung, wenn du sie öffnest, und wenn du deinen Standort an ein Funkgerät gibst.
- **Lokales Netzwerk / WLAN:** Funkgeräte im WLAN finden.
- **Benachrichtigungen und Dienst im Vordergrund:** Die Verbindung bleibt bestehen, wenn die App im Hintergrund ist, z. B. beim Update.
- **Apps installieren:** Update der App, nur wenn du es antippst.

Jede Erlaubnis kannst du in den Android-Einstellungen zurücknehmen.

## Übermittlung in die USA

GitHub und Google können Daten auch in den USA verarbeiten.

## Deine Rechte

Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21). Schreib dazu an [contact@devsven.de](mailto:contact@devsven.de).

Du kannst dich auch bei einer Datenschutz-Aufsichtsbehörde beschweren, z. B. bei der Landesbeauftragten für den Datenschutz und für das Recht auf Akteneinsicht Brandenburg.

## Änderungen

Wenn sich ThinkKira ändert, passen wir diese Erklärung an. Es gilt die Fassung im aktuellen Programm.

Stand: 28.12.2026

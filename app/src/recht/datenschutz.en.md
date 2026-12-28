# Privacy

This policy applies to the ThinkKira program for Windows and the ThinkKira app for Android.

## Controller

Sven Wichmann
Nuthestraße 1
14558 Nuthetal
Germany
E-mail: [contact@devsven.de](mailto:contact@devsven.de)
Phone: +49 (0) 176 4199 3847

## In short

- No account, no ads, no analytics or tracking services.
- ThinkKira has no server of its own. The developer receives no data from you.
- Your devices, settings and keys stay on your PC or phone and on your radios.

## What is stored on your device

- Your program settings, the list of your radios and the keys of paired bridges.
- If you sign in to Home Assistant: its address and the sign-in key, stored encrypted.
- On the PC, a log of firmware updates (firmware.log). It stays on your PC.

You delete everything by uninstalling ThinkKira and removing the app data (Windows: folder %APPDATA%\ThinkKira).

## Connections ThinkKira makes

- **Your radios:** via USB, Bluetooth or Wi-Fi, directly between the program and the device.
- **GitHub (GitHub, Inc., USA):** The program downloads firmware, tools and program updates there and checks for new versions at start and regularly afterwards. GitHub sees your IP address.
- **OpenStreetMap:** Maps come from tile.openstreetmap.org. The map section and your IP address are transmitted. The place search sends your search term to nominatim.openstreetmap.org.
- **Overpass (overpass-api.de, overpass.private.coffee):** only when you load places nearby on the map. The map area and your IP address are transmitted.
- **Route:** The button opens Google Maps or OpenStreetMap with the destination. Their privacy rules apply there.

Legal basis: Art. 6(1)(b) GDPR (you use the feature yourself) and Art. 6(1)(f) GDPR (secure, up-to-date software).

## Connections you switch on yourself

- **MQTT:** If you switch on MQTT in the radio, messages and positions go to the configured server, with the GAT via this program. The default is the public server mqtt.meshtastic.org. Others can read anything there that is not protected with your own key.
- **Live location:** If you enter an address, position and device data go to exactly that address. Without an address nothing is sent.
- **Weather:** The weather for your radio comes from the service or server you set. The location is transmitted.
- **Home Assistant and Jarvis:** If you pair ThinkKira with them, the data runs through your own server.

The privacy rules of the respective operator apply to these destinations.

## Radio

Radios transmit to everyone in range. Other devices in the radio network can receive, forward and store your name, position and messages. Use your own channels with your own key and switch off the position if you do not want this. Messages cannot be recalled once sent.

## Android app permissions

- **Bluetooth / nearby devices:** find and connect radios.
- **Location:** Older Android versions require it for the Bluetooth search. Also for locating when you open it, and when you pass your location to a radio.
- **Local network / Wi-Fi:** find radios in the Wi-Fi.
- **Notifications and foreground service:** the connection stays alive when the app is in the background, e.g. during an update.
- **Install apps:** update of the app, only when you tap it.

You can withdraw every permission in the Android settings.

## Transfer to the USA

GitHub and Google may also process data in the USA.

## Your rights

You have the right of access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and objection (Art. 21). Write to [contact@devsven.de](mailto:contact@devsven.de).

You can also complain to a data protection authority, e.g. the State Commissioner for Data Protection and Access to Information in Brandenburg, Germany.

## Changes

If ThinkKira changes, we will adapt this policy. The version in the current program applies.

Last updated: 28 December 2026

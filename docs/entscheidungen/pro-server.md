<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Pro-Zugang, Schritt 1: der Server

Stand 30.12.2026. Vorbild ist VehicleIQ (`server.js` in
`kfz-backend`): dieselbe Sammlung `proUsers`, dieselben Feldnamen,
dieselben Pfade `/api/pro/check`, `/add` und `/list`. Eigene
Datenbank im Projekt von HomeIQ, Produkt `homeiq_pro`.

Alles ist aus, solange `PRO_AN` fehlt.

### Was zu Pro gehört (Entscheidung von Dennis)

- **Kostenlos:** ein Haushalt, beliebig viele Geräte, Fristen,
  Belege auf dem Gerät, Sicherung als Datei.
- **Pro:** Drive-Sicherung und Abgleich, alle KI-Funktionen (200
  Aktionen im Monat), mehrere Haushalte, später der geteilte
  Haushalt.
- Läuft Pro ab, wird in Drive **nichts gelöscht**.

Dieser Schritt setzt davon nur die KI durch. Drive und Haushalte
kommen mit der Oberfläche in Schritt 2.

### Warum das Tageslimit nicht reicht

`KI_TAGESLIMIT` zählt alle Nutzer zusammen, Vorgabe 200. Bei 300
Nutzern mit je einer Rechnung bekommt der 201. "Für heute
aufgebraucht". Mit Pro zählt jedes Konto für sich, je Monat, in
Firestore. Das Tageslimit bleibt als Notbremse, Vorgabe dann 3000.

### Wie es gebaut ist, und warum

**Keine Fremdbibliothek.** Statt `firebase-admin` spricht `pro.js`
die HTTPS-Schnittstelle von Firestore direkt an, mit dem Token vom
Metadatenserver - so, wie `ki.js` es für Vertex schon macht.

**Vorbedingung statt Transaktion.** Geschrieben wird nur, wenn der
Eintrag noch der gelesene ist, sonst wird neu angesetzt. Die Wirkung
ist dieselbe: Zwei gleichzeitige Anfragen können dasselbe Kontingent
nicht zweimal ausgeben.

**Fehlt `ADMIN_SECRET`, bleibt der Admin-Zugang zu.** Ein einfaches
`kopf !== process.env.ADMIN_SECRET` vergleicht ohne beides
`undefined` mit `undefined` und lässt jeden herein.

**Bei einer Störung wird abgelehnt.** Pro prüfen und Aktion buchen
sind ein Schritt; Durchlassen gäbe jedem Angemeldeten die KI. Die
Antwort heißt `NICHT_PRUEFBAR` (503) und ausdrücklich nicht "kein
Pro", damit die App bei ihrem letzten bekannten Stand bleiben kann.

**Eine fehlende Datenbank ist kein "kein Pro".** Firestore antwortet
auf beides mit 404. Es wird unterschieden, sonst sperrte eine falsche
Einrichtung alle aus, ohne dass jemand den Grund erfährt.

**Der Kaufbeleg steht in keiner Antwort**, auch nicht in der Liste.

### Tokens fremder Apps

Mit Pro muss ein Token für eine Client-ID aus unserem Google-Projekt
ausgestellt sein. Sonst könnte eine fremde App mit dem Token eines
Pro-Kunden dessen Kontingent verbrauchen. Web und Android tragen
beide die Projektnummer vorn in der Client-ID; der Server erfährt sie
vom Metadatenserver, es gibt also nichts einzutragen. VehicleIQ macht
es inzwischen genauso; `aud-pruefung.md` beschreibt den Stand davor.

### Noch offen

- Der Weg ist gegen ein nachgebautes Firestore geprüft, die Anfragen
  gegen Googles veröffentlichte Definition. Der Beweis am echten
  Firestore steht aus und gehört an den Anfang von Schritt 2.
- Kaufprüfung und Verlängerung kommen mit Schritt 3. Bis dahin
  entsteht Pro nur von Hand.
- **Vor dem Einschalten für Kunden** muss die Datenschutzerklärung
  geändert sein: Dort steht noch, dass auf den Servern nichts liegt.
  Auch die Konto-löschen-Seite muss den Eintrag dann entfernen.

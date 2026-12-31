# Repo und Veröffentlichung

Aufbau wie bei VehicleIQ: Node-Server im Container auf Cloud Run,
Auslieferung über einen Cloud-Build-Trigger aus GitHub.

```
public/      alles, was der Browser bekommt
server.js    liefert public/ aus und stellt /api/* bereit
Dockerfile   Abbild für Cloud Run
cloudbuild.yaml  Tests, bauen, ausrollen
```

## Einmalig: Repo

```bash
cd homeiq
git init -b main
git add .
git commit -m "HomeIQ: Module, Prototypen, Tests, Server"
```

Auf GitHub ein **privates** Repo `HomeIQ` anlegen, dann:

```bash
git remote add origin git@github.com:<dein-konto>/HomeIQ.git
git push -u origin main
```

Zunächst privat, weil in `intervalle.js` vier Einträge auf
`geprueft: false` stehen. Solange die nicht gegengelesen sind, sollte
niemand Fremdes die App als Auskunft über seine Pflichten nehmen.

## Einmalig: Cloud Run

Projekt wählen – eigenes Projekt oder dasselbe wie VehicleIQ, siehe
unten. Dann:

```bash
gcloud artifacts repositories create homeiq \
  --repository-format=docker --location=europe-west1

gcloud run deploy homeiq \
  --source . --region europe-west1 --allow-unauthenticated
```

Der erste Aufruf baut aus dem Dockerfile und rollt aus. Die Adresse
steht danach in der Ausgabe und sieht aus wie
`https://homeiq-<nummer>.europe-west1.run.app`.

## Einmalig: Trigger

In der Cloud Console unter *Cloud Build → Trigger* einen Trigger auf
das GitHub-Repo anlegen, Zweig `main`, Konfiguration
`cloudbuild.yaml`. Danach löst jeder Push den Bau aus.

Das Dienstkonto von Cloud Build braucht die Rollen
*Cloud Run-Administrator*, *Artifact Registry Writer* und
*Dienstkontonutzer*.

## Geheimnisse

Niemals im Quelltext, niemals in `public/`. Als Umgebungsvariablen am
Dienst, so wie bei VehicleIQ `GROQ_API_KEY` und `ADMIN_SECRET`:

```bash
gcloud run services update homeiq --region europe-west1 \
  --set-env-vars GROQ_API_KEY=...
```

Besser noch über Secret Manager, dann steht der Wert nicht in der
Dienstbeschreibung:

```bash
gcloud run services update homeiq --region europe-west1 \
  --set-secrets GROQ_API_KEY=groq-api-key:latest
```

`/api/faehigkeiten` meldet dem Browser, was gesetzt ist – die
Oberfläche muss Endpunkte nicht raten.

## Danach: OAuth-Client

In der Cloud Console unter *APIs & Dienste → Anmeldedaten* einen
OAuth-Client vom Typ **Web** anlegen, als autorisierten
JavaScript-Origin die Cloud-Run-Adresse eintragen, für die lokale
Arbeit zusätzlich `http://localhost:8080`.

Die Client-ID landet sichtbar im Quelltext – bei Web-OAuth normal.
Ein Client-**Secret** gehört nur auf den Server, nie nach `public/`.

Mit einem eigenen Server gibt es eine Möglichkeit, die reines
Hosting nicht hätte: Der Austausch des Codes gegen ein Token kann
serverseitig laufen. Dann gibt es ein Refresh-Token, und die
Anmeldung hält länger als eine Stunde.

## Eigenes Projekt oder das von VehicleIQ?

Dasselbe Projekt ist bequemer: ein Abrechnungskonto, eine
Artifact Registry, vorhandene Dienstkonten. Getrennte Projekte sind
sauberer: ein Fehler in HomeIQ kann VehicleIQ nicht beeinträchtigen,
und Kosten lassen sich zuordnen.

Für die Firestore-Sammlung `proUsers` gilt dasselbe. Liegen beide
Apps im selben Projekt, braucht der Eintrag ein Feld, das die App
unterscheidet – `produkt: "vehicleiq_pro"` gibt es schon, `homeiq_pro`
käme daneben.

## Lokal

```bash
npm start       # http://localhost:8080
npm test
```

## Rechnungen lesen (Gemini über Vertex AI)

Der Endpunkt `/api/ki` liest Rechnungen. Er ist **standardmäßig aus**
und wird allein über Umgebungsvariablen gesteuert – ein- und
ausschalten geht ohne neues Abbild.

### Einmalig in der Cloud Console

1. In diesem Projekt die **Vertex AI API** aktivieren.
2. Dem Dienstkonto, unter dem der Cloud-Run-Dienst läuft, die Rolle
   **Vertex AI User** (`roles/aiplatform.user`) geben. Einen Schlüssel
   gibt es nicht: der Dienst holt sich sein Zugriffstoken beim
   Metadatenserver und spricht als er selbst mit Vertex.

### Variablen am Cloud-Run-Dienst

```
KI_AN=an                      # ohne das bleibt /api/ki aus (503)
KI_MODELL=gemini-3.1-flash-lite
KI_REGION=eu                  # EU-Multiregion. NICHT europe-west1
KI_THINKING=                  # leer, low oder high
KI_TAGESLIMIT=200             # Anfragen pro Tag, über alle Nutzer
KI_LOGIN=                     # "an" verlangt ein Google-Konto
KI_KONTEN=                    # Komma-getrennte Liste erlaubter E-Mails
HOMEIQ_CLIENT_ID=             # nötig, sobald KI_LOGIN=an
```

### Was das Tageslimit ist und was nicht

Es begrenzt den Schaden, es verhindert ihn nicht. Solange `KI_LOGIN`
aus ist, kann jeder, der die Adresse kennt, den Endpunkt benutzen –
bis das Tageslimit greift. Gezählt wird je Instanz im
Arbeitsspeicher; startet Cloud Run mehrere, zählt jede für sich und
das Limit wirkt entsprechend lockerer.

Wer die Adresse weitergibt, sollte vorher `KI_LOGIN=an` setzen.

### Anmeldepflicht einschalten

Die Anmeldung fragt seit dieser Fassung `openid email` mit ab – ohne
das nennt Google beim Prüfen des Tokens keine Adresse, und der Server
könnte es keinem Konto zuordnen. Zum Einschalten:

1. In der Cloud Console beim OAuth-Zustimmungsbildschirm die Rechte
   `openid` und `.../auth/userinfo.email` zur Liste hinzufügen.
   Beide sind von Google als unkritisch eingestuft: keine
   Überprüfung, kein CASA-Assessment.
2. Am Cloud-Run-Dienst setzen:
   ```
   KI_LOGIN=an
   HOMEIQ_CLIENT_ID=<dieselbe Client-ID wie in den HTML-Seiten>
   KI_KONTEN=deine@adresse.de        # leer = jedes Google-Konto
   ```
3. Die App zeigt den Scan-Knopf dann nur angemeldeten Nutzern; wer
   nicht angemeldet ist, bekommt an derselben Stelle den
   Anmeldeknopf.

**Für bestehende Nutzer:** Wer sich vor dieser Fassung angemeldet
hat, besitzt ein Token ohne `email`. Es funktioniert für Drive
weiter, taugt aber nicht als Nachweis. Der Server antwortet dann mit
`code: "ANMELDUNG"`, und die App bietet an derselben Stelle „Mit
Google anmelden" an – einmal neu anmelden genügt.

### Pro-Zugang (Firestore)

Ist **standardmäßig aus**. Solange `PRO_AN` fehlt, ändert sich nichts.

Einmalig in der Cloud Console, im Projekt von HomeIQ:

1. Firestore-Datenbank `(default)`, Standard-Edition, nativer Modus,
   `europe-west1`, restriktive Regeln. Die Sammlung `proUsers` legt
   der Server selbst an.
2. Dem Dienstkonto des Cloud-Run-Dienstes die Rolle **Cloud
   Datastore-Nutzer** (`roles/datastore.user`) geben.
3. Ein Secret `ADMIN_SECRET` mit mindestens 20 Zeichen anlegen und
   dem Dienst als Umgebungsvariable geben. Ein **anderer** Wert als
   bei VehicleIQ. Ohne das Secret bleibt der Admin-Zugang zu.

```
PRO_AN=an             # schaltet Pro ein
PRO_KONTINGENT=200    # KI-Aktionen je Konto und Monat
PRO_SCHRANKEN=an      # Drive und mehrere Haushalte nur mit Pro – erst
                      # setzen, wenn man Pro kaufen kann
ADMIN_SECRET=…        # als Secret, nicht als Klartext
```

**Achtung, zwei Variablen bekommen mit `PRO_AN=an` eine andere
Bedeutung:**

- `KI_KONTEN` ist dann die Liste der **Freikonten** (Pro ohne Eintrag
  und ohne Kontingent). Leer heißt dann „niemand", nicht mehr „jeder".
- `KI_TAGESLIMIT` ist nur noch die Notbremse für alle zusammen. Die
  Vorgabe steigt auf 3000. Steht dort noch ein kleiner Wert, gilt
  der – also löschen oder hochsetzen.

### Die Region muss zum Modell passen

Das ist die Stelle, an der es beim ersten Mal hakt. Die
flash-lite-Modelle werden **nur global und in den Multiregionen
`us` und `eu`** ausgeliefert, in keiner Einzelregion. Steht in
`KI_REGION` etwas wie `europe-west1`, antwortet Vertex mit:

```
Vertex HTTP 404: Publisher model
`projects/…/locations/europe-west1/publishers/google/models/gemini-3.1-flash-lite`
was not found or your project does not have access to it.
```

Das heißt nicht, dass die Rolle fehlt oder der Name falsch ist – nur,
dass dieses Modell dort nicht steht.

- `KI_REGION=eu` hält die Verarbeitung in der EU. Das passt zur
  Datenschutzseite und ist die Vorgabe.
- `KI_REGION=global` geht auch, verteilt die Anfragen aber weltweit.
- Eine Einzelregion nur, wenn das gewählte Modell dort wirklich
  angeboten wird.

### Prüfen, ob es läuft

```
curl https://<dienst>/api/faehigkeiten
# {"ki":true,"kiZwecke":["rechnung"],"kiLogin":false,...}
```

Meldet `ki: false`, ist `KI_AN` nicht gesetzt. Die App zeigt den
Scan-Knopf dann gar nicht erst an.

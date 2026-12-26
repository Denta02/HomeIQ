/**
 * HomeIQ – wo der eigene Server steht
 * ------------------------------------------------------------------
 * Im Browser braucht es diese Adresse nicht: Die Seite kommt von
 * dort, also genügt `api/ki`. In der App kommt die Oberfläche aber
 * aus der APK und liegt unter `appassets.androidplatform.net` –
 * `api/ki` zeigt dort ins Leere. Genau daran lag es, dass die
 * KI-Funktionen in der App fehlten: nicht abgeschaltet, nicht
 * fehlerhaft, sondern unerreichbar.
 *
 * Benutzt wird die Adresse nur in der App, und auch dort nur, wenn
 * hier eine steht (siehe `App.serverUrl`). Im Browser bleibt es
 * relativ, damit ein Server unter einer anderen Adresse – der
 * lokale zum Beispiel – weiter sich selbst fragt und nicht die
 * Wolke.
 *
 * Die Adresse ist öffentlich; sie steht in jeder APK. Eine eigene
 * Datei, weil jedes Modul genau einen Namen ans Fenster hängt und
 * weil die Seiten ohne Inline-Script auskommen sollen – siehe die
 * Content-Security-Policy in server.js.
 */

window.HOMEIQ_SERVER = 'https://homeiq-258276716536.europe-west1.run.app';

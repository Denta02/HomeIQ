/**
 * HomeIQ – Client-ID der Cloud Console
 * ------------------------------------------------------------------
 * Hier die Web-Client-ID eintragen, dann läuft der Drive-Abgleich
 * auch im Browser. Leer heißt: nur lokal.
 *
 * Die Client-ID ist öffentlich und darf im Quelltext stehen. Das
 * Client-SECRET gehört niemals hierher und niemals nach public/.
 *
 * Eine eigene Datei, weil die Seiten ohne Inline-Script auskommen
 * sollen – siehe die Content-Security-Policy in server.js.
 */

window.HOMEIQ_CLIENT_ID = '258276716536-jujtt2lbdikgnvvkh1lc3qoec24rai86.apps.googleusercontent.com';

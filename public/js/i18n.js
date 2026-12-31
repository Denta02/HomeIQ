/**
 * HomeIQ – Sprachen
 * ------------------------------------------------------------------
 * Ein Wörterbuch je Sprache, ein Schlüssel je Text. Deutsch ist die
 * Ausgangssprache und zugleich der Rückfall: fehlt ein englischer
 * Text, erscheint der deutsche und nicht ein leeres Feld.
 *
 * Grundsätze:
 *
 * 1. Schlüssel sind Pfade, keine Sätze. `knopf.abbrechen` überlebt
 *    eine Umformulierung, "Abbrechen" als Schlüssel nicht.
 * 2. Platzhalter in geschweiften Klammern: t('loeschen.frage', {n: 8}).
 *    Keine Satzbausteine zusammenkleben – die Wortstellung ist in
 *    jeder Sprache anders.
 * 3. Zahlen und Daten bleiben außen vor. Die formatiert die Seite,
 *    weil sie weiß, ob eine Zahl eine Menge oder ein Betrag ist.
 * 4. Fehlt ein Schlüssel ganz, kommt der Schlüssel selbst zurück.
 *    Sichtbar falsch ist besser als unsichtbar leer.
 *
 * Stand: Übersicht und Menü sind übersetzt. Die Geräteakte folgt;
 * `fehlende()` und der Test halten beide Wörterbücher deckungsgleich.
 */

'use strict';

var SPRACHEN = [
  { code: 'de', name: 'Deutsch', eigen: 'Deutsch' },
  { code: 'en', name: 'Englisch', eigen: 'English' }
];

var TEXTE = {
  de: {
    /* ---------- Marke und Kopf ---------- */
    'marke.name': 'HomeIQ',
    'marke.anspruch': 'Haushalt im Blick',
    'kopf.zuhause': 'Mein Zuhause',
    'kopf.umbenennen.frage': 'Wie heißt dieses Zuhause?',
    'kopf.abgleichAn': 'Abgleich an',
    'kopf.abgleichAus': 'Abgleich aus',
    'kopf.haushaltWechseln': 'Haushalt wechseln',
    'kopf.haushaltNeu': 'Haushalt hinzufügen',

    /* ---------- Haushalte ---------- */
    'haushalt.titel': 'Haushalt',
    'haushalt.wechseln': 'Wechseln',
    'haushalt.verwalten': 'Verwalten',
    'haushalt.geraete': '{n} Geräte',
    'haushalt.einGeraet': 'ein Gerät',
    'haushalt.keineGeraete': 'noch kein Gerät',
    'haushalt.anlegen': 'Haushalt anlegen',
    'haushalt.anlegen.hilfe': 'Zweitwohnung, Elternhaus, Ferienhaus',
    'haushalt.anlegen.frage': 'Wie soll der neue Haushalt heißen?',
    'haushalt.proText': 'Ein Haushalt ist kostenlos. Weitere gehören zu HomeIQ Pro.',
    'haushalt.umbenennen': 'Umbenennen',
    'haushalt.loeschen': 'Diesen Haushalt löschen',
    'haushalt.loeschen.hilfe': 'Mit allen Geräten, Fristen und Belegen darin',
    'haushalt.loeschen.frage': '„{name}“ mit {n} Geräten löschen? Damit verschwinden auch alle Fristen, Wartungen und Belege dazu. Das lässt sich nicht rückgängig machen.',

    /* ---------- Menü ---------- */
    'menue.oeffnen': 'Menü öffnen',
    'menue.titel': 'Menü',

    /* ---------- Pro ---------- */
    'menue.gruppe.pro': 'Pro',
    'pro.titel': 'HomeIQ Pro',
    'pro.lage.unbekannt': 'Was Pro bietet',
    'pro.lage.abgemeldet': 'Melde dich an, um deinen Stand zu sehen',
    'pro.lage.kein': 'Nicht aktiv – was Pro bietet',
    'pro.lage.pro': 'Aktiv',
    'pro.lage.frei': 'Aktiv, ohne Begrenzung',
    'pro.lage.proMitRest': 'Aktiv – noch {rest} von {gesamt} KI-Aktionen in diesem Monat',
    'pro.verbraucht': '{verbraucht} von {gesamt} KI-Aktionen verbraucht',
    'pro.mit': 'Mit Pro',
    'pro.mit.drive': 'Automatisch in Google Drive sichern und auf allen Geräten aktuell halten',
    'pro.mit.haushalte': 'Mehrere Haushalte, zum Beispiel Ferienwohnung oder Elternhaus',
    'pro.mit.rechnung': 'Rechnungen fotografieren und auslesen lassen',
    'pro.mit.schild': 'Typenschilder ablesen lassen',
    'pro.mit.handbuch': 'Handbücher im Netz suchen lassen',
    'pro.mit.hilfe': 'Bei Störungen die KI um Rat fragen',
    'pro.ohne': 'Immer kostenlos',
    'pro.ohne.geraete': 'Beliebig viele Geräte, Fristen und Erinnerungen',
    'pro.ohne.belege': 'Belege und Handbücher am Gerät ablegen',
    'pro.ohne.datei': 'Alles als Datei sichern und wieder einlesen',
    'pro.kaufFolgt': 'Kaufen lässt sich Pro noch nicht. Sobald es so weit ist, steht es hier.',

    'menue.schliessen': 'Schließen',
    'menue.folgt': 'folgt',
    'menue.gruppe.daten': 'Daten',
    'menue.gruppe.konto': 'Google Drive',
    'menue.gruppe.app': 'App',
    'menue.gruppe.recht': 'Rechtliches',
    'menue.gruppe.endgueltig': 'Endgültig',

    'menue.speichern': 'Speichern',
    'menue.speichern.hilfe': 'Jetzt sichern und zu Drive übertragen',
    'menue.laden': 'Laden',
    'menue.alsDatei': 'Als Datei sichern',
    'menue.alsDatei.hilfe': 'Eine Kopie ohne Google – mit den Belegen, die auf diesem Gerät liegen',
    'menue.ausDatei': 'Aus Datei laden',
    'menue.ausDatei.hilfe': 'Ersetzt den jetzigen Stand',
    'datei.packt': 'Sicherung wird gepackt, {n} Belege sind dabei …',
    'datei.mitBelegen': '{n} Belege sind mit darin.',
    'datei.fehlendeBelege': 'Zu {n} Einträgen war keine Datei auffindbar – die fehlen in der Sicherung.',
    'datei.frageBelege': 'Dazu kommen {n} Belege.',
    'datei.nichts': 'Es sind keine Daten da, die sich sichern ließen.',
    'datei.nichtGeladen': 'Nicht geladen: {name} ({bytes} Bytes). {grund}',
    'geladen.titel': 'Sicherung geladen: {haushalte}, {geraete}, {belege}.',
    'geladen.haushalt': '{n} Haushalt',
    'geladen.haushalte': '{n} Haushalte',
    'geladen.geraet': '{n} Gerät',
    'geladen.geraete': '{n} Geräte',
    'geladen.beleg': '{n} Beleg',
    'geladen.belege': '{n} Belege',
    'geladen.drive': 'Die Gerätedaten gleicht HomeIQ von selbst mit Google Drive ab. Die Belege werden synchronisiert, wenn du auf „Jetzt sichern“ tippst.',
    'geladen.papierkorb': 'Belege in Drive, die nicht zur geladenen Sicherung gehören, kommen dabei in den Papierkorb.',
    'datei.abgebrochen': 'Nicht gesichert. Du hast keinen Speicherort gewählt.',
    'datei.appZuAlt': 'Diese App-Version kann noch keine Datei speichern. Bitte aktualisiere HomeIQ.',
    'datei.gesichert': 'Gesichert: {name}',
    'datei.frage': 'Aus der Datei kommen {haushalte} Haushalte mit {geraete} Geräten. Der jetzige Stand wird dadurch ersetzt. Fortfahren?',
    'datei.uebernommen': 'Übernommen: {haushalte} Haushalte, {geraete} Geräte.',
    'menue.laden.hilfe': 'Stand von Drive holen',
    'drive.jetztAnmelden': 'Mit Google anmelden',
    'start.titel': 'Willkommen bei HomeIQ',
    'start.frage': 'Wie möchtest du starten?',
    'start.frei': 'Kostenlos loslegen',
    'start.freiText': 'Ohne Anmeldung. Deine Daten bleiben auf diesem Gerät.',
    'start.google': 'Mit Google anmelden',
    'start.googleText': 'Für HomeIQ-Pro-Mitglieder: sichert automatisch in Google Drive, hält alle deine Geräte aktuell und holt vorhandene Daten auf dieses Gerät.',
    'start.spaeter': 'Im Menü kannst du das jederzeit ändern.',
    'profehlt.titel': 'Kein HomeIQ Pro',
    'profehlt.text': 'Für {konto} ist HomeIQ Pro nicht aktiv. Die automatische Sicherung in Google Drive gehört zu Pro.',
    'profehlt.ohneKonto': 'dieses Konto',
    'profehlt.bleibt': 'Du kannst die App kostenlos weiter benutzen. Deine Daten bleiben auf diesem Gerät, und in deinem Google Drive wird nichts gelöscht.',
    'profehlt.pro': 'HomeIQ Pro ansehen',
    'profehlt.weiter': 'Kostenlos weiter',
    'offline.titel': 'Offline weiterarbeiten?',
    'offline.text': 'Du bist nicht angemeldet. Du kannst HomeIQ trotzdem benutzen. Deine Daten liegen dann nur auf diesem Gerät und werden nicht in Google Drive gesichert. KI-Funktionen brauchen eine Anmeldung. Anmelden kannst du dich jederzeit im Menü.',
    'offline.ja': 'Offline weiterarbeiten',
    'offline.nein': 'Doch anmelden',
    'offline.erledigt': 'Du arbeitest jetzt offline. Der Abgleich mit Google Drive ist aus.',
    'drive.wahl.titel': 'Welcher Stand gilt?',
    'drive.wahl.was': 'Hier und in Drive liegen unterschiedliche Stände. Entscheide, welcher gilt. Der andere wird vorher gesichert und lässt sich zurückholen.',
    'drive.wahl.lokal': 'Diesen Stand behalten',
    'drive.wahl.fern': 'Stand von Drive laden',
    'drive.wahl.zusammen': 'Beide zusammenführen',
    'drive.wahl.umfang': '{geraete} Geräte · Stand {stand}',
    'drive.wahl.neuer': 'neuer',
    'drive.wahl.sicherung': 'Nichts geht verloren: Der weichende Stand wird gesichert.',
    'drive.anmeldungNoetig': 'Zum Einschalten ist eine Anmeldung bei Google nötig.',
    'drive.wahl.leer': 'Enthält kein Gerät – das zu laden würde nur löschen.',
    'drive.wahl.offen': 'Der Abgleich bleibt aus, bis du dich für einen Stand entscheidest.',
    'drive.wahl.zurueckholen': 'Überschriebenen Stand zurückholen',
    'drive.zurueck.erfolg': 'Zurückgeholt: {name}.',
    'drive.zurueck.keine': 'Es liegt keine Sicherung vor.',
    'drive.sitzungAbgelaufen': 'Der Abgleich ist eingeschaltet, aber die Anmeldung als {konto} ist abgelaufen.',
    'drive.leerAufDrive': 'In Drive liegt noch nichts. Dein Stand von hier bleibt und wird hochgeladen.',
    'drive.titel': 'Google Drive',
    'drive.kurz': 'Drive',
    'drive.was': 'Hält deine Daten auf mehreren Geräten aktuell und sichert sie in deinem Google Drive. Es gilt der neuere Stand. Beim Einschalten wirst du gefragt, wenn sich die Daten unterscheiden.',
    'drive.automatisch': 'Automatisch synchronisieren',
    'drive.jetzt': 'Jetzt sichern',
    'drive.zuletzt': 'Zuletzt abgeglichen: {zeit}',
    'drive.nochNie': 'Noch nicht abgeglichen.',
    'drive.erstAnmelden': 'Melde dich im Menü an, dann kann der Abgleich beginnen.',
    'drive.nichtEingerichtet': 'Drive ist in dieser Umgebung nicht eingerichtet. In der App auf dem Telefon läuft der Abgleich über das Google-Konto des Geräts; im Browser braucht es eine hinterlegte Zugangskennung.',
    'drive.aus': 'Drive nicht verbunden',
    'drive.abgeschaltet': 'Abgleich aus',
    'drive.aktuell': 'Drive aktuell',
    'drive.wartet': 'Drive wartet',
    'drive.laeuft': 'Drive überträgt',
    'drive.fehler': 'Drive fehlgeschlagen',
    'drive.pro': 'Gehört zu HomeIQ Pro',
    'drive.proText': 'Die Sicherung in Google Drive und der Abgleich zwischen Geräten gehören zu HomeIQ Pro. Auf diesem Gerät bleibt alles gespeichert. Was schon in deinem Drive liegt, bleibt dort, und deine Belege kannst du weiter ansehen.',
    'drive.schalter': 'Abgleich mit Drive ein- oder ausschalten',
    'menue.anmelden': 'Anmelden',
    'menue.anmelden.hilfe': 'Google-Konto für den Abgleich verbinden',
    'menue.kontoWechseln': 'Konto wechseln',
    'menue.abmelden': 'Abmelden',
    'menue.abmelden.hilfe': 'Zugriff auf Drive beenden',
    'menue.sprache': 'Sprache',
    'menue.design': 'Designauswahl',
    'menue.design.hilfe': 'Zurzeit gibt es ein Design: Kontrollraum',
    'menue.werbung': 'Werbeeinstellungen',
    'menue.werbung.hilfe': 'HomeIQ zeigt noch keine Werbung',
    'menue.datenschutz': 'Datenschutz',
    'menue.nutzung': 'Nutzungsbedingungen',
    'menue.impressum': 'Impressum',
    'menue.kontoLoeschen': 'Konto löschen',
    'menue.kontoLoeschen.hilfe': 'Alle Daten auf diesem Gerät entfernen',

    'menue.nichtVerbunden': 'Drive ist in dieser Fassung nicht eingerichtet.',
    'menue.angemeldetAls': 'Angemeldet als {konto}',
    'menue.nichtAngemeldet': 'Nicht angemeldet',

    /* ---------- Rückmeldungen ---------- */
    'ruecklauf.gespeichert': 'Gespeichert.',
    'ruecklauf.geladen': 'Stand von Drive übernommen.',
    'ruecklauf.abgemeldet': 'Abgemeldet.',
    'ruecklauf.angemeldet': 'Angemeldet.',
    'ruecklauf.spracheGesetzt': 'Sprache auf {sprache} gestellt.',
    'ruecklauf.haushaltGewechselt': '{name} ist jetzt offen.',
    'ruecklauf.haushaltAngelegt': '{name} angelegt.',
    'ruecklauf.haushaltGeloescht': '{name} gelöscht.',
    'ruecklauf.fehler': 'Hat nicht geklappt: {grund}',

    /* ---------- Knöpfe ---------- */
    'knopf.abbrechen': 'Abbrechen',
    'knopf.weiter': 'Weiter',
    'knopf.zumGeraet': 'Zum Gerät',
    'knopf.geraet': 'Gerät',
    'knopf.geraetAnlegen': 'Gerät anlegen',

    /* ---------- Übersicht ---------- */
    'uebersicht.ruhe.lage': 'Alles im Rahmen',
    'uebersicht.ruhe.titel': 'Nichts offen.',
    'uebersicht.ruhe.text': 'Keine Frist überschritten, nichts in den nächsten 30 Tagen fällig.',
    'uebersicht.lage.ueberfaellig': 'Überfällig {rest}',
    'uebersicht.lage.faellig': 'Fällig {rest}',
    'uebersicht.bilanz.zuErledigen': 'zu erledigen',
    'uebersicht.bilanz.demnaechst': 'demnächst',
    'uebersicht.bilanz.abgelaufen': 'abgelaufen',
    'uebersicht.geraete': 'Geräte · {n}',
    'uebersicht.geraete.gefunden': 'Geräte · {treffer} von {n}',
    'uebersicht.suche': 'Gerät suchen',
    'uebersicht.suche.nichts': 'Kein Gerät heißt so.',
    'uebersicht.suche.leeren': 'Suche zurücksetzen',
    'uebersicht.nochNichts': 'Noch nichts erfasst',
    'uebersicht.proJahr': '{menge} / Jahr',
    'uebersicht.alleLoeschen': 'Alle Geräte löschen',
    'uebersicht.alleLoeschen.frage': 'Wirklich alle {n} Geräte löschen? Damit verschwinden auch alle Fristen, Wartungen und Belege dazu. Das lässt sich nicht rückgängig machen.',
    'uebersicht.alleLoeschen.ja': 'Ja, alle {n} löschen',
    'uebersicht.alleLoeschen.fertig': '{n} Geräte gelöscht.',
    'uebersicht.alleLoeschen.belege': '{n} Belege dazu entfernt.',
    'loeschen.drive.abgeschaltet': 'Der Abgleich ist ausgeschaltet. '
      + 'Gelöscht wird nur auf diesem Gerät – in Google Drive bleibt alles '
      + 'liegen, und beim nächsten Einschalten kommt der Stand von dort '
      + 'zurück. Zum endgültigen Löschen zuerst den Abgleich einschalten.',
    'loeschen.drive.anmeldung': 'Du bist gerade nicht bei Google angemeldet. '
      + 'Gelöscht wird nur auf diesem Gerät – in Drive bleibt alles liegen '
      + 'und kommt beim nächsten Anmelden zurück. Zum endgültigen Löschen '
      + 'zuerst anmelden.',
    'loeschen.drive.fehler': 'Drive ist gerade nicht erreichbar. Gelöscht '
      + 'wird nur auf diesem Gerät; ob die Löschung dort ankommt, steht '
      + 'erst fest, wenn die Verbindung wieder steht.',
    'loeschen.drive.pro': 'Die Drive-Sicherung gehört zu HomeIQ Pro. Gelöscht '
      + 'wird nur auf diesem Gerät – in Drive bleibt alles liegen und kommt '
      + 'zurück, wenn der Abgleich wieder läuft. Endgültig löschst du es '
      + 'selbst in Google Drive.',
    'uebersicht.kontoLoeschen.frage': 'Wirklich alle Daten auf diesem Gerät '
      + 'entfernen? Das betrifft alle Haushalte mit allen Geräten, Fristen, '
      + 'Belegen und Einstellungen. Die Dateien in Google Drive bleiben liegen '
      + '– die entfernst du auf der Konto-Löschen-Seite. Das lässt sich nicht '
      + 'rückgängig machen.',
    'uebersicht.leer.titel': 'Noch kein Gerät erfasst',
    'uebersicht.leer.text': 'Leg das erste an: Waschmaschine, Heizung, Laptop. HomeIQ merkt sich, bis wann die Gewährleistung läuft und wann die nächste Wartung fällig ist.',
    'uebersicht.agenda.offen': 'Zu erledigen',
    'uebersicht.agenda.anstehend': 'Anstehend',
    'uebersicht.mehr.auf': 'Alles anzeigen',
    'uebersicht.mehr.zu': 'Weniger anzeigen',
    'uebersicht.stichtag': 'Stichtag',
    'uebersicht.zurueck': 'Zur Übersicht {name}',

    /* ---------- Zeitangaben ---------- */
    'zeit.heute': 'heute',
    'zeit.seitTagen': 'seit {n} Tagen',
    'zeit.inTagen': 'in {n} Tagen',
    'zeit.inMonaten': 'in {n} Monaten',
    'zeit.inJahren': 'in {n} Jahren',
    'zeit.unklar': 'unklar',
    'zeit.abgelaufen': 'abgelaufen',

    /* ---------- Fuß ---------- */
    'fuss.haftung': 'Alle Fristen sind Orientierungswerte und ersetzen keine Rechtsberatung. Maßgeblich sind die Belege und die vertraglichen Vereinbarungen.',
    'fehler.module': 'Module fehlen'
  },

  en: {
    'marke.name': 'HomeIQ',
    'marke.anspruch': 'Your household at a glance',
    'kopf.zuhause': 'My home',
    'kopf.umbenennen.frage': 'What is this home called?',
    'kopf.abgleichAn': 'Sync on',
    'kopf.abgleichAus': 'Sync off',
    'kopf.haushaltWechseln': 'Switch household',
    'kopf.haushaltNeu': 'Add a household',

    'haushalt.titel': 'Household',
    'haushalt.wechseln': 'Switch',
    'haushalt.verwalten': 'Manage',
    'haushalt.geraete': '{n} devices',
    'haushalt.einGeraet': 'one device',
    'haushalt.keineGeraete': 'no device yet',
    'haushalt.anlegen': 'Add a household',
    'haushalt.anlegen.hilfe': 'Second home, parents\' house, holiday let',
    'haushalt.anlegen.frage': 'What should the new household be called?',
    'haushalt.proText': 'One household is free. More are part of HomeIQ Pro.',
    'haushalt.umbenennen': 'Rename',
    'haushalt.loeschen': 'Delete this household',
    'haushalt.loeschen.hilfe': 'With every device, deadline and document in it',
    'haushalt.loeschen.frage': 'Delete “{name}” with its {n} devices? That also removes every deadline, service and document attached to them. This cannot be undone.',

    'menue.oeffnen': 'Open menu',
    'menue.titel': 'Menu',

    'menue.gruppe.pro': 'Pro',
    'pro.titel': 'HomeIQ Pro',
    'pro.lage.unbekannt': 'What Pro offers',
    'pro.lage.abgemeldet': 'Sign in to see your status',
    'pro.lage.kein': 'Not active – what Pro offers',
    'pro.lage.pro': 'Active',
    'pro.lage.frei': 'Active, unlimited',
    'pro.lage.proMitRest': 'Active – {rest} of {gesamt} AI actions left this month',
    'pro.verbraucht': '{verbraucht} of {gesamt} AI actions used',
    'pro.mit': 'With Pro',
    'pro.mit.drive': 'Back up to Google Drive automatically and keep every device up to date',
    'pro.mit.haushalte': 'Several households, such as a holiday home or your parents’ house',
    'pro.mit.rechnung': 'Read invoices from a photo',
    'pro.mit.schild': 'Read rating plates from a photo',
    'pro.mit.handbuch': 'Search the web for manuals',
    'pro.mit.hilfe': 'Ask the AI for advice when something breaks',
    'pro.ohne': 'Always free',
    'pro.ohne.geraete': 'As many devices, deadlines and reminders as you like',
    'pro.ohne.belege': 'Keep receipts and manuals with each device',
    'pro.ohne.datei': 'Save everything to a file and load it back',
    'pro.kaufFolgt': 'Pro is not on sale yet. It will be offered here as soon as it is.',

    'menue.schliessen': 'Close',
    'menue.folgt': 'soon',
    'menue.gruppe.daten': 'Data',
    'menue.gruppe.konto': 'Google Drive',
    'menue.gruppe.app': 'App',
    'menue.gruppe.recht': 'Legal',
    'menue.gruppe.endgueltig': 'Irreversible',

    'menue.speichern': 'Save',
    'menue.speichern.hilfe': 'Save now and push to Drive',
    'menue.laden': 'Load',
    'menue.alsDatei': 'Save as file',
    'menue.alsDatei.hilfe': 'A copy without Google - including the receipts stored on this device',
    'menue.ausDatei': 'Load from file',
    'menue.ausDatei.hilfe': 'Replaces the current version',
    'datei.packt': 'Packing the backup, {n} documents included …',
    'datei.mitBelegen': '{n} documents are included.',
    'datei.fehlendeBelege': 'No file was found for {n} entries - those are missing from the backup.',
    'datei.frageBelege': 'Plus {n} documents.',
    'datei.nichts': 'There is no data to save.',
    'datei.nichtGeladen': 'Not loaded: {name} ({bytes} bytes). {grund}',
    'geladen.titel': 'Backup loaded: {haushalte}, {geraete}, {belege}.',
    'geladen.haushalt': '{n} household',
    'geladen.haushalte': '{n} households',
    'geladen.geraet': '{n} device',
    'geladen.geraete': '{n} devices',
    'geladen.beleg': '{n} document',
    'geladen.belege': '{n} documents',
    'geladen.drive': 'HomeIQ syncs the device data with Google Drive by itself. The documents are synced when you tap “Back up now”.',
    'geladen.papierkorb': 'Documents in Drive that are not part of the loaded backup are moved to the bin.',
    'datei.abgebrochen': 'Not saved. You did not choose a location.',
    'datei.appZuAlt': 'This version of the app cannot save a file yet. Please update HomeIQ.',
    'datei.gesichert': 'Saved: {name}',
    'datei.frage': 'The file holds {haushalte} households with {geraete} devices. Your current version will be replaced. Continue?',
    'datei.uebernommen': 'Taken over: {haushalte} households, {geraete} devices.',
    'menue.laden.hilfe': 'Fetch the state from Drive',
    'drive.jetztAnmelden': 'Sign in with Google',
    'start.titel': 'Welcome to HomeIQ',
    'start.frage': 'How would you like to start?',
    'start.frei': 'Start for free',
    'start.freiText': 'No sign-in. Your data stays on this device.',
    'start.google': 'Sign in with Google',
    'start.googleText': 'For HomeIQ Pro members: backs up to Google Drive automatically, keeps all your devices up to date and brings existing data to this device.',
    'start.spaeter': 'You can change this in the menu at any time.',
    'profehlt.titel': 'No HomeIQ Pro',
    'profehlt.text': 'HomeIQ Pro is not active for {konto}. Automatic backup to Google Drive is part of Pro.',
    'profehlt.ohneKonto': 'this account',
    'profehlt.bleibt': 'You can keep using the app for free. Your data stays on this device, and nothing is deleted from your Google Drive.',
    'profehlt.pro': 'See HomeIQ Pro',
    'profehlt.weiter': 'Continue for free',
    'offline.titel': 'Continue offline?',
    'offline.text': 'You are not signed in. You can still use HomeIQ. Your data then stays on this device only and is not backed up to Google Drive. AI features need you to be signed in. You can sign in at any time from the menu.',
    'offline.ja': 'Continue offline',
    'offline.nein': 'Sign in after all',
    'offline.erledigt': 'You are now working offline. Syncing with Google Drive is off.',
    'drive.wahl.titel': 'Which version counts?',
    'drive.wahl.was': 'This device and Drive hold different versions. Decide which one counts. The other is backed up first and can be restored.',
    'drive.wahl.lokal': 'Keep this version',
    'drive.wahl.fern': 'Load the version from Drive',
    'drive.wahl.zusammen': 'Merge both',
    'drive.wahl.umfang': '{geraete} devices · as of {stand}',
    'drive.wahl.neuer': 'newer',
    'drive.wahl.sicherung': 'Nothing is lost: the version that gives way is backed up.',
    'drive.anmeldungNoetig': 'Signing in with Google is required to switch this on.',
    'drive.wahl.leer': 'Contains no device - loading it would only delete.',
    'drive.wahl.offen': 'Sync stays off until you decide which version counts.',
    'drive.wahl.zurueckholen': 'Restore the overwritten version',
    'drive.zurueck.erfolg': 'Restored: {name}.',
    'drive.zurueck.keine': 'There is no backup.',
    'drive.sitzungAbgelaufen': 'Sync is on, but the sign-in as {konto} has expired.',
    'drive.leerAufDrive': 'Drive is still empty. Your version from here stays and will be uploaded.',
    'drive.titel': 'Google Drive',
    'drive.kurz': 'Drive',
    'drive.was': 'Keeps your data up to date across devices and backs it up to your Google Drive. The newer state wins. When you switch it on you are asked if the two sides differ.',
    'drive.automatisch': 'Sync automatically',
    'drive.jetzt': 'Back up now',
    'drive.zuletzt': 'Last synced: {zeit}',
    'drive.nochNie': 'Not synced yet.',
    'drive.erstAnmelden': 'Sign in from the menu, then syncing can start.',
    'drive.nichtEingerichtet': 'Drive is not set up in this environment. In the phone app syncing uses the device Google account; in the browser it needs a configured client id.',
    'drive.aus': 'Drive not connected',
    'drive.abgeschaltet': 'Sync off',
    'drive.aktuell': 'Drive up to date',
    'drive.wartet': 'Drive pending',
    'drive.laeuft': 'Drive transferring',
    'drive.fehler': 'Drive failed',
    'drive.pro': 'Part of HomeIQ Pro',
    'drive.proText': 'Backup to Google Drive and syncing between devices are part of HomeIQ Pro. Everything stays saved on this device. What is already in your Drive stays there, and you can still view your receipts.',
    'drive.schalter': 'Turn Drive sync on or off',
    'menue.anmelden': 'Sign in',
    'menue.anmelden.hilfe': 'Connect a Google account for syncing',
    'menue.kontoWechseln': 'Switch account',
    'menue.abmelden': 'Sign out',
    'menue.abmelden.hilfe': 'End access to Drive',
    'menue.sprache': 'Language',
    'menue.design': 'Appearance',
    'menue.design.hilfe': 'One design so far: Control room',
    'menue.werbung': 'Ad settings',
    'menue.werbung.hilfe': 'HomeIQ shows no ads yet',
    'menue.datenschutz': 'Privacy',
    'menue.nutzung': 'Terms of use',
    'menue.impressum': 'Legal notice',
    'menue.kontoLoeschen': 'Delete account',
    'menue.kontoLoeschen.hilfe': 'Remove all data on this device',

    'menue.nichtVerbunden': 'Drive is not set up in this build.',
    'menue.angemeldetAls': 'Signed in as {konto}',
    'menue.nichtAngemeldet': 'Not signed in',

    'ruecklauf.gespeichert': 'Saved.',
    'ruecklauf.geladen': 'Took the state from Drive.',
    'ruecklauf.abgemeldet': 'Signed out.',
    'ruecklauf.angemeldet': 'Signed in.',
    'ruecklauf.spracheGesetzt': 'Language set to {sprache}.',
    'ruecklauf.haushaltGewechselt': '{name} is now open.',
    'ruecklauf.haushaltAngelegt': '{name} added.',
    'ruecklauf.haushaltGeloescht': '{name} deleted.',
    'ruecklauf.fehler': 'That did not work: {grund}',

    'knopf.abbrechen': 'Cancel',
    'knopf.weiter': 'Continue',
    'knopf.zumGeraet': 'Open device',
    'knopf.geraet': 'Device',
    'knopf.geraetAnlegen': 'Add a device',

    'uebersicht.ruhe.lage': 'All clear',
    'uebersicht.ruhe.titel': 'Nothing pending.',
    'uebersicht.ruhe.text': 'No deadline missed, nothing due in the next 30 days.',
    'uebersicht.lage.ueberfaellig': 'Overdue · {rest}',
    'uebersicht.lage.faellig': 'Due {rest}',
    'uebersicht.bilanz.zuErledigen': 'to do',
    'uebersicht.bilanz.demnaechst': 'coming up',
    'uebersicht.bilanz.abgelaufen': 'expired',
    'uebersicht.geraete': 'Devices · {n}',
    'uebersicht.geraete.gefunden': 'Devices · {treffer} of {n}',
    'uebersicht.suche': 'Search device',
    'uebersicht.suche.nichts': 'No device by that name.',
    'uebersicht.suche.leeren': 'Clear search',
    'uebersicht.nochNichts': 'Nothing recorded yet',
    'uebersicht.proJahr': '{menge} / year',
    'uebersicht.alleLoeschen': 'Delete all devices',
    'uebersicht.alleLoeschen.frage': 'Really delete all {n} devices? That also removes every deadline, service and document attached to them. This cannot be undone.',
    'uebersicht.alleLoeschen.ja': 'Yes, delete all {n}',
    'uebersicht.alleLoeschen.fertig': '{n} devices deleted.',
    'uebersicht.alleLoeschen.belege': '{n} attached documents removed.',
    'loeschen.drive.abgeschaltet': 'Sync is switched off. This only deletes '
      + 'on this device - everything stays in Google Drive, and the next time '
      + 'you switch sync on it comes back from there. To delete for good, '
      + 'switch sync on first.',
    'loeschen.drive.anmeldung': 'You are not signed in to Google right now. '
      + 'This only deletes on this device - everything stays in Drive and '
      + 'comes back the next time you sign in. To delete for good, sign in '
      + 'first.',
    'loeschen.drive.fehler': 'Drive cannot be reached right now. This only '
      + 'deletes on this device; whether the deletion arrives there is '
      + 'settled once the connection is back.',
    'loeschen.drive.pro': 'Backup to Drive is part of HomeIQ Pro. This only '
      + 'deletes on this device – everything stays in Drive and comes back '
      + 'once syncing runs again. To delete it for good, remove it in '
      + 'Google Drive yourself.',
    'uebersicht.kontoLoeschen.frage': 'Really remove all data on this device? '
      + 'That covers every household with all devices, deadlines, documents and '
      + 'settings. The files in Google Drive stay where they are – remove those '
      + 'on the account deletion page. This cannot be undone.',
    'uebersicht.leer.titel': 'No device recorded yet',
    'uebersicht.leer.text': 'Add the first one: washing machine, boiler, laptop. HomeIQ keeps track of how long the warranty runs and when the next service is due.',
    'uebersicht.agenda.offen': 'To do',
    'uebersicht.agenda.anstehend': 'Coming up',
    'uebersicht.mehr.auf': 'Show everything',
    'uebersicht.mehr.zu': 'Show less',
    'uebersicht.stichtag': 'Reference date',
    'uebersicht.zurueck': 'Back to {name}',

    'zeit.heute': 'today',
    'zeit.seitTagen': '{n} days ago',
    'zeit.inTagen': 'in {n} days',
    'zeit.inMonaten': 'in {n} months',
    'zeit.inJahren': 'in {n} years',
    'zeit.unklar': 'unclear',
    'zeit.abgelaufen': 'expired',

    'fuss.haftung': 'All deadlines are guidance, not legal advice. What counts are your documents and the agreements you made.',
    'fehler.module': 'Modules missing'
  }
};

var AUSGANG = 'de';
var aktuelleSprache = AUSGANG;

/** Alle bekannten Sprachcodes. */
function codes() {
  return SPRACHEN.map(function (s) { return s.code; });
}

function kennt(code) {
  return codes().indexOf(String(code || '').toLowerCase()) !== -1;
}

/**
 * Macht aus dem, was ein Browser liefert, einen bekannten Code.
 * 'de-AT' wird zu 'de', 'en-US' zu 'en', alles andere zur
 * Ausgangssprache.
 */
function erkenne(roh) {
  var s = String(roh == null ? '' : roh).toLowerCase();
  var kurz = s.split(/[-_]/)[0];
  if (kennt(kurz)) return kurz;
  return AUSGANG;
}

function setze(code) {
  aktuelleSprache = kennt(code) ? String(code).toLowerCase() : AUSGANG;
  return aktuelleSprache;
}

function aktuell() {
  return aktuelleSprache;
}

function sprachInfo(code) {
  var c = kennt(code) ? String(code).toLowerCase() : aktuelleSprache;
  for (var i = 0; i < SPRACHEN.length; i++) {
    if (SPRACHEN[i].code === c) return SPRACHEN[i];
  }
  return SPRACHEN[0];
}

function hat(schluessel, code) {
  var c = kennt(code) ? String(code).toLowerCase() : aktuelleSprache;
  return !!(TEXTE[c] && Object.prototype.hasOwnProperty.call(TEXTE[c], schluessel));
}

/**
 * Setzt Platzhalter ein. Unbekannte Platzhalter bleiben stehen, damit
 * ein vergessener Wert im Text auffällt und nicht still verschwindet.
 */
function fuelle(vorlage, werte) {
  if (!werte) return vorlage;
  return String(vorlage).replace(/\{([a-zA-Z0-9_]+)\}/g, function (ganz, name) {
    return Object.prototype.hasOwnProperty.call(werte, name) ? String(werte[name]) : ganz;
  });
}

/** Der Übersetzer. Reihenfolge: gewählte Sprache, Deutsch, Schlüssel. */
function t(schluessel, werte) {
  var k = String(schluessel == null ? '' : schluessel);
  var tabelle = TEXTE[aktuelleSprache];
  if (tabelle && Object.prototype.hasOwnProperty.call(tabelle, k)) {
    return fuelle(tabelle[k], werte);
  }
  if (Object.prototype.hasOwnProperty.call(TEXTE[AUSGANG], k)) {
    return fuelle(TEXTE[AUSGANG][k], werte);
  }
  return k;
}

/** Welche Schlüssel fehlen in dieser Sprache? Für den Test. */
function fehlende(code) {
  var c = kennt(code) ? String(code).toLowerCase() : aktuelleSprache;
  var soll = Object.keys(TEXTE[AUSGANG]);
  var ist = TEXTE[c] || {};
  return soll.filter(function (k) {
    return !Object.prototype.hasOwnProperty.call(ist, k);
  });
}

/** Schlüssel, die es nur in einer Übersetzung gibt – meist Tippfehler. */
function ueberzaehlige(code) {
  var c = kennt(code) ? String(code).toLowerCase() : aktuelleSprache;
  var soll = Object.keys(TEXTE[AUSGANG]);
  return Object.keys(TEXTE[c] || {}).filter(function (k) {
    return soll.indexOf(k) === -1;
  });
}

/** Platzhalter müssen in allen Sprachen dieselben sein. */
function platzhalter(text) {
  var treffer = String(text).match(/\{[a-zA-Z0-9_]+\}/g) || [];
  return treffer.slice().sort();
}

var I18N = {
  SPRACHEN: SPRACHEN,
  TEXTE: TEXTE,
  AUSGANG: AUSGANG,
  codes: codes,
  kennt: kennt,
  erkenne: erkenne,
  setze: setze,
  aktuell: aktuell,
  sprachInfo: sprachInfo,
  hat: hat,
  t: t,
  fuelle: fuelle,
  fehlende: fehlende,
  ueberzaehlige: ueberzaehlige,
  platzhalter: platzhalter
};

if (typeof module !== 'undefined' && module.exports) module.exports = I18N;
if (typeof window !== 'undefined') window.I18N = I18N;

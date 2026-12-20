/**
 * "Novità" — every user-facing change, newest release first.
 * Add an entry here with every release (and bump APP_VERSION in db/backup.ts).
 * Text lives in data, not in components, so it can be translated later.
 */
export interface ChangelogSection {
  title: string
  items: string[]
}

export interface ChangelogEntry {
  version: string
  /** YYYY-MM-DD */
  date: string
  headline: string
  sections: ChangelogSection[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.3.0',
    date: '2026-12-20',
    headline: 'Scegli i colori dell’app: Lavanda, Menta, Pesca, Cielo o Notte (scuro)',
    sections: [
      {
        title: 'Temi colore',
        items: [
          'Nuova sezione Aspetto in Settings: scegli il tema guardando un’anteprima dal vivo di ogni palette.',
          'Cinque temi: Lavanda (quello di sempre), Menta, Pesca, Cielo e Notte, un tema scuro per lavorare di sera.',
          'Il tema resta salvato sul dispositivo, si applica subito all’avvio senza lampi di colore ed è incluso nel backup.',
          'Le urgenze restano riconoscibili in ogni tema: rosa per “in ritardo”, giallo per “scade oggi”, pesca per Rush.',
          'Template, anteprime ed export non cambiano colore: quello che consegni ai clienti resta identico.',
        ],
      },
      {
        title: 'Leggibilità',
        items: [
          'Tutti i temi rispettano il contrasto minimo WCAG AA per i testi. Per riuscirci il viola di Lavanda è appena più scuro.',
          'Etichette piccole, contatori nelle schede e badge sul colore principale sono più leggibili.',
        ],
      },
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-20',
    headline: 'Nuova struttura stile VGen e una Dashboard che risponde a “cosa devo fare adesso?”',
    sections: [
      {
        title: 'Navigazione',
        items: [
          'Barra laterale con icone e testo: Dashboard, Commissions, Clients, Catalog, Analysis, Toolbox e Settings in fondo.',
          'Sugli schermi larghi la barra mostra le etichette; su iPad e portatili diventa una colonna di icone con etichetta piccola; sul telefono resta la barra in basso.',
          'Ricerca globale in alto: commissioni (codice o cliente), clienti (nome, codice, Discord), asset (codice o nome) e servizi (nome o prefisso). Si usa anche da tastiera: frecce, Invio, Esc.',
          'Ora sempre visibile in alto (grande) con la data (piccola).',
          'Stato dello studio Open / Waitlist / Closed, scelto dalla tendina in alto. Per ora è un’indicazione salvata: servirà alla futura vista pubblica per i clienti.',
          'Menu dell’avatar con “Profilo e impostazioni” e “Novità”.',
          'Nuova sezione Novità (questa pagina) con tutti gli aggiornamenti; dopo ogni aggiornamento un avviso in Dashboard ti porta qui.',
        ],
      },
      {
        title: 'Dashboard',
        items: [
          'Titolo “Dashboard” con una sola riga di contatori: in ritardo, scadono oggi, Rush, in lavorazione, in attesa. Il puntino colorato appare solo quando c’è qualcosa di urgente.',
          '“Da fare” sostituisce Recent Orders e Upcoming Deadlines: le commissioni aperte in ordine di priorità, in ritardo → Rush → scadenza oggi/domani → altre scadenze → senza data. A parità di data vince il Rush.',
          'Calendario dei prossimi 7 giorni con i puntini delle scadenze (arancione per i Rush): tocca un giorno per vedere solo quelle scadenze.',
          'Queue compatta per servizio: slot occupati, Full, clienti in coda.',
          'Quando non c’è niente da fare basta una riga, non un blocco vuoto.',
        ],
      },
      {
        title: 'Analysis',
        items: [
          'Nuova pagina Analysis con tutta la Business Overview: periodo, incassi, completamento, clienti, servizio più venduto e grafici.',
          'Sistemata la legenda di Commission Performance che andava a capo male.',
        ],
      },
      {
        title: 'Correzioni di layout',
        items: [
          'Wizard New Commission: il riepilogo laterale non copre più il contenuto; gli step mostrano le etichette solo quando c’è spazio.',
          'Services: le righe vanno a capo su iPad invece di uscire dallo schermo.',
          'Dashboard sul telefono: niente più scorrimento laterale.',
        ],
      },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-19',
    headline: 'Checkyart Studio V2: commissioni con più servizi, prezzi completi, catalogo a servizi e Dashboard di controllo',
    sections: [
      {
        title: 'New Commission in 5 passi',
        items: [
          'Client → Services & Assets → Platforms → Details & Pricing → Review, con il riepilogo sempre visibile e salvataggio automatico.',
          'Nuovo cliente creabile al volo dentro la commissione.',
          'Carrello con più servizi insieme; lo stesso asset si può aggiungere più volte e il carrello non si svuota mai da solo.',
          'Schede YCH / CUSTOM, servizi nell’ordine che decidi tu, espressioni personalizzate con nome.',
          'Piattaforme proposte in base a cosa c’è nel carrello.',
          'Palette: HEX, selettore colore, contagocce dallo schermo (dove il browser lo permette), colore preso da un’immagine, salvataggio nel profilo del cliente e import in un altro ordine.',
        ],
      },
      {
        title: 'Prezzi e condizioni',
        items: [
          'Commercial (uso commerciale) +100%, modificabile in Settings.',
          'Privacy a scelta singola; NDA con fee fissa (100 € di default).',
          'Deadline con fuso orario, corretta anche con il cambio dell’ora legale.',
          'Rush: Standard, meno di una settimana (+50%), 1–3 giorni (+100%), calcolato su base + Commercial. Avviso se la deadline è vicina, senza cambiare nulla da solo.',
          'Prezzo finale manuale che non cancella il dettaglio del calcolo.',
          'Ogni ordine conserva i prezzi e le regole del momento in cui è stato creato.',
        ],
      },
      {
        title: 'Catalogo: Categoria → Servizio → Asset',
        items: [
          'Categorie YCH, CUSTOM e BADGES, gestibili.',
          'Pagina Services in stile VGen: copertina 16:9, stato Open / Closed / Draft, slot e coda, ordine trascinabile, menu Duplicate / Move / Archive / Delete.',
          'Pagina servizio con copertina e designs collegati, da cercare o creare lì.',
          'Asset in più servizi, archiviazione, sostituzione dell’immagine, caricamento multiplo.',
          'Immagini doppie riconosciute con la proposta “Usa e collega”.',
        ],
      },
      {
        title: 'Codici',
        items: [
          'Codice = prefisso del servizio + numero (YSU001, YSU002…).',
          'Cambiare il prefisso non cambia i codici già dati; un codice eliminato non viene mai riusato; due servizi attivi non possono avere lo stesso prefisso.',
          'Anteprima del prossimo codice mentre crei un asset.',
        ],
      },
      {
        title: 'Clienti',
        items: [
          'Nome o handle, link VGen / Twitch / Instagram, Discord, email, altri link e note.',
          'Scheda con storico commissioni e palette.',
          'Archivia o elimina; l’eliminazione con commissioni chiede conferma esplicita.',
        ],
      },
      {
        title: 'Dashboard e impostazioni',
        items: [
          'Ora locale e fuso, scadenze, coda per servizio e Business Overview con periodo e grafici.',
          'Settings: profilo, fuso orario, regole di prezzo, prefissi di default controllati.',
        ],
      },
      {
        title: 'Template, Slicer ed Export',
        items: ['Ordini misti emote + badge: ogni cella mantiene il suo tipo e l’export usa le dimensioni giuste per ciascuno.'],
      },
      {
        title: 'Dati e affidabilità',
        items: [
          'Aggiornamento automatico dei dati della 1.0 al primo avvio, senza cambiare i codici.',
          'I backup della 1.0 si possono ancora importare.',
          'Se una scheda vecchia rimasta aperta salva dati nel formato precedente, vengono convertiti alla riapertura.',
          'Una data rovinata non blocca più l’app; se una pagina si rompe il menu resta usabile.',
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-18',
    headline: 'Prima versione: lo studio per commissioni di emote e badge, offline su PC e iPad',
    sections: [
      {
        title: 'Lavoro',
        items: [
          'Commissioni, clienti e catalogo dei design.',
          'Template Generator: tavola PNG per Procreate con le coordinate delle celle.',
          'Auto-Slicer: riconosce le celle, ritaglia e centra i disegni su sfondo trasparente.',
          'Export & Packager: dimensioni per Twitch, Discord e YouTube, nomi automatici, ZIP.',
          'Preview Generator per mostrare il lavoro al cliente.',
        ],
      },
      {
        title: 'App',
        items: [
          'Funziona offline e si installa come app su PC e iPad.',
          'Aggiornamenti automatici con l’avviso “Nuova versione disponibile”.',
          'Backup completo (immagini incluse) da esportare e importare su un altro dispositivo.',
        ],
      },
    ],
  },
]

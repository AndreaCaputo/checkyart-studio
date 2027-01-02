/**
 * "What’s new" (Italian: "Novità") — every user-facing change, newest release first.
 * Add an entry here with every release (and bump APP_VERSION in db/backup.ts).
 * Text lives in data, not in components. Each entry is bilingual: write the Italian
 * text in `it` and the English translation in `en` (same number of sections and items,
 * same order). Product terms stay as in the app (Dashboard, Commissions, Clients,
 * Catalog, Analysis, Toolbox, Settings, Rush, Queue, YCH, Open/Waitlist/Closed).
 */
export interface ChangelogSection {
  title: string
  items: string[]
}

export interface ChangelogText {
  headline: string
  sections: ChangelogSection[]
}

export interface ChangelogEntry {
  version: string
  /** YYYY-MM-DD */
  date: string
  it: ChangelogText
  en: ChangelogText
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '3.12.0',
    date: '2027-01-02',
    it: {
      headline: 'Termini di servizio ed emote in chat sulla vetrina',
      sections: [
        { title: 'Studio', items: ['In Impostazioni → Profilo puoi scrivere i termini di servizio, divisi in sezioni.'] },
        { title: 'Sito clienti', items: ['Pagina con i termini di servizio: se li hai scritti, il cliente deve accettarli prima di inviare la richiesta.', '“Cosa succede dopo”: conferma, pagamento, bozza e consegna spiegati in breve.', 'Nei servizi di emote, anteprima in una chat chiara o scura. Le emote con sfondo trasparente rendono meglio.'] },
      ],
    },
    en: {
      headline: 'Terms of service and emotes in chat on the showcase',
      sections: [
        { title: 'Studio', items: ['In Settings → Profile you can write your terms of service, split into sections.'] },
        { title: 'Client site', items: ['Terms of service page: if you have written them, clients must accept them before sending a request.', '“What happens next”: confirmation, payment, sketch and delivery in short.', 'In emote services, a preview in a light or dark chat. Emotes with a transparent background look best.'] },
      ],
    },
  },
  {
    version: '3.11.0',
    date: '2027-01-02',
    it: {
      headline: 'Ricerca e pagina “Su di me” sulla vetrina',
      sections: [
        { title: 'Studio', items: ['In Impostazioni → Profilo puoi scrivere la pagina “Su di me”: sezioni con titolo e testo, da riordinare come vuoi, e un’immagine.'] },
        { title: 'Sito clienti', items: ['Ricerca in alto: trova lavori e servizi per nome, tag, categoria, design ed extra.', 'Nuova scheda “Su di me”: compare quando hai scritto e pubblicato qualcosa.'] },
      ],
    },
    en: {
      headline: 'Search and an “About me” page on the showcase',
      sections: [
        { title: 'Studio', items: ['In Settings → Profile you can write the “About me” page: sections with a title and text, in the order you like, and a picture.'] },
        { title: 'Client site', items: ['Search at the top: it finds works and services by name, tag, category, design and extra.', 'New “About me” tab: it appears once you have written and published something.'] },
      ],
    },
  },
  {
    version: '3.10.0',
    date: '2027-01-02',
    it: {
      headline: 'Un profilo tutto tuo sulla vetrina',
      sections: [
        {
          title: 'Studio',
          items: [
            'In Impostazioni → Profilo puoi caricare foto e banner, e scegliere quale parte del banner mostrare.',
            'Nuova email per i clienti: apre il pulsante accanto al nome, così non serve più scriverla nella bio.',
            'I link social si spostano trascinando i sei puntini.',
            'Puoi mostrare la tua ora ai clienti: di base è spenta.',
            'Nella pagina Vetrina c’è il link del sito da copiare.',
          ],
        },
        {
          title: 'Sito clienti',
          items: [
            'Banner in alto, profilo a lato, Portfolio e Servizi sotto il banner, e pagina più larga.',
            'Lo stato delle commissioni è più grande e sempre visibile su PC.',
            'I servizi sono in righe larghe, con copertina, prezzo e consegna.',
            'La lingua si cambia dalle impostazioni del sito.',
          ],
        },
      ],
    },
    en: {
      headline: 'A showcase profile of your own',
      sections: [
        {
          title: 'Studio',
          items: [
            'In Settings → Profile you can upload a photo and a banner, and choose which part of the banner to show.',
            'New email for clients: it powers the button next to your name, so it no longer has to be in the bio.',
            'Social links are moved by dragging the six dots.',
            'You can show clients your local time: it is off by default.',
            'The Showcase page has the site link ready to copy.',
          ],
        },
        {
          title: 'Client site',
          items: [
            'Banner on top, profile on the side, Portfolio and Services under the banner, and a wider page.',
            'The commission status is larger and always visible on a PC.',
            'Services are wide rows with cover, price and delivery.',
            'The language is changed from the site settings.',
          ],
        },
      ],
    },
  },
  {
    version: '3.9.0',
    date: '2026-12-31',
    it: {
      headline: 'Servizi più chiari nella vetrina',
      sections: [
        {
          title: 'Sito clienti',
          items: [
            'Nella pagina di un servizio ogni design mostra i propri extra e le modifiche gratuite, e si può scegliere con un tocco.',
            'L’elenco dei servizi mostra prezzo, consegna e il pulsante “Componi”, con una guida in tre passi.',
            'Sul telefono il prezzo e “Componi” restano sempre in basso.',
          ],
        },
      ],
    },
    en: {
      headline: 'Clearer services in the showcase',
      sections: [
        {
          title: 'Client site',
          items: [
            'On the page of a service each design shows its own add-ons and free changes, and can be chosen with a tap.',
            'The list of services shows price, delivery and the “Build yours” button, with a three-step guide.',
            'On phones the price and “Build yours” always stay at the bottom.',
          ],
        },
      ],
    },
  },
  {
    version: '3.8.0',
    date: '2026-12-31',
    it: {
      headline: 'I clienti compongono la loro commissione',
      sections: [
        {
          title: 'Sito clienti',
          items: [
            'Nuova pagina “Componi la tua commissione” in ogni servizio aperto o in lista d’attesa: il cliente sceglie design, extra, colori e licenza e vede la stima del prezzo.',
            'Alla fine si apre un’email per te già scritta; chi non usa la posta può copiare la richiesta e mandartela altrove.',
            'I design con un prezzo proprio ora lo mostrano: ripubblica la vetrina per aggiornarlo.',
            'Quando condividi il link del sito compare un’immagine con il tuo nome e i tuoi disegni.',
          ],
        },
      ],
    },
    en: {
      headline: 'Clients build their own commission',
      sections: [
        {
          title: 'Client site',
          items: [
            'New “Build your commission” page in every open or waitlist service: clients choose designs, add-ons, colors and license and see an estimated price.',
            'At the end an email to you opens, already written; those who do not use mail can copy the request and send it elsewhere.',
            'Designs with their own price now show it: publish the showcase again to update it.',
            'Sharing the link of the site now shows a picture with your name and your drawings.',
          ],
        },
      ],
    },
  },
  {
    version: '3.7.0',
    date: '2026-12-31',
    it: {
      headline: 'Temi e sezioni nella vetrina',
      sections: [
        {
          title: 'Sito clienti',
          items: [
            'Nuove impostazioni per chi visita il sito: può scegliere uno dei cinque temi dello studio e la lingua.',
            'Il portfolio mostra sempre le sezioni: “Tutti” e una per ogni etichetta che usi sui lavori.',
          ],
        },
      ],
    },
    en: {
      headline: 'Themes and sections in the showcase',
      sections: [
        {
          title: 'Client site',
          items: [
            'New settings for visitors: they can choose one of the five studio themes and the language.',
            'The portfolio always shows its sections: “All” and one for each tag you use on your works.',
          ],
        },
      ],
    },
  },
  {
    version: '3.6.0',
    date: '2026-12-31',
    it: {
      headline: 'La vetrina con lo stile dello studio',
      sections: [
        {
          title: 'Sito clienti',
          items: [
            'Nuovo aspetto: barra in alto, scheda di presentazione e schede bianche come nello studio, su telefono, tablet e computer.',
            'La pagina di ogni servizio ha un riepilogo con prezzo, posti, consegna e un pulsante per contattarti.',
            'L’email della bio compare anche tra i contatti nella pagina dei servizi.',
            'Chi ha il sito aperto vede un avviso per ricaricare quando pubblichi qualcosa di nuovo.',
          ],
        },
      ],
    },
    en: {
      headline: 'The showcase in the studio style',
      sections: [
        {
          title: 'Client site',
          items: [
            'New look: top bar, introduction card and white cards as in the studio, on phones, tablets and computers.',
            'Every service page has a summary with price, slots, delivery and a button to contact you.',
            'The email address in your bio also appears among the contacts on the service pages.',
            'Visitors with the site open see a notice to reload when you publish something new.',
          ],
        },
      ],
    },
  },
  {
    version: '3.5.1',
    date: '2026-12-31',
    it: {
      headline: 'Email cliccabile nella vetrina',
      sections: [
        {
          title: 'Sito clienti',
          items: ['Se scrivi un’email nella bio, i clienti possono toccarla per scriverti.'],
        },
      ],
    },
    en: {
      headline: 'Tap-to-write email in the showcase',
      sections: [
        {
          title: 'Client site',
          items: ['If you put an email address in your bio, clients can tap it to write to you.'],
        },
      ],
    },
  },
  {
    version: '3.5.0',
    date: '2026-12-31',
    it: {
      headline: 'La vetrina per i clienti',
      sections: [
        {
          title: 'Sito clienti',
          items: [
            'Nuova sezione per preparare il sito dei clienti: scegli i servizi da mostrare insieme ai lavori visibili del portfolio.',
            'Su ogni immagine pubblicata la tua firma si ripete in diagonale. Scegli tu testo e intensità; gli originali non cambiano.',
            '“Vedi come cliente” mostra il sito com’è prima di pubblicarlo, in italiano e in inglese.',
            '“Pubblica vetrina” invia tutto a GitHub, dopo averlo collegato. Clienti, commissioni e note non escono mai dallo studio.',
          ],
        },
      ],
    },
    en: {
      headline: 'The showcase for clients',
      sections: [
        {
          title: 'Client site',
          items: [
            'A new section to prepare the site for your clients: choose the services to show next to the visible works of your portfolio.',
            'Your signature repeats diagonally over every published image. You choose text and strength; the originals do not change.',
            '“View as client” shows the site as it is before you publish it, in Italian and English.',
            '“Publish showcase” sends everything to GitHub, once connected. Clients, commissions and notes never leave the studio.',
          ],
        },
      ],
    },
  },
  {
    version: '3.4.1',
    date: '2026-12-31',
    it: {
      headline: 'Lista commissioni più pulita',
      sections: [{ title: 'Commissioni', items: ['Tolte le colonne Asset e Piattaforme dalla lista: le trovi aprendo la commissione.'] }],
    },
    en: {
      headline: 'A cleaner commissions list',
      sections: [{ title: 'Commissions', items: ['The Assets and Platforms columns are gone from the list: open the commission to see them.'] }],
    },
  },
  {
    version: '3.4.0',
    date: '2026-12-31',
    it: {
      headline: 'Impostazioni in ordine e servizi più comodi',
      sections: [
        {
          title: 'Impostazioni',
          items: [
            'Cinque categorie in alto: Profilo, Aspetto, Prezzi e codici, Export e template, Dati e backup. Restano visibili mentre scorri.',
            'Un solo pulsante “Salva modifiche”, che compare in basso quando cambi qualcosa.',
            'I riquadri si aprono con la freccia e, da chiusi, mostrano un riepilogo.',
            'Card con l’anteprima del tuo profilo.',
            'Formati di esportazione: un pulsante per piattaforma apre i suoi campi.',
            'Gli asset normali senza servizio usano il prefisso A (A001). I codici esistenti non cambiano; se avevi già salvato i tuoi prefissi, restano quelli.',
          ],
        },
        {
          title: 'Servizi',
          items: [
            'I pulsanti Slots e Timer aprono e chiudono il riquadro senza cancellare quello che hai scritto. Per tornare a illimitati o togliere il timer c’è un comando dedicato.',
            'Inizio e fine del timer: la data sopra, l’orario sotto.',
            'Dopo il salvataggio resti nella pagina del servizio.',
            'Le sezioni del servizio restano in alto mentre scorri.',
          ],
        },
        {
          title: 'Menu e commissioni',
          items: ['Menu laterale diviso in Lavoro, Vetrina e Studio.', 'Nella lista delle commissioni lo stato è a sinistra e il codice non c’è più: lo trovi aprendo la commissione, e la ricerca per codice funziona ancora.', 'Sotto il nome del cliente ci sono i servizi richiesti.'],
        },
      ],
    },
    en: {
      headline: 'Tidier settings and easier services',
      sections: [
        {
          title: 'Settings',
          items: [
            'Five categories at the top: Profile, Look, Prices & codes, Export & templates, Data & backup. They stay visible while you scroll.',
            'A single “Save changes” button, shown at the bottom when you change something.',
            'Cards open with their arrow and show a summary when closed.',
            'A card with a preview of your profile.',
            'Export formats: one button per platform opens its fields.',
            'Regular assets without a service use the prefix A (A001). Existing codes do not change; if you had already saved your own prefixes, they stay.',
          ],
        },
        {
          title: 'Services',
          items: [
            'The Slots and Timer buttons open and close their panel without clearing what you typed. Going back to unlimited or removing the timer has its own command.',
            'Timer start and end: the date above, the time below.',
            'After saving you stay on the service page.',
            'The service sections stay at the top while you scroll.',
          ],
        },
        {
          title: 'Menu and commissions',
          items: ['Side menu split into Work, Showcase and Studio.', 'In the commissions list the status is on the left and the code is gone: open the commission to see it, and searching by code still works.', 'The requested services are under the client name.'],
        },
      ],
    },
  },
  {
    version: '3.3.1',
    date: '2026-12-29',
    it: {
      headline: 'Un logo più curato',
      sections: [{ title: 'Aspetto', items: ['Nuova scritta Checkyart Studio in alto a sinistra: “art” è in corsivo e prende il colore del tema.'] }],
    },
    en: {
      headline: 'A nicer logo',
      sections: [{ title: 'Look', items: ['New Checkyart Studio lettering at the top left: “art” is in italics and takes the theme colour.'] }],
    },
  },
  {
    version: '3.3.0',
    date: '2026-12-29',
    it: {
      headline: 'Arriva il Portfolio',
      sections: [
        {
          title: 'Portfolio',
          items: [
            'Nuova sezione per raccogliere i tuoi disegni: ne carichi anche tanti insieme o li copi dal catalogo.',
            'Titolo, descrizione, tag e data per ogni lavoro, con filtro per tag e ordine a tua scelta.',
            'Decidi quali lavori sono visibili ai clienti e quali restano solo tuoi.',
            '“Vedi come cliente” mostra un’anteprima della futura pagina cliente. Per ora la vedi solo tu.',
            'Il portfolio è incluso nel backup. Salva copie per lo schermo: tieni sempre i file originali.',
          ],
        },
      ],
    },
    en: {
      headline: 'Say hello to the Portfolio',
      sections: [
        {
          title: 'Portfolio',
          items: [
            'A new section to collect your artwork: upload many at once or copy them from the catalog.',
            'Title, description, tags and date for each work, with a tag filter and the order you choose.',
            'Decide which works clients can see and which stay yours only.',
            '“View as client” shows a preview of the future client page. For now only you can see it.',
            'The portfolio is included in the backup. It saves copies for the screen: always keep your original files.',
          ],
        },
      ],
    },
  },
  {
    version: '3.2.0',
    date: '2026-12-24',
    it: {
      headline: 'Servizi più rapidi da compilare, slot su misura e timer',
      sections: [
        {
          title: 'Servizi',
          items: [
            'Add-ons, Customizables, Deliverables e sconti si chiudono quando clicchi fuori: resta l’elenco di quello che hai compilato.',
            'Slot: scegli se si occupano con la richiesta, quando accetti la commissione o quando il cliente paga.',
            'Timer: il servizio apre e chiude da solo nel giorno e all’ora che scegli, con lo status che preferisci. Se cambi lo status a mano dalla lista, il timer viene rimosso.',
            'Details riordinati: tipo di servizio Custom o YCH, tempi di consegna e revisioni insieme al prezzo. Le note stanno sotto i titoli.',
            'Add-ons anche in percentuale sul prezzo base.',
            'Licenze: interruttore per il costo extra, in percentuale o fisso in euro.',
            'Deliverables: aggiungi i design direttamente dal catalogo.',
          ],
        },
        {
          title: 'Commissioni',
          items: ['Le personalizzazioni sono un elenco compatto: ne tocchi una, scrivi i dettagli e, cliccando fuori, torni all’elenco con il riepilogo.'],
        },
      ],
    },
    en: {
      headline: 'Services are quicker to fill in, with flexible slots and timers',
      sections: [
        {
          title: 'Services',
          items: [
            'Add-ons, Customizables, Deliverables and discounts close when you click outside, leaving the list of what you filled in.',
            'Slots: choose whether they are taken by the request, when you accept the commission or when the client pays.',
            'Timer: the service opens and closes by itself on the day and time you choose, with the status you prefer. Changing the status by hand from the list removes the timer.',
            'Tidier Details: Custom or YCH service type, with delivery time and revisions next to the price. Notes sit under the titles.',
            'Add-ons can also be a percentage of the base price.',
            'Licenses: a switch for the extra cost, as a percentage or a fixed amount in euros.',
            'Deliverables: add designs straight from the catalog.',
          ],
        },
        {
          title: 'Commissions',
          items: ['Customizations are a compact list: tap one, write the details, then click outside to return to the list with a summary.'],
        },
      ],
    },
  },
  {
    version: '3.1.0',
    date: '2026-12-23',
    it: {
      headline: 'Pagamenti, fasi di lavoro, messaggi pronti e promemoria backup',
      sections: [
        {
          title: 'Commissioni',
          items: [
            'Pagamenti: registri acconti e saldo, vedi quanto manca e filtri le commissioni “Da incassare”. Quelle ancora aperte partono come “Non pagata”: registra gli acconti già ricevuti. Quelle già concluse restano “non registrate”.',
            'Fasi Sketch, Color e Final, con il conteggio delle revisioni usate e un avviso quando superano quelle incluse.',
            'Messaggi pronti per il cliente in italiano o inglese: riepilogo, bozza pronta, pagamento e consegna. Li modifichi prima di copiarli.',
            'Se il cliente ha già una palette, la riusi nella nuova commissione con un tocco.',
          ],
        },
        {
          title: 'Backup',
          items: ['La Dashboard ti avvisa se hai modifiche non salvate in un backup da più di 7 giorni. In Settings vedi la data dell’ultimo.'],
        },
        {
          title: 'Toolbox',
          items: [
            'Illustrations, Twitch assets e Other si esportano nelle proporzioni e nella risoluzione originali, non più nelle misure delle emote.',
          ],
        },
        {
          title: 'Catalog e Analysis',
          items: [
            'In ogni servizio puoi indicare quante revisioni sono incluse.',
            'Analysis mostra quanto hai incassato nel periodo e quanto resta da incassare.',
          ],
        },
      ],
    },
    en: {
      headline: 'Payments, work phases, ready-made messages and a backup reminder',
      sections: [
        {
          title: 'Commissions',
          items: [
            'Payments: record deposits and balance, see what is left and filter the commissions “To collect”. Commissions still open start as “Unpaid”: record the deposits you already received. Those already finished stay “not recorded”.',
            'Sketch, Color and Final phases, with a count of the revisions used and a warning when they exceed the included ones.',
            'Ready-made messages for the client in Italian or English: recap, draft ready, payment and delivery. Edit them before copying.',
            'If the client already has a palette, reuse it in the new commission with one tap.',
          ],
        },
        {
          title: 'Backup',
          items: ['The Dashboard warns you when changes have been missing from a backup for more than 7 days. Settings shows the date of the last one.'],
        },
        {
          title: 'Toolbox',
          items: [
            'Illustrations, Twitch assets and Other are exported with their original proportions and resolution, no longer at emote sizes.',
          ],
        },
        {
          title: 'Catalog and Analysis',
          items: [
            'Each service can state how many revisions are included.',
            'Analysis shows how much you collected in the period and how much is still to collect.',
          ],
        },
      ],
    },
  },
  {
    version: '3.0.1',
    date: '2026-12-23',
    it: {
      headline: 'Palette dei clienti visibili nella lista',
      sections: [
        {
          title: 'Clients',
          items: [
            'Ogni cliente mostra nella lista la palette della sua commissione più recente, o quella salvata per lui.',
            'Più spazio tra il numero e la parola “ordini”.',
          ],
        },
      ],
    },
    en: {
      headline: 'Client palettes visible in the list',
      sections: [
        {
          title: 'Clients',
          items: [
            'Each client in the list shows the palette of their latest commission, or the one saved for them.',
            'More space between the number and the word “orders”.',
          ],
        },
      ],
    },
  },
  {
    version: '3.0.0',
    date: '2026-12-22',
    it: {
      headline: 'Servizi completi in stile VGen, collegati a commissioni, template e consegna',
      sections: [
        {
          title: 'Catalog',
          items: [
            'Clicca sulla riga di un servizio per aprirlo: il tasto Edit non c’è più.',
            'La lista mostra il prezzo base come “From €10.00” e il nuovo stato Waitlist.',
            'Un servizio usato da commissioni non completate non si può eliminare: puoi archiviarlo, e le commissioni restano intatte.',
          ],
        },
        {
          title: 'Nuovo editor dei servizi',
          items: [
            'Schermata ampia a due colonne: a sinistra il servizio in 6 passi, a destra folder, stato, slot e tempi di consegna.',
            'Slot automatici: quando sono tutti occupati il servizio passa da solo a Waitlist o Closed, e torna Open quando completi una commissione.',
            'Nuovi tipi di asset: Illustrations, Twitch assets e Other.',
            'Bundle e sconti quantità, con il prezzo calcolato per ogni numero di asset.',
            '“Add new asset inline” ora chiede immagine e nome, e collega davvero l’asset.',
          ],
        },
        {
          title: 'Add-ons, Customizables, Deliverables e licenze',
          items: [
            'Add-ons a pagamento e Customizables gratuite si gestiscono toccando le icone dei design.',
            'Deliverables: gruppi di file già pronti (es. FREE Badges), gratis o a pagamento, scaricabili come ZIP.',
            'Licenze Personal, Commercial Content e Commercial Merchandising, da attivare per servizio con il loro sovrapprezzo.',
          ],
        },
        {
          title: 'Commissioni e Toolbox',
          items: [
            'Nel passo 2 inserisci quello che il cliente ha scelto: add-ons e personalizzazioni per ogni asset, e i pacchetti da allegare.',
            'Prezzo dettagliato per sconti, add-ons, pacchetti e licenze. Le commissioni già salvate mantengono lo stesso totale.',
            'Il template per iPad riporta le scelte del cliente sopra ogni cella.',
            'Lo ZIP di consegna include i pacchetti scelti, nella cartella Extras.',
          ],
        },
      ],
    },
    en: {
      headline: 'Complete VGen-style services, connected to commissions, templates and delivery',
      sections: [
        {
          title: 'Catalog',
          items: [
            'Click a service row to open it: the Edit button is gone.',
            'The list shows the base price as “From €10.00” and the new Waitlist status.',
            'A service used by unfinished commissions cannot be deleted: you can archive it, and the commissions stay as they are.',
          ],
        },
        {
          title: 'New service editor',
          items: [
            'Wide two-column screen: the service in 6 steps on the left; folder, status, slots and delivery time on the right.',
            'Automatic slots: when all are taken the service becomes Waitlist or Closed by itself, and goes back to Open when you complete a commission.',
            'New asset types: Illustrations, Twitch assets and Other.',
            'Bundles and quantity discounts, with the price worked out for each number of assets.',
            '“Add new asset inline” now asks for image and name, and really links the asset.',
          ],
        },
        {
          title: 'Add-ons, Customizables, Deliverables and licenses',
          items: [
            'Paid Add-ons and free Customizables are managed by tapping the design icons.',
            'Deliverables: groups of ready files (e.g. FREE Badges), free or paid, downloadable as a ZIP.',
            'Personal, Commercial Content and Commercial Merchandising licenses, switched on per service with their surcharge.',
          ],
        },
        {
          title: 'Commissions and Toolbox',
          items: [
            'In step 2 you enter what the client chose: add-ons and customizations for each asset, and the packages to attach.',
            'Detailed price for discounts, add-ons, packages and licenses. Saved commissions keep the same total.',
            'The iPad template prints the client’s choices above each cell.',
            'The delivery ZIP includes the chosen packages, in the Extras folder.',
          ],
        },
      ],
    },
  },
  {
    version: '2.5.0',
    date: '2026-12-20',
    it: {
      headline: 'Recap più leggibile con le foto degli asset e passi della commissione riordinati',
      sections: [
        {
          title: 'Order recap',
          items: [
            'Ogni asset nel recap mostra la sua immagine accanto a nome e codice.',
            'Etichetta a sinistra e informazioni a destra, una riga per voce, con la matita per modificare.',
          ],
        },
        {
          title: 'New Commission',
          items: [
            'Il passo 4 contiene solo i Details: palette, reference e note.',
            'Il passo 5 è Terms & Pricing (deadline, Rush, Commercial, privacy, prezzo) con la Review in fondo per salvare.',
            'Nel passo 1 il tasto “Torna alle commissioni” riporta alla lista.',
          ],
        },
      ],
    },
    en: {
      headline: 'A more readable recap with asset pictures, and reordered commission steps',
      sections: [
        {
          title: 'Order recap',
          items: [
            'Each asset in the recap shows its image next to its name and code.',
            'Label on the left and details on the right, one row per item, with a pencil to edit.',
          ],
        },
        {
          title: 'New Commission',
          items: [
            'Step 4 holds only the Details: palette, references and notes.',
            'Step 5 is Terms & Pricing (deadline, Rush, Commercial, privacy, price) with the Review at the bottom to save.',
            'On step 1 the “Back to commissions” button returns to the list.',
          ],
        },
      ],
    },
  },
  {
    version: '2.4.0',
    date: '2026-12-20',
    it: {
      headline: 'Commissioni in tabella, stato dei servizi a tendina e prefissi che aggiornano i codici',
      sections: [
        {
          title: 'Commissioni',
          items: [
            'La lista commissioni è una tabella: codice, cliente, servizi, asset, piattaforme, totale, scadenza e stato, ognuno nella sua colonna.',
            'Clicca su Codice, Cliente, Totale o Scadenza per ordinare la tabella; le commissioni senza scadenza restano in fondo.',
            'Su iPad la tabella mostra le colonne principali; sul telefono ogni commissione è una riga compatta.',
          ],
        },
        {
          title: 'Catalogo',
          items: [
            'Lo stato di ogni servizio (Open, Closed, Draft) si sceglie da un menu a tendina colorato.',
            'I sei puntini per spostare un servizio in alto o in basso sono ora a destra della riga.',
          ],
        },
        {
          title: 'Prefissi e codici',
          items: [
            'Cambiando il prefisso di un servizio, i codici dei suoi asset si aggiornano mantenendo il numero (YSU001 → YCH001). Prima di salvare vedi quali codici cambiano e confermi.',
            'Gli asset collegati che hanno il prefisso di un altro servizio non cambiano.',
            'Se un codice nuovo è già usato da un altro asset, il salvataggio viene bloccato e non cambia nulla.',
            'Commissioni, template ed export già fatti mantengono i codici di prima.',
          ],
        },
      ],
    },
    en: {
      headline: 'Commissions as a table, service status as a dropdown and prefixes that update codes',
      sections: [
        {
          title: 'Commissions',
          items: [
            'The commissions list is a table: code, client, services, assets, platforms, total, deadline and status, each in its own column.',
            'Click Code, Client, Total or Deadline to sort the table; commissions with no deadline stay at the bottom.',
            'On iPad the table shows the main columns; on the phone each commission is a compact row.',
          ],
        },
        {
          title: 'Catalog',
          items: [
            'Each service’s status (Open, Closed, Draft) is picked from a colored dropdown.',
            'The six dots to move a service up or down are now on the right of the row.',
          ],
        },
        {
          title: 'Prefixes and codes',
          items: [
            'Changing a service’s prefix now updates its asset codes, keeping the number (YSU001 → YCH001). Before saving you see which codes change and confirm.',
            'Linked assets that carry another service’s prefix don’t change.',
            'If a new code is already used by another asset, the save is blocked and nothing changes.',
            'Existing commissions, templates and exports keep their old codes.',
          ],
        },
      ],
    },
  },
  {
    version: '2.3.0',
    date: '2026-12-20',
    it: {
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
    en: {
      headline: 'Choose the app’s colors: Lavender, Mint, Peach, Sky or Night (dark)',
      sections: [
        {
          title: 'Color themes',
          items: [
            'New Appearance section in Settings: pick a theme from a live preview of each palette.',
            'Five themes: Lavender (the usual one), Mint, Peach, Sky and Night, a dark theme for working in the evening.',
            'The theme is saved on the device, applied at startup with no color flash, and included in the backup.',
            'Urgency stays recognizable in every theme: rose for “overdue”, yellow for “due today”, peach for Rush.',
            'Templates, previews and exports never change color: what you deliver to clients stays identical.',
          ],
        },
        {
          title: 'Readability',
          items: [
            'Every theme meets the WCAG AA minimum contrast for text. To get there, Lavender’s purple is slightly darker.',
            'Small labels, tab counters and badges on the main color are easier to read.',
          ],
        },
      ],
    },
  },
  {
    version: '2.2.0',
    date: '2026-12-20',
    it: {
      headline: 'L’app parla anche inglese: scegli la lingua in Settings',
      sections: [
        {
          title: 'Lingua',
          items: [
            'Nuova sezione Settings → Lingua: Italiano (predefinito) o English. Il cambio è immediato, senza ricaricare la pagina.',
            'Tutti i testi dell’app sono tradotti: menu, Dashboard, Analysis, commissioni, clienti, catalogo, Toolbox, avvisi ed errori. Anche questa pagina Novità.',
            'Date, numeri e prezzi seguono la lingua scelta (formato italiano o britannico); la valuta resta l’euro.',
            'Quello che scrivi tu (nomi, note), i codici di ordini e asset e i nomi delle piattaforme non vengono mai tradotti.',
          ],
        },
      ],
    },
    en: {
      headline: 'The app now speaks English too: pick the language in Settings',
      sections: [
        {
          title: 'Language',
          items: [
            'New Settings → Language section: Italiano (default) or English. The switch is instant, with no page reload.',
            'Every text in the app is translated: menus, Dashboard, Analysis, commissions, clients, catalog, Toolbox, notices and errors. This What’s new page too.',
            'Dates, numbers and prices follow the chosen language (Italian or British format); the currency stays the euro.',
            'What you type (names, notes), order and asset codes and platform names are never translated.',
          ],
        },
      ],
    },
  },
  {
    version: '2.1.0',
    date: '2026-12-20',
    it: {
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
    en: {
      headline: 'VGen-style layout and a Dashboard that answers “what do I do now?”',
      sections: [
        {
          title: 'Navigation',
          items: [
            'Sidebar with icons and text: Dashboard, Commissions, Clients, Catalog, Analysis, Toolbox and Settings at the bottom.',
            'On wide screens the sidebar shows labels; on iPad and laptops it becomes a column of icons with small labels; on phones the bottom bar stays.',
            'Global search at the top: commissions (code or client), clients (name, code, Discord), assets (code or name) and services (name or prefix). Also works from the keyboard: arrows, Enter, Esc.',
            'Time always visible at the top (large), with the date (small).',
            'Studio status Open / Waitlist / Closed, chosen from the dropdown at the top. For now it is a saved indication: it will serve the future public view for clients.',
            'Avatar menu with “Profile and settings” and “What’s new”.',
            'New What’s new section (this page) with all updates; after each update, a notice on the Dashboard takes you here.',
          ],
        },
        {
          title: 'Dashboard',
          items: [
            '“Dashboard” title with a single row of counters: overdue, due today, Rush, in progress, waiting. The coloured dot appears only when something is urgent.',
            '“To do” replaces Recent Orders and Upcoming Deadlines: open commissions in priority order: overdue → Rush → due today/tomorrow → other deadlines → no date. When dates tie, Rush comes first.',
            'Calendar of the next 7 days with deadline dots (orange for Rush): tap a day to see only those deadlines.',
            'Compact Queue per service: occupied slots, Full, clients waiting.',
            'When there is nothing to do, a single line is shown instead of an empty block.',
          ],
        },
        {
          title: 'Analysis',
          items: [
            'New Analysis page with the whole Business Overview: period, earnings, completion, clients, best-selling service and charts.',
            'Fixed the Commission Performance legend, which wrapped badly.',
          ],
        },
        {
          title: 'Layout fixes',
          items: [
            'New Commission wizard: the side summary no longer covers the content; steps show labels only when there is room.',
            'Services: rows wrap on iPad instead of running off the screen.',
            'Dashboard on phones: no more sideways scrolling.',
          ],
        },
      ],
    },
  },
  {
    version: '2.0.0',
    date: '2026-12-19',
    it: {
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
    en: {
      headline: 'Checkyart Studio V2: commissions with several services, full pricing, a service-based catalog and a control Dashboard',
      sections: [
        {
          title: 'New Commission in 5 steps',
          items: [
            'Client → Services & Assets → Platforms → Details & Pricing → Review, with the summary always visible and automatic saving.',
            'New client can be created on the fly within a commission.',
            'Basket with several services together; the same asset can be added more than once, and the basket never empties on its own.',
            'YCH / CUSTOM tabs, services in the order you decide, custom named expressions.',
            'Platforms suggested based on what is in the basket.',
            'Palette: HEX, colour picker, eyedropper from the screen (where the browser allows it), colour taken from an image, saved to the client’s profile and importable into another order.',
          ],
        },
        {
          title: 'Pricing and terms',
          items: [
            'Commercial (commercial use) +100%, editable in Settings.',
            'Privacy as a single choice; NDA with a fixed fee (€100 by default).',
            'Deadlines with time zone, correct even when daylight saving time changes.',
            'Rush: Standard, less than a week (+50%), 1–3 days (+100%), calculated on base + Commercial. A warning appears if the deadline is close, without changing anything on its own.',
            'Manual final price that does not erase the pricing breakdown.',
            'Each order keeps the prices and rules in force when it was created.',
          ],
        },
        {
          title: 'Catalog: Category → Service → Asset',
          items: [
            'YCH, CUSTOM and BADGES categories, manageable.',
            'Services page in VGen style: 16:9 cover, Open / Closed / Draft status, slots and queue, drag-to-reorder, Duplicate / Move / Archive / Delete menu.',
            'Service page with cover and linked designs, to search for or create there.',
            'Assets in several services, archiving, image replacement, multiple upload.',
            'Duplicate images recognised, with the “Use and link” suggestion.',
          ],
        },
        {
          title: 'Codes',
          items: [
            'Code = service prefix + number (YSU001, YSU002…).',
            'Changing the prefix does not change codes already given; a deleted code is never reused; two active services cannot share the same prefix.',
            'Preview of the next code while you create an asset.',
          ],
        },
        {
          title: 'Clients',
          items: [
            'Name or handle, VGen / Twitch / Instagram links, Discord, email, other links and notes.',
            'Profile with commission history and palette.',
            'Archive or delete; deleting a client who has commissions asks for explicit confirmation.',
          ],
        },
        {
          title: 'Dashboard and settings',
          items: [
            'Local time and time zone, deadlines, queue per service and Business Overview with period and charts.',
            'Settings: profile, time zone, pricing rules, controlled default prefixes.',
          ],
        },
        {
          title: 'Template, Slicer and Export',
          items: ['Mixed emote + badge orders: each cell keeps its type, and the export uses the right sizes for each.'],
        },
        {
          title: 'Data and reliability',
          items: [
            'Automatic update of 1.0 data on first launch, without changing codes.',
            '1.0 backups can still be imported.',
            'If an old tab left open saves data in the previous format, it is converted when reopened.',
            'A corrupted date no longer blocks the app; if a page breaks, the menu stays usable.',
          ],
        },
      ],
    },
  },
  {
    version: '1.0.0',
    date: '2026-12-18',
    it: {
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
    en: {
      headline: 'First version: the studio for emote and badge commissions, offline on PC and iPad',
      sections: [
        {
          title: 'Work',
          items: [
            'Commissions, clients and the design catalog.',
            'Template Generator: PNG sheet for Procreate with the cell coordinates.',
            'Auto-Slicer: recognises the cells, crops and centres the drawings on a transparent background.',
            'Export & Packager: sizes for Twitch, Discord and YouTube, automatic names, ZIP.',
            'Preview Generator to show the work to the client.',
          ],
        },
        {
          title: 'App',
          items: [
            'Works offline and installs as an app on PC and iPad.',
            'Automatic updates with the “New version available” notice.',
            'Full backup (images included) to export and import on another device.',
          ],
        },
      ],
    },
  },
]

# Checkyart Studio — Architettura

Fase 1 (Artist Workspace): PWA offline-first, nessun account, nessun backend.

## Stack

| Area | Scelta | Perché |
|---|---|---|
| Build | Vite 8 + TypeScript | build veloce, PWA plugin maturo |
| UI | React 19 + Tailwind CSS 4 | componenti riutilizzabili, design token in CSS (`@theme`) |
| Routing | react-router 7 (HashRouter) | funziona offline e da qualsiasi path statico senza rewrite server |
| Database | IndexedDB via Dexie 4 + `dexie-react-hooks` | query reattive (`useLiveQuery`), transazioni, Blob nativi |
| Immagini | Canvas API (+ OffscreenCanvas in Worker dove disponibile) | elaborazione 100% client-side |
| Archivi | JSZip | pacchetti di export |
| PWA | vite-plugin-pwa (Workbox, precache di tutti gli asset) | installabile e offline |
| Font | `@fontsource-variable/*` self-hosted | niente CDN → funzionano offline |
| Test | Vitest + fake-indexeddb | test di DB, backup e logiche pure |

## Principi sui dati

- **Chiave primaria = UUID** (`crypto.randomUUID()`) per ogni record. Pronta per una futura sincronizzazione (Fase 2) senza collisioni tra dispositivi.
- **Codice leggibile separato** (`CLT-001`, `YSU001`, `ORD-0001`, `TPL-0001`) in campo indicizzato univoco. Generato da tabella `counters` dentro una transazione `rw` (niente duplicati da doppio click). Prefissi configurabili in Settings.
- **Ogni record** ha `schemaVersion`, `createdAt`, `updatedAt` (ISO string).
- **Binari solo nella tabella `files`** (Blob + mime + dimensioni), referenziati per ID. Le liste non caricano mai immagini inline.
- **Archiviazione ≠ cancellazione**: clienti, asset e ordini hanno stato/flag `archived`; lo storico resta.

## Entità (tabelle Dexie, schema v3 — app 2.0)

Gerarchia del catalogo: **categoria → servizio (collezione) → asset**. Un asset può stare in più servizi.

| Tabella | Contenuto principale |
|---|---|
| `categories` | id, name (YCH, CUSTOM, BADGES…), kind (`ych` \| `custom` → switch del wizard), sortOrder, archived |
| `services` | id, code (SRV-001), categoryId, name, description, price? (per asset), assetType (`emote` \| `badge`), **prefix** (codici asset, es. YSU), catalogItemIds[] ordinati, coverFileId?, status (`open` \| `closed` \| `draft` \| `archived`), sortOrder, slots? |
| `catalogItems` | id, **code stabile** (YSU001), assetType, name, description, notes, price? (override opzionale), tags[], status, imageFileId? |
| `clients` | id, code, **name** (nome/handle), links { vgen?, twitch?, instagram?, other[] }, discord?, email?, notes, archived |
| `orders` | id, code, clientId, status, **items[] = carrello** (ogni riga: serviceId, serviceName, assetType, kind, **unitPrice** snapshot, code, name, tier?), platforms[], palette[], referenceFileIds[], notes, deadline? { date, tz }, rush, commercial, privacy { option, notes }, **pricingRules** (snapshot), priceOverride?, totalPrice (totale finale), statusHistory[], templateIds[], generatedFileIds[] |
| `templates` | id, code, orderId?, settings, cells[] (rect + code + nome + itemId) — **è ciò che usa lo Smart Slicer** |
| `sliceSets` | output dell'Auto-Slicer (master 448 px), letto da Export e Preview; assetType **per asset** |
| `palettes` | palette salvate (libreria o profilo cliente con clientId) |
| `presets` | id, kind (`template` \| `export`), name, data |
| `files` | id, blob, mime, name, width?, height?, kind, **hash** (contenuto, per i doppioni) |
| `settings` | key/value: codePrefixes, artistProfile (nome, timezone IANA, bio, link), pricingRules, exportNaming… |
| `counters` | key → valore progressivo (`client\|CLT-`, `asset\|YSU`, …) |

### Codici

- **Asset**: PREFISSO DEL SERVIZIO + numero (`YSU001`). Il codice si riserva solo al salvataggio (`nextAssetCode`); l'anteprima usa `peekAssetCode`. I contatori salgono soltanto: eliminare un asset non libera il codice. Cambiare il prefisso di un servizio o spostare un asset non cambia i codici esistenti. Prefissi: 2–6 lettere maiuscole, unici tra i servizi non archiviati e diversi dai prefissi di clienti/ordini/template/servizi.
- Codice asset, codice commissione (ORD-0001) e prefisso del servizio sono campi separati.

### Prezzi (src/lib/pricing.ts)

`base = Σ unitPrice` · `commercial = base × commercialPct` · `privacy = ndaFee` (fisso, solo NDA) · `rush = (base + commercial) × rushPct` · `total = base + commercial + privacy + rush`. Il prezzo manuale sostituisce il totale ma il dettaglio resta. Ogni ordine conserva le regole (`pricingRules`) e i prezzi riga (`unitPrice`) del momento in cui è stato creato: cambiare prezzi o percentuali non tocca gli ordini esistenti. Esempio: 100 + 100% + NDA 100 + Rush 50% = **€400**.

### Scadenze (src/lib/time.ts)

Deadline = data di calendario + fuso IANA dell'artista. I giorni rimanenti confrontano date di calendario in quel fuso (mai +24 h in millisecondi), quindi l'ora legale non sposta le scadenze. Rush e deadline incoerenti mostrano un avviso, senza modifiche automatiche.

### Migrazione v2 → v3 (src/db/migrate.ts)

Funzioni pure usate sia dall'upgrade Dexie sia dall'import di backup formato 1: categorie seed (YCH/CUSTOM/BADGES con id fissi), servizi con prefisso (quello già usato dai loro asset, altrimenti il default di categoria) e stato `open`/`archived`, asset con assetType, clienti con `name`, righe ordine con snapshot del servizio e prezzo, vecchio `totalPrice` → `priceOverride`, contatori asset = max(vecchio contatore, numero più alto già usato). Nessun codice rinominato. Gli hash dei file vecchi si calcolano dopo l'avvio (`backfillFileHashes`). Testata in `src/db/migrate.test.ts` con un database v2 reale.

### Stati ordine

`draft → pending → in_progress → ready_for_review → completed → delivered → archived` (modificabili manualmente).

Dashboard: **Active** = `in_progress` + `ready_for_review`; **Pending** = `draft` + `pending`; **Completed** = `completed` + `delivered`.

## Backup

- Formato: **JSON versionato** (formatVersion 2 da app 2.0; i backup formato 1 vengono migrati all'import; `format: "checkyart-backup"`, `formatVersion`, `appVersion`, `exportedAt`, `tables{...}`, `files[]` con Blob in base64).
- Costruito come `Blob` a parti (un file alla volta), non un unico `JSON.stringify` gigante.
- Import: validazione completa → riepilogo e conferma → (consigliato) download del backup attuale → scrittura in **un'unica transazione Dexie** (tutto o niente).
- Nessuna sincronizzazione automatica: in Fase 1 si passa da un dispositivo all'altro con export/import.

## Struttura cartelle

```
src/
  app/            shell, router, layout, navigazione
  ui/             componenti riutilizzabili (Button, Card, Modal, Field, ...)
  db/             schema Dexie, tipi, codici progressivi, repository per entità
  modules/
    dashboard/
    clients/
    catalog/
    commissions/
    templates/    Template Generator (layout griglia puro + render Canvas)
    slicer/       Auto-Slicer (logica pura su pixel + UI)
    export/       resize, naming, ZIP
    preview/      Preview Generator
    settings/     Settings, backup & restore
  lib/            utilità (file, immagini, download, date)
  workers/        Web Worker per elaborazione immagini
tests/ (accanto ai moduli: *.test.ts)
```

## Rischi tecnici principali

1. **Trasparenza nello slicer (rischio n.1).** Le celle sono bianche, ma l'output deve essere trasparente. Rimuovere il bianco da un PNG appiattito crea aloni e cancella tratti bianchi.
   - *Percorso consigliato*: importare il template in Procreate come livello, disegnare sui livelli sopra, **nascondere il livello template all'export** → il PNG ha alpha reale; lo slicer usa i rettangoli delle celle salvati + alpha per il bounding box.
   - *Fallback*: PNG appiattito → flood fill dai bordi della cella con tolleranza sul colore della cella/sfondo.
   - Le etichette (codice/nome) stanno **fuori** dai rettangoli delle celle, così non finiscono nei ritagli.
2. **Riconoscimento template.** I metadati PNG non sopravvivono in modo affidabile al re-export da Procreate. Match per dimensioni (anche scalate con stesso aspect ratio) + campionamento del colore di sfondo, con scelta manuale come fallback. Il codice template è stampato nel footer per riferimento umano.
3. **Limite canvas su iPad/Safari** (storicamente ~16,7 MP per canvas). Le dimensioni dei template vengono limitate/segnalate; lo slicer lavora per regioni.
4. **OffscreenCanvas nei Worker** richiede Safari 16.4+: fallback sul main thread.
5. **Eviction dello storage su Safari**: richiesta `navigator.storage.persist()`, stima spazio mostrata in Settings, invito periodico al backup.
6. **Backup grandi**: costruzione a parti e import transazionale; immagini in base64 aumentano la dimensione del ~33%.
7. **Service worker solo in build di produzione**: l'offline va testato con `npm run build && npm run preview`, non col dev server.

## Moduli e contratti

| Modulo | Route | Note |
|---|---|---|
| Commissions | `/commissions`, `/new`, `/:id`, `/:id/edit` | La bozza viene creata in DB appena si sceglie il cliente e salvata automaticamente (debounce 350 ms) |
| Template Generator | `/toolbox/template?order=` / `?template=` / manuale | `layoutTemplate()` puro; salva `Template` con rettangoli esatti delle celle + PNG |
| Auto-Slicer | `/toolbox/slicer?template=` / `?order=` | Web Worker + OffscreenCanvas (fallback main thread); output = `SliceSet` di master quadrati trasparenti (448 px) |
| Export & Packager | `/toolbox/export?set=` | Solo i formati delle piattaforme dell'ordine; ZIP salvato e collegato all'ordine |
| Preview Generator | `/toolbox/preview?set=` / `?order=` | Canvas brandizzato, PNG salvato e collegato all'ordine |

## Decisioni documentate

- **HashRouter** invece di BrowserRouter: nessuna configurazione server per i deep link, funziona da file statici e offline.
- **Specifiche piattaforme** (verificate il 18/12/2026, fonti in `src/modules/export/platformSpecs.ts`): Twitch emote 112/56/28, sub badge 72/36/18; Discord emoji 128 px max 256 KB, role icon 64 px; YouTube emoji 48 px, loyalty badge 32 px, < 1 MB. Tutte modificabili in Settings.
- **Layout template**: "fit to content" di default (la dimensione cella determina la tela), "fit to canvas" opzionale; righe bilanciate (differenza max 1, righe corte centrate); etichette sempre sopra la cella, mai dentro il ritaglio.
- **Ridimensionamento**: dimezzamenti progressivi dal master (112→56→28 esatti), `imageSmoothingQuality = 'high'`.
- **Naming**: pattern `{client}_{name}_{size}.png` / `{client}_Badge_{tier}.png`, token personalizzabili, nomi resi sicuri per Windows e de-duplicati.
- **Aggiornamenti PWA**: modalità "prompt" — una nuova versione non ricarica mai la pagina da sola durante il lavoro.

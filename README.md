# Checkyart Studio

Workspace personale offline-first per emote, sub-badge e commissioni di Checkyart.
PWA installabile su Windows, macOS e iPad (Safari → Condividi → Aggiungi a Home). Tutti i dati restano sul dispositivo (IndexedDB).

## Avvio

```bash
npm install
npm run dev        # sviluppo (http://localhost:5173) — senza service worker
npm run build      # typecheck + build di produzione in dist/
npm run preview    # serve dist/ (http://localhost:4173) — con service worker, per testare l'offline
npm test           # test Vitest
```

**Importante:** installazione come app e funzionamento offline richiedono **HTTPS** (o `localhost`). Aprire `http://<IP-del-PC>:4173` dall'iPad va bene solo per una prova veloce senza installare.

## Pubblicazione e aggiornamenti

L'app è pubblicata su **https://andreacaputo.github.io/checkyart-studio/**.
Ogni push su `main` esegue test e build e pubblica la nuova versione (`.github/workflows/deploy.yml`).
Chi usa l'app vede il banner "Nuova versione disponibile" all'apertura, al ritorno in primo piano o entro 30 minuti, e aggiorna con "Ricarica".

Installazione:
- **iPad/iPhone** (Safari): Condividi → Aggiungi a Home.
- **Mac** (Safari, macOS 14+): File → Aggiungi al Dock. Con Chrome/Edge: icona di installazione nella barra degli indirizzi.
- **Windows** (Chrome/Edge): icona di installazione nella barra degli indirizzi.

I dati restano sul singolo dispositivo e browser: per spostarli usa Settings → Export / Import Backup.

## Flusso di lavoro (2.0)

1. **Dashboard** → cosa fare adesso: commissioni aperte in ordine di priorità (in ritardo → Rush → scadenza oggi/domani → altre scadenze → senza data), contatori in una riga, prossimi 7 giorni e coda per servizio. Le statistiche (incassi, completamento, clienti, servizi più venduti) sono in **Analysis**. In alto: ricerca globale, ora, stato dello studio (Open / Waitlist / Closed) e menu profilo.
2. **Catalog → Services** → categorie (YCH / CUSTOM / BADGES), servizi con prefisso codice (es. `YSU` → YSU001, YSU002…), cover 16:9, slot, stato e ordine trascinabile. Gli asset si creano dentro il servizio o in **Catalog → Assets**; un asset può stare in più servizi e le immagini doppie vengono riconosciute.
3. **Commissions → + New Commission** → wizard in 5 passi: Client (anche nuovo, inline), Services & Assets (carrello multi-servizio, ripetizioni ammesse), Platforms, Details & Pricing (palette, reference, deadline con fuso, Rush, Commercial, Privacy/NDA, prezzo manuale), Review. Il riepilogo resta sempre visibile e la bozza si salva da sola.
4. **SAVE & CREATE TEMPLATE** → il Template Generator crea la tavola PNG per Procreate e ne salva le coordinate.
5. In Procreate: importa il template come livello, disegna sopra, **nascondi il livello template** ed esporta PNG.
6. **Auto-Slicer** → carica il PNG: celle riconosciute, disegni ritagliati e centrati; ogni cella mantiene il suo tipo (emote o badge).
7. **Export & Packager** → dimensioni per Twitch/Discord/YouTube, nomi automatici, ZIP. **Preview Generator** → anteprima per il cliente.
8. **Settings** → profilo, fuso orario, regole di prezzo (Commercial %, fee NDA, Rush %), prefissi, backup JSON completo.

### Aggiornare da 1.0 a 2.0

Il primo avvio della 2.0 converte i dati esistenti (clienti, servizi, ordini, contatori) senza cambiare nessun codice già assegnato. La conversione è a senso unico: **prima di aggiornare esporta un backup** da Settings → Export su ogni dispositivo. Un backup della 1.0 si può sempre importare nella 2.0.

## Documentazione

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — stack, entità, backup, rischi tecnici, decisioni.
- [docs/V2_BRIEF.md](docs/V2_BRIEF.md) — modello dati v3, codici, prezzi, scadenze e migrazione della 2.0.
- [docs/AGENT_BRIEF.md](docs/AGENT_BRIEF.md) — convenzioni di sviluppo dei moduli.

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

## Flusso di lavoro

1. **Catalog** → carica i design (YCH, Custom, Badges) e crea i **Services** (es. "YCH — Summer Emotes") collegando i design.
2. **Clients** → crea il cliente (o crealo direttamente dentro la commissione).
3. **Commissions → + New Commission** → cliente, categoria/servizio, asset, piattaforme, palette e reference. La bozza si salva da sola.
4. **SAVE & CREATE TEMPLATE** → il Template Generator crea la tavola lavanda PNG per Procreate e ne salva le coordinate.
5. In Procreate: importa il template come livello, disegna sopra, **nascondi il livello template** ed esporta PNG.
6. **Auto-Slicer** → carica il PNG: celle riconosciute, disegni ritagliati e centrati su sfondo trasparente; correggi a mano se serve.
7. **Export & Packager** → dimensioni per Twitch/Discord/YouTube, nomi automatici, ZIP.
8. **Preview Generator** → anteprima brandizzata per il cliente.
9. **Settings** → backup JSON completo (immagini incluse) da importare su un altro dispositivo.

## Documentazione

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — stack, entità, backup, rischi tecnici, decisioni.
- [docs/AGENT_BRIEF.md](docs/AGENT_BRIEF.md) — convenzioni di sviluppo dei moduli.

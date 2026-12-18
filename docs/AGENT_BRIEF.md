# Brief comune per chi sviluppa un modulo di Checkyart Studio

App: PWA offline-first (React 19 + TS 7 + Vite 8 + Tailwind 4 + Dexie 4) per un'artista digitale che crea emote/badge Twitch.
Leggi prima: `docs/ARCHITECTURE.md`, `src/db/types.ts`, `src/db/repos.ts`, `src/ui/*`, `src/lib/image.ts`, `src/index.css`, `src/app/App.tsx` (mappa delle route e dei query param).

## Regole (obbligatorie)
1. Modifica SOLO i file/cartelle che ti sono assegnati. Mai toccare `src/db/*`, `src/ui/*`, `src/lib/*`, `src/app/*`, `src/index.css`, `package.json`, config. Se ti serve qualcosa lì, scrivilo nel report finale.
2. Niente `npm install`, niente dev/preview server, niente commit git.
3. `npx tsc --noEmit -p tsconfig.json`: correggi gli errori nei TUOI file; quelli in file altrui ignorali (altri agenti stanno scrivendo) e citali nel report.
4. Test: `npx vitest run <tuo-percorso>`. La logica pura (layout, pixel, naming…) va in file `.ts` senza React con test `*.test.ts` accanto. jsdom non ha canvas: non installare `canvas`; testa la logica su `Uint8ClampedArray`/numeri. Per test DB usa `// @vitest-environment node` + `import 'fake-indexeddb/auto'`.
5. Nessun pulsante decorativo: ogni controllo visibile fa davvero qualcosa. Nessun dato statico/finto al posto del DB.
6. Scritture tramite `src/db/repos.ts` (codici, timestamp, relazioni). Letture reattive con `useLiveQuery` di `dexie-react-hooks` su `db` da `@/db/db`.
7. Immagini: salva con `saveFile(blob, kind, name)` da `@/db/files`; mostra con `<Thumb fileId>` o `useFileUrl(fileId)` (mai `URL.createObjectURL` a mano nei componenti, o revocalo tu).
8. Componenti UI condivisi: `Button` (variant primary/secondary/ghost/danger, size sm/md/lg, `icon`), `PageHeader`, `Modal`, `ConfirmDialog`, `Field`/`Input`/`Textarea`/`Select`/`Checkbox`/`SearchInput`, `ImageDropzone`, `StatusPill`, `Tag`, `EmptyState`, `Tabs`, `Thumb`, `Swatch`, `useToast()` (`toast(msg, 'success'|'error')`). Icone: `lucide-react`.
9. Stile: token Tailwind `bg-canvas`, `bg-lavender`, `bg-lavender-light`, `text-deep-purple`, `bg-soft-purple`, `text-ink`, `text-ink-soft`, `border-line`, colori supporto `mint/peach/butter/sky/rose` (+ `-ink`), classe `card` per le superfici, `font-display` per titoli. Estetica: creative studio, pastello, editoriale, leggermente kawaii ma professionale. Ogni sezione con una sua organizzazione, non tutte uguali.
10. Lingua: nomi delle sezioni/azioni principali in inglese come da spec (es. "New Client"), testi di aiuto in italiano.
11. Responsive: desktop + iPad (touch, target ≥ 44px) + telefono. La tab bar mobile occupa il fondo (già gestito dal layout, `pb-28` sul main).
12. Il modulo esporta da `index.tsx` il componente indicato, montato su una route `/*`: usa `<Routes>` annidate e `useSearchParams` per i query param.
13. Report finale breve: file creati, cosa funziona, test eseguiti con esito, cosa manca o richiede modifiche ai file condivisi.

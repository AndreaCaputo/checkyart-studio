import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { requestPersistentStorage } from './db/backup'
import { backfillFileHashes } from './db/files'
import { getLanguage } from './db/settings'
import { getLang, setLang } from './i18n'
import './index.css'

// Ask the browser not to evict our IndexedDB data (important on Safari/iPadOS).
requestPersistentStorage().catch(() => {})
// The language lives in Dexie; localStorage only gives the first paint. Dexie wins.
document.documentElement.lang = getLang()
getLanguage().then(setLang).catch(() => {})
// Images saved before v3 get a content hash, used to spot duplicate uploads.
setTimeout(() => backfillFileHashes().catch(() => {}), 2000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

import { Route, Routes } from 'react-router-dom'
import { PreviewPage } from './PreviewPage'

/** Entry point of the preview module. Owns its own sub-routes (mounted at a "*" route). */
export function PreviewModule() {
  return (
    <Routes>
      <Route path="*" element={<PreviewPage />} />
    </Routes>
  )
}

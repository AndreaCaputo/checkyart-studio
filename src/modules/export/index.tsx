import { Navigate, Route, Routes } from 'react-router-dom'
import { ExportPage } from './ExportPage'

export { ExportFormatsManager } from './ExportFormatsManager'

/** Entry point of the export module, mounted at `toolbox/export/*`. Uses `?set=<sliceSetId>`. */
export function ExportModule() {
  return (
    <Routes>
      <Route index element={<ExportPage />} />
      <Route path="*" element={<Navigate to="/toolbox/export" replace />} />
    </Routes>
  )
}

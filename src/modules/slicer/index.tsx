import { Route, Routes } from 'react-router-dom'
import { SlicerPage } from './SlicerPage'

/** Auto-Slicer, mounted at `toolbox/slicer/*`. Query params: ?template=ID or ?order=ID. */
export function SlicerModule() {
  return (
    <Routes>
      <Route index element={<SlicerPage />} />
      <Route path="*" element={<SlicerPage />} />
    </Routes>
  )
}

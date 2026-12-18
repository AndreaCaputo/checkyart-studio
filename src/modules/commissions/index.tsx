import { Route, Routes } from 'react-router-dom'
import { CommissionsList } from './CommissionsList'
import { CommissionWizard } from './CommissionWizard'
import { CommissionDetail } from './CommissionDetail'

/** Commissions module: list, "+ New Commission" wizard, edit, detail. */
export function CommissionsModule() {
  return (
    <Routes>
      <Route index element={<CommissionsList />} />
      <Route path="new" element={<CommissionWizard />} />
      <Route path=":id/edit" element={<CommissionWizard />} />
      <Route path=":id" element={<CommissionDetail />} />
    </Routes>
  )
}

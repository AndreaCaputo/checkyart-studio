import { Route, Routes } from 'react-router-dom'
import { ClientsListPage } from './ClientsListPage'
import { ClientDetailPage } from './ClientDetailPage'

/** Entry point of the clients module. Owns its own sub-routes (mounted at a "*" route). */
export function ClientsModule() {
  return (
    <Routes>
      <Route index element={<ClientsListPage />} />
      <Route path=":id" element={<ClientDetailPage />} />
    </Routes>
  )
}

export { ClientFormModal } from './ClientFormModal'

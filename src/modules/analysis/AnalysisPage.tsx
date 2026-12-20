import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { defaultArtistProfile, getArtistProfile } from '@/db/settings'
import { dateIn } from '@/lib/time'
import { PageHeader } from '@/ui/PageHeader'
import { BusinessOverview } from '@/modules/dashboard/BusinessOverview'

/** Numbers that are useful but not daily: revenue, completion, clients, best sellers. */
export function AnalysisPage() {
  const profile = useLiveQuery(() => getArtistProfile(), []) ?? defaultArtistProfile()
  const orders = useLiveQuery(() => db.orders.toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), [])
  const services = useLiveQuery(() => db.services.toArray(), [])
  const today = dateIn(profile.timezone, new Date())

  return (
    <>
      <PageHeader title="Analysis" description="Incassi, completamento, clienti e servizi più richiesti, per il periodo che scegli." />
      {orders && clients && services && (
        <BusinessOverview orders={orders} clients={clients} services={services} tz={profile.timezone} today={today} />
      )}
    </>
  )
}

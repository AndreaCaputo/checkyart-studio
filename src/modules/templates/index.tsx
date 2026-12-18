import { Route, Routes, useSearchParams } from 'react-router-dom'
import { Generator } from './Generator'
import { TemplateView } from './TemplateView'

/**
 * Template Generator (mounted at `toolbox/template/*`).
 *   ?order=<id>       generate from a commission
 *   ?template=<id>    reopen a saved template (view / download / duplicate)
 *   ?duplicate=<id>   new template pre-filled from a saved one
 *   (none)            manual mode
 */
function TemplatePage() {
  const [params] = useSearchParams()
  const templateId = params.get('template')
  const orderId = params.get('order')
  const duplicateId = params.get('duplicate')

  if (templateId) return <TemplateView key={templateId} id={templateId} />
  if (orderId) return <Generator key={`o:${orderId}`} source={{ kind: 'order', orderId }} />
  if (duplicateId) return <Generator key={`d:${duplicateId}`} source={{ kind: 'duplicate', templateId: duplicateId }} />
  return <Generator key="manual" source={{ kind: 'manual' }} />
}

export function TemplateModule() {
  return (
    <Routes>
      <Route path="*" element={<TemplatePage />} />
    </Routes>
  )
}

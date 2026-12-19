import type { OrderForm } from './useOrderDraft'

export type Update = (patch: Partial<OrderForm> | ((f: OrderForm) => Partial<OrderForm>)) => void
export interface StepProps {
  form: OrderForm
  update: Update
}

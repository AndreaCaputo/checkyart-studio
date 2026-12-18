import { SCHEMA_VERSION, type BaseRecord } from './types'

/**
 * RFC 4122 v4 UUID. `crypto.randomUUID` exists only in secure contexts (HTTPS/localhost);
 * opening the app via plain http://<LAN-IP> on an iPad must not break record creation.
 */
export const uuid = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
export const nowISO = (): string => new Date().toISOString()

/** Stamp a new record with id, schema version and timestamps. */
export function newRecord<T extends object>(data: T): T & BaseRecord {
  const now = nowISO()
  return { ...data, id: uuid(), schemaVersion: SCHEMA_VERSION, createdAt: now, updatedAt: now }
}

/** Patch helper that always bumps updatedAt. */
export function touch<T extends object>(patch: T): T & { updatedAt: string } {
  return { ...patch, updatedAt: nowISO() }
}

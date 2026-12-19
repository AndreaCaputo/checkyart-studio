import { useLiveQuery } from 'dexie-react-hooks'
import { getCodePrefixes } from './codes'
import { DEFAULT_CODE_PREFIXES } from './types'

/** Live code prefixes from Settings (defaults until loaded). */
export function useCodePrefixes() {
  return useLiveQuery(() => getCodePrefixes(), []) ?? DEFAULT_CODE_PREFIXES
}

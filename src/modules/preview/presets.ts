import { t, type TKey } from '@/i18n'
import { isDarkColor } from './layout'

export interface BackgroundSpec {
  id: string
  label: string
  colors: [string, string]
  dark: boolean
}

/** `label` is a getter so it follows the current language. */
const bg = (id: string, labelKey: TKey, colors: [string, string], dark: boolean): BackgroundSpec => ({
  id,
  get label() {
    return t(labelKey)
  },
  colors,
  dark,
})
const solid = (id: string, labelKey: TKey, c: string): BackgroundSpec => bg(id, labelKey, [c, c], isDarkColor(c))

export const BACKGROUNDS: BackgroundSpec[] = [
  solid('lavender', 'preview.bg.lavender', '#E6E0FA'),
  solid('white', 'preview.bg.white', '#FFFFFF'),
  bg('haze', 'preview.bg.haze', ['#F8F5FF', '#D6CEF6'], false),
  bg('night', 'preview.bg.night', ['#2B2050', '#4B3B88'], true),
  bg('mint', 'preview.bg.mint', ['#E2F7EC', '#C5EBDA'], false),
  bg('peach', 'preview.bg.peach', ['#FFEADF', '#FFD2C0'], false),
]

export function customBackground(hex: string): BackgroundSpec {
  return solid('custom', 'preview.bg.custom', hex)
}

export interface SizePreset {
  id: string
  label: string
  w: number
  h: number
}

export const SIZE_PRESETS: SizePreset[] = [
  { id: 'landscape', label: '1920×1080', w: 1920, h: 1080 },
  { id: 'square', label: '1080×1080', w: 1080, h: 1080 },
  { id: 'portrait', label: '1080×1350', w: 1080, h: 1350 },
]

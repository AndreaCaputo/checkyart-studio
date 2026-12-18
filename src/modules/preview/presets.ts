import { isDarkColor } from './layout'

export interface BackgroundSpec {
  id: string
  label: string
  colors: [string, string]
  dark: boolean
}

const solid = (id: string, label: string, c: string): BackgroundSpec => ({ id, label, colors: [c, c], dark: isDarkColor(c) })

export const BACKGROUNDS: BackgroundSpec[] = [
  solid('lavender', 'Lavender soft', '#E6E0FA'),
  solid('white', 'White', '#FFFFFF'),
  { id: 'haze', label: 'Lavender gradient', colors: ['#F8F5FF', '#D6CEF6'], dark: false },
  { id: 'night', label: 'Deep purple', colors: ['#2B2050', '#4B3B88'], dark: true },
  { id: 'mint', label: 'Pastel mint', colors: ['#E2F7EC', '#C5EBDA'], dark: false },
  { id: 'peach', label: 'Pastel peach', colors: ['#FFEADF', '#FFD2C0'], dark: false },
]

export function customBackground(hex: string): BackgroundSpec {
  return solid('custom', 'Custom', hex)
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

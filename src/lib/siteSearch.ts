import type { ShowcaseData, ShowcaseService, ShowcaseWork } from './showcase'

/** "Città" and "citta" are the same word. */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const workText = (w: ShowcaseWork) => [w.title, w.description, ...w.tags]
const serviceText = (s: ShowcaseService) => [
  s.name, s.description, s.category,
  ...s.designs.map((d) => d.name),
  ...s.addons.flatMap((g) => [g.title, ...g.options.map((o) => o.name)]),
  ...s.customizables.map((c) => c.name),
  ...s.packages.map((p) => p.name),
]

/** What contains every word typed, in any order. Nothing typed, nothing found. */
export function searchSite({ works, services }: Pick<ShowcaseData, 'works' | 'services'>, query: string): { works: ShowcaseWork[]; services: ShowcaseService[] } {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const has = (texts: string[]) => {
    const all = fold(texts.join('\n'))
    return words.length > 0 && words.every((w) => all.includes(w))
  }
  return { works: works.filter((w) => has(workText(w))), services: services.filter((s) => has(serviceText(s))) }
}

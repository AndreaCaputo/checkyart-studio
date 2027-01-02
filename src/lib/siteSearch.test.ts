import { describe, expect, it } from 'vitest'
import type { ShowcaseService, ShowcaseWork } from './showcase'
import { searchSite } from './siteSearch'

const work = (title: string, tags: string[] = []): ShowcaseWork => ({ id: title, title, description: '', tags, image: '', thumb: '' })
const service = { id: 's', name: 'Summer Emotes', description: '', category: 'YCH', designs: [{ id: 'd', name: 'Beach', image: '' }], addons: [{ id: 'g', title: 'Add-ons', subtitle: '', choice: 'multiple', options: [{ id: 'o', name: 'Food change', subtitle: '', price: 3, designIds: [] }] }], customizables: [], packages: [] } as unknown as ShowcaseService
const data = { works: [work('Caffè', ['Illustrations']), work('Hu Tao', ['Illustrations', 'chibi'])], services: [service] }
const find = (q: string) => {
  const r = searchSite(data, q)
  return [...r.services, ...r.works].map((x) => x.id)
}

describe('site search', () => {
  it('ignores case and accents', () => {
    expect(find('CAFFE')).toEqual(['Caffè'])
    expect(find('caffè')).toEqual(['Caffè'])
  })
  it('wants every word, in any order', () => {
    expect(find('chibi hu')).toEqual(['Hu Tao'])
    expect(find('illus')).toEqual(['Caffè', 'Hu Tao'])
    expect(find('chibi caffe')).toEqual([])
  })
  it('looks inside services: category, designs, extras', () => {
    for (const q of ['ych', 'beach', 'food']) expect(find(q)).toEqual(['s'])
  })
  it('finds nothing when nothing is typed', () => {
    expect(find('  ')).toEqual([])
  })
})

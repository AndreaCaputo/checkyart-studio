/** ZIP of ready-made deliverables: files go in untouched, one folder per package. */
import JSZip from 'jszip'
import { getFile } from '@/db/files'
import type { PackageFile } from '@/db/types'

export interface ZipEntry {
  path: string
  file: PackageFile
}

const clean = (s: string, fallback: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '') || fallback

/** Paths inside the ZIP; equal names get " (2)", " (3)"… so nothing is overwritten. */
export function packageEntries(packages: { name: string; files: PackageFile[] }[], root = ''): ZipEntry[] {
  const used = new Set<string>()
  return packages.flatMap((p) =>
    p.files.map((file) => {
      const base = `${root}${clean(p.name, 'Package')}/`
      const name = clean(file.name, 'file')
      const dot = name.lastIndexOf('.')
      const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
      let path = base + name
      for (let n = 2; used.has(path.toLowerCase()); n++) path = `${base}${stem} (${n})${ext}`
      used.add(path.toLowerCase())
      return { path, file }
    }),
  )
}

/** Add the packages to a ZIP. Returns the names of files no longer in storage. */
export async function addPackagesToZip(zip: JSZip, packages: { name: string; files: PackageFile[] }[], root = ''): Promise<string[]> {
  const missing: string[] = []
  for (const { path, file } of packageEntries(packages, root)) {
    const stored = await getFile(file.fileId)
    if (stored) zip.file(path, stored.blob)
    else missing.push(file.name)
  }
  return missing
}

export async function buildPackageZip(packages: { name: string; files: PackageFile[] }[]): Promise<{ blob: Blob; missing: string[] }> {
  const zip = new JSZip()
  const missing = await addPackagesToZip(zip, packages)
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }), missing }
}

export const packageZipName = (name: string) => `${clean(name, 'Package').replace(/ /g, '_')}.zip`

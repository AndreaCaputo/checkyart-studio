/** ZIP of ready-made deliverables: files go in untouched, one folder per package. */
import JSZip from 'jszip'
import { getFile } from '@/db/files'

/** A stored file, or one just picked in the editor and not saved yet (`file`). */
export interface ZipSource {
  name: string
  fileId?: string
  file?: Blob
}
type ZipPackage = { name: string; files: ZipSource[] }

export interface ZipEntry {
  path: string
  file: ZipSource
}

const clean = (s: string, fallback: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '') || fallback

/** Paths inside the ZIP; equal names get " (2)", " (3)"… so nothing is overwritten. */
export function packageEntries(packages: ZipPackage[], root = ''): ZipEntry[] {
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

const blobOf = async (f: ZipSource) => f.file ?? (f.fileId ? (await getFile(f.fileId))?.blob : undefined)

/** Add the packages to a ZIP. Returns the names of files no longer in storage. */
export async function addPackagesToZip(zip: JSZip, packages: ZipPackage[], root = ''): Promise<string[]> {
  const missing: string[] = []
  for (const { path, file } of packageEntries(packages, root)) {
    const blob = await blobOf(file)
    if (blob) zip.file(path, blob)
    else missing.push(file.name)
  }
  return missing
}

export async function buildPackageZip(packages: ZipPackage[]): Promise<{ blob: Blob; missing: string[] }> {
  // A ZIP prepared by the artist is delivered as it is, not wrapped in another one.
  const all = packages.flatMap((p) => p.files)
  if (all.length === 1 && /\.zip$/i.test(all[0].name)) {
    const ready = await blobOf(all[0])
    if (ready) return { blob: ready, missing: [] }
  }
  const zip = new JSZip()
  const missing = await addPackagesToZip(zip, packages)
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'STORE' }), missing }
}

export const packageZipName = (name: string) => `${clean(name, 'Package').replace(/ /g, '_')}.zip`

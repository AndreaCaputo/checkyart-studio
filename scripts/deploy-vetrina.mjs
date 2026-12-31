/**
 * Puts the pages of the public site into its repository:
 *   npm run deploy:vetrina -- <git address>
 * Replaces everything except `data/`, which belongs to the studio ("Pubblica vetrina").
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const [address] = process.argv.slice(2)
const built = resolve('dist-vetrina')
if (!address) throw new Error('Usage: npm run deploy:vetrina -- <git address>')
if (!existsSync(join(built, 'vetrina.json'))) throw new Error('dist-vetrina is missing: run npm run build:vetrina')

const work = mkdtempSync(join(tmpdir(), 'vetrina-'))
const git = (...args) => execFileSync('git', ['-C', work, ...args], { encoding: 'utf8' }).trim()
try {
  execFileSync('git', ['clone', '--quiet', address, work], { stdio: 'inherit' })
  const files = git('ls-files').split('\n').filter(Boolean)
  // Same guard as the studio: never overwrite a repository that holds something else.
  if (files.length && !files.includes('vetrina.json')) throw new Error('This repository holds another project: nothing was changed.')
  if (!files.length) git('checkout', '-q', '-B', 'main')
  for (const name of readdirSync(work)) if (name !== '.git' && name !== 'data') rmSync(join(work, name), { recursive: true })
  for (const name of readdirSync(built)) if (name !== 'data') cpSync(join(built, name), join(work, name), { recursive: true })
  git('add', '-A')
  if (!git('status', '--porcelain')) console.log('Already up to date.')
  else {
    git('commit', '-q', '-m', 'Update site pages')
    git('push', '-q', 'origin', 'HEAD')
    console.log('Pages uploaded.')
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}

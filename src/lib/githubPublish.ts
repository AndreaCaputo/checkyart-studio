/**
 * Sends the public site's data to its GitHub repository with the Git Data API: many files,
 * one commit. Writes only under `data/`; the pages of the site live outside it.
 */
export interface GithubTarget {
  token: string
  /** "owner/name" */
  repo: string
  branch: string
}
export type PublishProblem = 'token' | 'forbidden' | 'notFound' | 'empty' | 'notShowcase' | 'otherDevice' | 'moved' | 'limit' | 'network' | 'unknown'
export class PublishError extends Error {
  problem: PublishProblem
  constructor(problem: PublishProblem, detail = '') {
    super(detail || problem)
    this.problem = problem
  }
}

/** File found only in the site's repository: publishing anywhere else is refused. */
export const MARKER = 'vetrina.json'
export const DATA_FILE = 'data/showcase.json'
/** GitHub asks for a second between writes, and allows about 500 an hour. */
const PAUSE = 1000
/** Images are saved in groups, so a long first upload that stops can pick up from there. */
const GROUP = 100

export interface PublishDeps {
  fetch?: typeof fetch
  wait?: (ms: number) => Promise<void>
}
export interface PublishInput {
  json: string
  paths: string[]
  /** Draws one image. Called only for those not on GitHub yet, one at a time. */
  render: (path: string) => Promise<string> // base64
  onProgress?: (done: number, total: number) => void
  /** Version of the page data this device published last. */
  lastSha?: string
  /** Replace the site even if another device published it last. */
  replace?: boolean
}

type Entry = { path: string; mode: '100644'; type: 'blob'; sha: string | null }

export const parseRepo = (text: string): string | undefined =>
  /^(?:https?:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(text.trim())?.[1]

function client(target: GithubTarget, deps: PublishDeps) {
  const send = deps.fetch ?? fetch.bind(globalThis)
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      let res: Response
      try {
        res = await send(`https://api.github.com/repos/${target.repo}${path}`, {
          method,
          cache: 'no-store',
          headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${target.token}`, 'X-GitHub-Api-Version': '2022-11-28' },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
      } catch {
        throw new PublishError('network')
      }
      if (res.ok) return (await res.json()) as T
      const message = await res.json().then((j: { message?: string }) => j.message ?? '', () => '')
      const { status } = res
      const after = Number(res.headers.get('retry-after'))
      if (status === 429 || (status === 403 && (after > 0 || /rate limit/i.test(message)))) {
        if (attempt >= 2 || after > 120) throw new PublishError('limit', message)
        await wait((after || 60) * 1000)
        continue
      }
      if (status === 401) throw new PublishError('token', message)
      if (status === 403) throw new PublishError('forbidden', message)
      if (status === 404) throw new PublishError('notFound', message)
      if (status === 409) throw new PublishError('empty', message)
      if (status === 422 && method === 'PATCH') throw new PublishError('moved', message)
      throw new PublishError('unknown', `${status} ${message}`.trim())
    }
  }
  return { call, wait }
}

type Tree = { tree: { path: string; type: string; sha: string }[]; truncated?: boolean }

async function readSite(call: ReturnType<typeof client>['call'], branch: string) {
  const ref = await call<{ object: { sha: string } }>('GET', `/git/ref/heads/${encodeURIComponent(branch)}`)
  const head = ref.object.sha
  const { tree } = await call<{ tree: { sha: string } }>('GET', `/git/commits/${head}`)
  const all = await call<Tree>('GET', `/git/trees/${tree.sha}?recursive=1`)
  const files = new Map(all.tree.filter((x) => x.type === 'blob').map((x) => [x.path, x.sha]))
  if (!files.has(MARKER)) throw new PublishError('notShowcase')
  return { head, tree: tree.sha, files }
}

/** Checks key, repository and branch without writing. */
export async function checkTarget(target: GithubTarget, deps: PublishDeps = {}): Promise<{ private: boolean }> {
  const { call } = client(target, deps)
  const repo = await call<{ private: boolean; permissions?: { push?: boolean } }>('GET', '')
  if (repo.permissions?.push === false) throw new PublishError('forbidden')
  await readSite(call, target.branch)
  return { private: repo.private }
}

export async function publishToGithub(target: GithubTarget, input: PublishInput, deps: PublishDeps = {}): Promise<{ uploaded: number; removed: number; sha: string }> {
  const { call, wait } = client(target, deps)
  let { head, tree, files } = await readSite(call, target.branch)
  // Each device has its own data: an older copy must not silently take the place of a newer site.
  const online = files.get(DATA_FILE)
  if (online && online !== input.lastSha && !input.replace) throw new PublishError('otherDevice')
  const write = async <T,>(method: string, path: string, body: unknown) => {
    const out = await call<T>(method, path, body)
    await wait(PAUSE)
    return out
  }
  const blob = async (content: string, encoding: 'base64' | 'utf-8') => (await write<{ sha: string }>('POST', '/git/blobs', { content, encoding })).sha
  const commit = async (entries: Entry[], message: string) => {
    const next = await write<{ sha: string }>('POST', '/git/trees', { base_tree: tree, tree: entries })
    const made = await write<{ sha: string }>('POST', '/git/commits', { message, tree: next.sha, parents: [head] })
    // Not forced: if another device published meanwhile, GitHub refuses instead of losing its work.
    await call('PATCH', `/git/refs/heads/${encodeURIComponent(target.branch)}`, { sha: made.sha, force: false })
    head = made.sha
    tree = next.sha
  }

  const wanted = new Set(input.paths)
  const missing = [...wanted].filter((p) => !files.has(p))
  input.onProgress?.(0, missing.length)
  let entries: Entry[] = []
  for (const [i, path] of missing.entries()) {
    entries.push({ path, mode: '100644', type: 'blob', sha: await blob(await input.render(path), 'base64') })
    input.onProgress?.(i + 1, missing.length)
    if (entries.length === GROUP && i + 1 < missing.length) {
      await commit(entries, 'Images')
      entries = []
    }
  }
  // The page data goes last, together with the clean-up: visitors never see a half-made site.
  const old = [...files.keys()].filter((p) => p.startsWith('data/') && p !== DATA_FILE && !wanted.has(p))
  const sha = await blob(input.json, 'utf-8')
  entries.push({ path: DATA_FILE, mode: '100644', type: 'blob', sha })
  for (const path of old) entries.push({ path, mode: '100644', type: 'blob', sha: null })
  await commit(entries, 'Update showcase')
  return { uploaded: missing.length, removed: old.length, sha }
}

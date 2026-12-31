/** What an open page shows, as short text: the published data plus the page's own files. */
export function versionOf(updatedAt: string, html: string): string {
  const files = html.match(/assets\/[\w.-]+\.(?:js|css)/g) ?? []
  return [updatedAt, ...new Set(files)].sort().join('|')
}

/** What is online now, or undefined when it cannot be read (offline, half-finished upload). */
export async function onlineVersion(get: typeof fetch = fetch): Promise<string | undefined> {
  try {
    const [data, page] = await Promise.all([get('./data/showcase.json', { cache: 'no-cache' }), get('./', { cache: 'no-cache' })])
    if (!data.ok || !page.ok) return undefined
    const { updatedAt } = (await data.json()) as { updatedAt?: unknown }
    return typeof updatedAt === 'string' ? versionOf(updatedAt, await page.text()) : undefined
  } catch {
    return undefined
  }
}

/**
 * Resolves an OI relative `stream_path` (e.g. `/api/v1/travel/payments/{id}/stream`)
 * against `NEXT_PUBLIC_BASE_URL` origin so we don't double the `/api/v1` prefix.
 */
export function resolveOiStreamUrl(
  streamPath?: string | null,
  baseUrl: string | undefined = process.env.NEXT_PUBLIC_BASE_URL
): string | null {
  if (!streamPath || typeof streamPath !== 'string') return null
  const trimmed = streamPath.trim()
  if (!trimmed) return null
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (!trimmed.startsWith('/')) return null
  if (baseUrl) {
    try {
      return `${new URL(baseUrl).origin}${trimmed}`
    } catch {
      return `${baseUrl.replace(/\/+$/, '')}${trimmed}`
    }
  }
  return trimmed
}

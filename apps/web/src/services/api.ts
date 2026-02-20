import type { PreviewResource, WorldResource } from '../types/world'

const BASE_URL = import.meta.env.VITE_BFF_BASE ?? ''

async function fetchJson<T>(path: string, params?: Record<string, string>): Promise<T> {
  const endpoint = new URL(path, window.location.origin)

  if (params) {
    Object.entries(params).forEach(([key, value]) => endpoint.searchParams.set(key, value))
  }

  const response = await fetch(`${BASE_URL}${endpoint.pathname}${endpoint.search}`)
  if (!response.ok) {
    const body = await response.text()
    throw new Error(body || `${response.status} ${response.statusText}`)
  }

  return (await response.json()) as T
}

export function getWorld() {
  return fetchJson<WorldResource>('/api/world')
}

export function followHref(href: string) {
  return fetchJson<WorldResource>('/api/follow', { href })
}

export function getLocalization(href: string) {
  return fetchJson<WorldResource>('/api/localization', { href })
}

export function getPreview(href: string) {
  return fetchJson<PreviewResource>('/api/preview', { href })
}

export function getHealth() {
  return fetchJson<{ status: string; timestamp: string }>('/api/health')
}

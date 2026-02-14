import { API_BASE } from './config'

export type Ministry = { sk: string; name: string; ownerTypeTypical?: string }
export type Cluster = { sk: string; deliveryGroupName: string; deliveryGroupType: string; isCluster?: boolean }
export type IntakeCategory = { sk: string; name: string; description?: string }
export type LoB = {
  lobId: string
  programAreaName: string
  acronym?: string
  portfolioOwnerCode: string
  portfolioOwnerName: string
  deliveryGroupCode: string
  deliveryGroupName: string
  serviceOntarioFlag?: string
  epAdoptionStatus: string
  epGoLiveDate?: string
  epTargetWindow?: string
}

export async function getMinistries(): Promise<Ministry[]> {
  const r = await fetch(`${API_BASE}/reference/ministries`)
  if (!r.ok) throw new Error('Failed to load ministries')
  const data = await r.json()
  return Array.isArray(data) ? data : []
}

export async function getClusters(): Promise<Cluster[]> {
  const r = await fetch(`${API_BASE}/reference/clusters`)
  if (!r.ok) throw new Error('Failed to load clusters')
  const data = await r.json()
  return Array.isArray(data) ? data : []
}

export async function getIntakeCategories(): Promise<IntakeCategory[]> {
  const r = await fetch(`${API_BASE}/reference/intake-categories`)
  if (!r.ok) throw new Error('Failed to load intake categories')
  const data = await r.json()
  return Array.isArray(data) ? data : []
}

export async function getLoBs(params?: { ministry?: string; cluster?: string; epStatus?: string }): Promise<LoB[]> {
  const search = new URLSearchParams()
  if (params?.ministry) search.set('ministry', params.ministry)
  if (params?.cluster) search.set('cluster', params.cluster)
  if (params?.epStatus) search.set('epStatus', params.epStatus)
  const q = search.toString()
  const url = `${API_BASE}/lobs${q ? `?${q}` : ''}`
  const r = await fetch(url)
  if (!r.ok) throw new Error('Failed to load LoBs')
  const data = await r.json()
  return Array.isArray(data) ? data : []
}

export async function getLoB(id: string): Promise<LoB> {
  const r = await fetch(`${API_BASE}/lobs/${encodeURIComponent(id)}`)
  if (!r.ok) throw new Error('Failed to load LoB')
  return r.json()
}

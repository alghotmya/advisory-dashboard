/**
 * Local entity store for CRUD: ministries, clusters, intake categories, LoBs.
 * Merges API data with local adds/updates and hides deleted ids.
 * Use this so you can add/edit/delete entities before backend APIs support it.
 */

import type { Ministry, Cluster, IntakeCategory, LoB } from './api'

const STORAGE_KEY = 'advisory-local-entities'

export type LocalEntities = {
  ministries: Ministry[]
  clusters: Cluster[]
  intakeCategories: IntakeCategory[]
  lobs: LoB[]
  deleted: {
    ministry: string[]
    cluster: string[]
    intakeCategory: string[]
    lob: string[]
  }
}

export function loadLocal(): LocalEntities {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as LocalEntities
      return {
        ministries: Array.isArray(parsed.ministries) ? parsed.ministries : [],
        clusters: Array.isArray(parsed.clusters) ? parsed.clusters : [],
        intakeCategories: Array.isArray(parsed.intakeCategories) ? parsed.intakeCategories : [],
        lobs: Array.isArray(parsed.lobs) ? parsed.lobs : [],
        deleted: {
          ministry: Array.isArray(parsed.deleted?.ministry) ? parsed.deleted.ministry : [],
          cluster: Array.isArray(parsed.deleted?.cluster) ? parsed.deleted.cluster : [],
          intakeCategory: Array.isArray(parsed.deleted?.intakeCategory) ? parsed.deleted.intakeCategory : [],
          lob: Array.isArray(parsed.deleted?.lob) ? parsed.deleted.lob : []
        }
      }
    }
  } catch (_) {}
  return {
    ministries: [],
    clusters: [],
    intakeCategories: [],
    lobs: [],
    deleted: { ministry: [], cluster: [], intakeCategory: [], lob: [] }
  }
}

function saveLocal(data: LocalEntities) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch (_) {}
}

/** Merge API list with local: remove deleted, apply local updates by id, then append local-only. */
export function mergeMinistries(apiList: Ministry[]): Ministry[] {
  const local = loadLocal()
  const deletedSet = new Set(local.deleted.ministry)
  const bySk = new Map<string, Ministry>()
  for (const m of apiList) {
    if (!deletedSet.has(m.sk)) bySk.set(m.sk, m)
  }
  for (const m of local.ministries) {
    if (deletedSet.has(m.sk)) continue
    bySk.set(m.sk, m)
  }
  return Array.from(bySk.values()).sort((a, b) => a.name.localeCompare(b.name))
}

export function mergeClusters(apiList: Cluster[]): Cluster[] {
  const local = loadLocal()
  const deletedSet = new Set(local.deleted.cluster)
  const bySk = new Map<string, Cluster>()
  for (const c of apiList) {
    if (!deletedSet.has(c.sk)) bySk.set(c.sk, c)
  }
  for (const c of local.clusters) {
    if (deletedSet.has(c.sk)) continue
    bySk.set(c.sk, c)
  }
  return Array.from(bySk.values()).sort((a, b) => (a.deliveryGroupName || '').localeCompare(b.deliveryGroupName || ''))
}

export function mergeIntakeCategories(apiList: IntakeCategory[]): IntakeCategory[] {
  const local = loadLocal()
  const deletedSet = new Set(local.deleted.intakeCategory)
  const bySk = new Map<string, IntakeCategory>()
  for (const i of apiList) {
    if (!deletedSet.has(i.sk)) bySk.set(i.sk, i)
  }
  for (const i of local.intakeCategories) {
    if (deletedSet.has(i.sk)) continue
    bySk.set(i.sk, i)
  }
  return Array.from(bySk.values()).sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}

export function mergeLoBs(apiList: LoB[]): LoB[] {
  const local = loadLocal()
  const deletedSet = new Set(local.deleted.lob)
  const byId = new Map<string, LoB>()
  for (const l of apiList) {
    const id = (l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
    if (!id || deletedSet.has(id)) continue
    byId.set(id, l)
  }
  for (const l of local.lobs) {
    const id = l.lobId ?? ''
    if (!id || deletedSet.has(id)) continue
    byId.set(id, l)
  }
  return Array.from(byId.values()).sort((a, b) => (a.programAreaName || '').localeCompare(b.programAreaName || ''))
}

// --- CRUD: Ministry
export function createMinistry(m: Ministry): void {
  const local = loadLocal()
  if (local.ministries.some(x => x.sk === m.sk)) return
  local.ministries.push(m)
  saveLocal(local)
}

export function updateMinistry(sk: string, m: Ministry): void {
  const local = loadLocal()
  const idx = local.ministries.findIndex(x => x.sk === sk)
  if (idx >= 0) local.ministries[idx] = m
  else local.ministries.push(m)
  saveLocal(local)
}

export function deleteMinistry(sk: string): void {
  const local = loadLocal()
  local.ministries = local.ministries.filter(x => x.sk !== sk)
  if (!local.deleted.ministry.includes(sk)) local.deleted.ministry.push(sk)
  saveLocal(local)
}

// --- CRUD: Cluster
export function createCluster(c: Cluster): void {
  const local = loadLocal()
  if (local.clusters.some(x => x.sk === c.sk)) return
  local.clusters.push(c)
  saveLocal(local)
}

export function updateCluster(sk: string, c: Cluster): void {
  const local = loadLocal()
  const idx = local.clusters.findIndex(x => x.sk === sk)
  if (idx >= 0) local.clusters[idx] = c
  else local.clusters.push(c)
  saveLocal(local)
}

export function deleteCluster(sk: string): void {
  const local = loadLocal()
  local.clusters = local.clusters.filter(x => x.sk !== sk)
  if (!local.deleted.cluster.includes(sk)) local.deleted.cluster.push(sk)
  saveLocal(local)
}


// --- CRUD: Intake category
export function createIntakeCategory(i: IntakeCategory): void {
  const local = loadLocal()
  if (local.intakeCategories.some(x => x.sk === i.sk)) return
  local.intakeCategories.push(i)
  saveLocal(local)
}

export function updateIntakeCategory(sk: string, i: IntakeCategory): void {
  const local = loadLocal()
  const idx = local.intakeCategories.findIndex(x => x.sk === sk)
  if (idx >= 0) local.intakeCategories[idx] = i
  else local.intakeCategories.push(i)
  saveLocal(local)
}

export function deleteIntakeCategory(sk: string): void {
  const local = loadLocal()
  local.intakeCategories = local.intakeCategories.filter(x => x.sk !== sk)
  if (!local.deleted.intakeCategory.includes(sk)) local.deleted.intakeCategory.push(sk)
  saveLocal(local)
}

// --- CRUD: LoB
export function createLoB(l: LoB): void {
  const local = loadLocal()
  if (local.lobs.some(x => (x.lobId || '') === (l.lobId || ''))) return
  local.lobs.push(l)
  saveLocal(local)
}

export function updateLoB(lobId: string, l: LoB): void {
  const local = loadLocal()
  const idx = local.lobs.findIndex(x => (x.lobId || '') === lobId)
  if (idx >= 0) local.lobs[idx] = l
  else local.lobs.push(l)
  saveLocal(local)
}

export function deleteLoB(lobId: string): void {
  const local = loadLocal()
  local.lobs = local.lobs.filter(x => (x.lobId || '') !== lobId)
  if (!local.deleted.lob.includes(lobId)) local.deleted.lob.push(lobId)
  saveLocal(local)
}

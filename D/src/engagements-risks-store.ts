/**
 * Engagements and Risks stored in localStorage (CRUD).
 * Engagements = advisory touchpoints (meetings, workshops) linked to LoBs.
 * Risks = delivery/EP adoption risks with severity and status.
 */

const ENGAGEMENTS_KEY = 'advisory-engagements'
const RISKS_KEY = 'advisory-risks'

export const ENGAGEMENT_TYPES = ['Kickoff', 'Review', 'Steering', '1:1', 'Workshop', 'Other'] as const
export type EngagementType = (typeof ENGAGEMENT_TYPES)[number]

export type Engagement = {
  id: string
  date: string
  type: EngagementType
  lobId: string
  title: string
  attendees?: string
  notes?: string
  nextSteps?: string
}

export const RISK_SEVERITIES = ['High', 'Medium', 'Low'] as const
export const RISK_STATUSES = ['Open', 'Mitigating', 'Mitigated', 'Closed'] as const
export type RiskSeverity = (typeof RISK_SEVERITIES)[number]
export type RiskStatus = (typeof RISK_STATUSES)[number]

export type Risk = {
  id: string
  title: string
  description: string
  severity: RiskSeverity
  status: RiskStatus
  owner?: string
  lobId?: string
  cluster?: string
  mitigationNotes?: string
  dateRaised?: string
  dateClosed?: string
}

function loadEngagements(): Engagement[] {
  try {
    const raw = localStorage.getItem(ENGAGEMENTS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    }
  } catch (_) {}
  return []
}

function saveEngagements(data: Engagement[]) {
  try {
    localStorage.setItem(ENGAGEMENTS_KEY, JSON.stringify(data))
  } catch (_) {}
}

export function getEngagements(): Engagement[] {
  return loadEngagements().sort((a, b) => b.date.localeCompare(a.date))
}

export function getEngagementsByLob(lobId: string): Engagement[] {
  return getEngagements().filter(e => e.lobId === lobId)
}

export function createEngagement(e: Omit<Engagement, 'id'>): void {
  const list = loadEngagements()
  const id = 'eng-' + Date.now()
  list.push({ ...e, id })
  saveEngagements(list)
}

export function updateEngagement(id: string, e: Partial<Engagement>): void {
  const list = loadEngagements()
  const idx = list.findIndex(x => x.id === id)
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...e }
    saveEngagements(list)
  }
}

export function deleteEngagement(id: string): void {
  saveEngagements(loadEngagements().filter(x => x.id !== id))
}

function loadRisks(): Risk[] {
  try {
    const raw = localStorage.getItem(RISKS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    }
  } catch (_) {}
  return []
}

function saveRisks(data: Risk[]) {
  try {
    localStorage.setItem(RISKS_KEY, JSON.stringify(data))
  } catch (_) {}
}

export function getRisks(): Risk[] {
  return loadRisks()
}

export function getRisksByLob(lobId: string): Risk[] {
  return getRisks().filter(r => r.lobId === lobId)
}

export function createRisk(r: Omit<Risk, 'id'>): void {
  const list = loadRisks()
  const id = 'risk-' + Date.now()
  list.push({ ...r, id })
  saveRisks(list)
}

export function updateRisk(id: string, r: Partial<Risk>): void {
  const list = loadRisks()
  const idx = list.findIndex(x => x.id === id)
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...r }
    saveRisks(list)
  }
}

export function deleteRisk(id: string): void {
  saveRisks(loadRisks().filter(x => x.id !== id))
}

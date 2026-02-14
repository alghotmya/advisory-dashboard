import './style.css'
import { API_BASE } from './config'
import { getMinistries, getClusters, getIntakeCategories, getLoBs, getLoB, type Ministry, type Cluster, type IntakeCategory, type LoB } from './api'
import {
  mergeMinistries,
  mergeClusters,
  mergeIntakeCategories,
  mergeLoBs,
  createMinistry,
  updateMinistry,
  createCluster,
  updateCluster,
  createIntakeCategory,
  updateIntakeCategory,
  createLoB,
  updateLoB,
  deleteLoB,
  loadLocal
} from './entity-store'
import {
  getEngagements,
  getEngagementsByLob,
  createEngagement,
  updateEngagement,
  deleteEngagement,
  getRisks,
  getRisksByLob,
  createRisk,
  updateRisk,
  deleteRisk,
  ENGAGEMENT_TYPES,
  type EngagementType,
  RISK_SEVERITIES,
  RISK_STATUSES,
  type RiskSeverity,
  type RiskStatus
} from './engagements-risks-store'
import {
  getContacts,
  createContact,
  updateContact,
  deleteContact,
  type Contact
} from './contacts-store'

export type Capability = { capabilityId: string; domain: string; feature: string; Availability?: string; Notes?: string }

const EP_STATUS_OPTIONS = ['LIVE', 'ONBOARDING', 'MIGRATION_WIP', 'ON_HOLD', 'NOT_ON_EP'] as const

// Abbreviations with full form for advisory/CSM (Customer Success Manager) use
const ABBR: Record<string, string> = {
  LoB: 'Line of Business (Program Area)',
  EP: 'Enterprise Platform',
  CSM: 'Customer Success Manager',
  ITS: 'Infrastructure Technology Services',
  CAB: 'Central Agencies Board / Cabinet Office',
  EDU: 'Ministry of Education',
  MOH: 'Ministry of Health',
  MTO: 'Ministry of Transportation'
}
function abbr(key: string): string {
  return ABBR[key] ? `${key} (${ABBR[key]})` : key
}

// CSM-editable profile data (persisted in localStorage per LoB)
// Outcome fields aligned with best practices: capture what was agreed in the meeting, who owns it, priority, next steps, and dates.
export type Outcome = {
  id: string
  description: string
  status: 'Not started' | 'In progress' | 'Done'
  progress: number
  recommendation: string
  dateCaptured: string
  targetDate?: string
  owner?: string           // Who is responsible (e.g. CSM, LoB contact)
  priority?: 'High' | 'Medium' | 'Low'
  notesNextSteps?: string  // Notes / next steps for follow-up
  completedDate?: string   // When actually completed (for status = Done)
}
export type LoBProfileCSM = {
  roadmapAnalysis: string
  roadmapDescription: string
  platformCapabilities: string
  recommendations: string
  outcomes: Outcome[]
  intakeCategoryId?: string
  capabilityStates?: Record<string, 'included' | 'excluded'>
}

const CSM_STORAGE_KEY = (lobId: string) => `lob-csm-${lobId}`

function getLoBProfileCSM(lobId: string): LoBProfileCSM {
  try {
    const raw = localStorage.getItem(CSM_STORAGE_KEY(lobId))
    if (raw) {
      const parsed = JSON.parse(raw) as LoBProfileCSM
      return {
        roadmapAnalysis: parsed.roadmapAnalysis ?? '',
        roadmapDescription: parsed.roadmapDescription ?? '',
        platformCapabilities: parsed.platformCapabilities ?? '',
        recommendations: parsed.recommendations ?? '',
        outcomes: Array.isArray(parsed.outcomes) ? parsed.outcomes : [],
        intakeCategoryId: parsed.intakeCategoryId ?? '',
        capabilityStates: parsed.capabilityStates && typeof parsed.capabilityStates === 'object' ? parsed.capabilityStates : {}
      }
    }
  } catch (_) {}
  return {
    roadmapAnalysis: '',
    roadmapDescription: '',
    platformCapabilities: '',
    recommendations: '',
    outcomes: [],
    intakeCategoryId: '',
    capabilityStates: {}
  }
}

function saveLoBProfileCSM(lobId: string, data: LoBProfileCSM) {
  try {
    localStorage.setItem(CSM_STORAGE_KEY(lobId), JSON.stringify(data))
  } catch (_) {}
}

// Current data, filters, and view state
let state: {
  ministries: Ministry[]
  clusters: Cluster[]
  intakeCategories: IntakeCategory[]
  capabilities: Capability[]
  lobs: LoB[]
  filterMinistry: string
  filterCluster: string
  filterEpStatus: string
  filterIntakeCategory: string
  viewMode: 'list' | 'profile' | 'reports' | 'engagements' | 'risks' | 'clients'
  profileLobId: string | null
  profileLob: LoB | null
  reportType: 'portfolio' | 'ep-pipeline' | 'outcomes' | 'coverage' | 'intake' | null
  entityModal: 'none' | 'choose' | 'ministry' | 'cluster' | 'intake' | 'lob'
  entityEditId: string | null
  engagementModal: 'none' | 'form'
  engagementEditId: string | null
  engagementLobId: string | null
  riskModal: 'none' | 'form'
  riskEditId: string | null
  riskLobId: string | null
  contactModal: 'none' | 'form'
  contactEditId: string | null
  contactLobId: string | null
  contactMinistrySk: string | null
} = {
  ministries: [],
  clusters: [],
  intakeCategories: [],
  capabilities: [],
  lobs: [],
  filterMinistry: '',
  filterCluster: '',
  filterEpStatus: '',
  filterIntakeCategory: '',
  viewMode: 'list',
  profileLobId: null,
  profileLob: null,
  reportType: null,
  entityModal: 'none',
  entityEditId: null,
  engagementModal: 'none',
  engagementEditId: null,
  engagementLobId: null,
  riskModal: 'none',
  riskEditId: null,
  riskLobId: null,
  contactModal: 'none',
  contactEditId: null,
  contactLobId: null,
  contactMinistrySk: null
}

function renderShell(
  ministries: Ministry[],
  clusters: Cluster[],
  intakeCategories: IntakeCategory[],
  lobs: LoB[],
  filterMinistry: string,
  filterCluster: string,
  filterEpStatus: string,
  filterIntakeCategory: string,
  contentView: 'list' | 'profile' | 'reports' | 'engagements' | 'risks' | 'clients',
  profileLob: LoB | null
) {
  const liveCount = lobs.filter(l => l.epAdoptionStatus === 'LIVE').length
  const onboardingCount = lobs.filter(l => l.epAdoptionStatus === 'ONBOARDING').length

  const ministryOptions = ministries.map(m => `<option value="${m.sk}" ${filterMinistry === m.sk ? 'selected' : ''}>${m.name}</option>`).join('')
  const clusterOptions = clusters.map(c => `<option value="${c.sk}" ${filterCluster === c.sk ? 'selected' : ''}>${c.deliveryGroupName}</option>`).join('')
  const epStatusOptions = EP_STATUS_OPTIONS.map(s => `<option value="${s}" ${filterEpStatus === s ? 'selected' : ''}>${s}</option>`).join('')
  const intakeOptions = intakeCategories.map(i => `<option value="${i.sk}" ${filterIntakeCategory === i.sk ? 'selected' : ''}>${escapeHtml(i.name)}</option>`).join('')

  const tableRows = lobs.map(lob => {
    const lobId = (lob as LoB & { pk?: string }).lobId ?? (lob as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
    const csm = getLoBProfileCSM(lobId)
    const intakeName = csm.intakeCategoryId ? (intakeCategories.find(i => i.sk === csm.intakeCategoryId)?.name ?? csm.intakeCategoryId) : '—'
    return `<button type="button" class="table-row lob-row" data-lob-id="${String(lobId).replace(/"/g, '&quot;')}" aria-label="View ${(lob.programAreaName || '').replace(/"/g, '&quot;')} profile">
      <span>${escapeHtml(lob.programAreaName ?? '—')}</span>
      <span>${escapeHtml(lob.portfolioOwnerName ?? '—')}</span>
      <span>${escapeHtml(lob.deliveryGroupName ?? '—')}</span>
      <span>${escapeHtml(intakeName)}</span>
      <span>${lob.epGoLiveDate || lob.epTargetWindow || '—'}</span>
      <span class="status ${lob.epAdoptionStatus === 'LIVE' ? 'ok' : lob.epAdoptionStatus === 'ONBOARDING' ? 'warn' : ''}">${lob.epAdoptionStatus ?? '—'}</span>
    </button>`
  }).join('')

  const mainContent =
    contentView === 'profile' && profileLob && state.profileLobId
      ? renderProfileContent(profileLob, state.profileLobId)
      : contentView === 'reports'
        ? renderReportsContent(ministries, clusters, intakeCategories, lobs)
        : contentView === 'engagements'
          ? renderEngagementsContent(ministries, lobs)
          : contentView === 'risks'
            ? renderRisksContent(ministries, clusters, lobs)
            : contentView === 'clients'
              ? renderClientsContent(ministries, clusters, lobs)
              : `
      <section class="metrics">
        <div class="metric-card">
          <p class="metric-label">Ministries / Owners</p>
          <h2>${ministries.length}</h2>
          <span class="metric-meta">Portfolio owners in reference</span>
        </div>
        <div class="metric-card">
          <p class="metric-label">Clusters / ${abbr('ITS')}</p>
          <h2>${clusters.length}</h2>
          <span class="metric-meta">Delivery groups</span>
        </div>
        <div class="metric-card">
          <p class="metric-label">${abbr('LoB')}s</p>
          <h2>${lobs.length}</h2>
          <span class="metric-meta">Canonical LoB (Line of Business) profiles</span>
        </div>
        <div class="metric-card">
          <p class="metric-label">Live on ${abbr('EP')}</p>
          <h2>${liveCount}</h2>
          <span class="metric-meta positive">${onboardingCount} onboarding</span>
        </div>
      </section>

      <section class="content-grid">
        <div class="panel lob-panel">
          <div class="panel-header">
            <h3>${abbr('LoB')} Directory</h3>
          </div>
          <div class="filter-bar">
            <div class="filter-group">
              <label class="filter-label" for="filter-ministry">Ministry</label>
              <select id="filter-ministry" class="filter-select" aria-label="Filter by ministry">
                <option value="">All ministries</option>
                ${ministryOptions}
              </select>
            </div>
            <div class="filter-group">
              <label class="filter-label" for="filter-cluster">Cluster / Division</label>
              <select id="filter-cluster" class="filter-select" aria-label="Filter by cluster">
                <option value="">All clusters</option>
                ${clusterOptions}
              </select>
            </div>
            <div class="filter-group filter-group-ep">
              <label class="filter-label" for="filter-ep-status">${abbr('EP')} adoption status</label>
              <select id="filter-ep-status" class="filter-select" aria-label="Filter by EP adoption status">
                <option value="">All statuses</option>
                ${epStatusOptions}
              </select>
            </div>
            <div class="filter-group">
              <label class="filter-label" for="filter-intake-category">Intake category</label>
              <select id="filter-intake-category" class="filter-select" aria-label="Filter by intake category">
                <option value="">All intake categories</option>
                ${intakeOptions}
              </select>
            </div>
          </div>
          <div class="table lob-table table-lob-directory">
            <div class="table-row table-head">
              <span>Program Area (${abbr('LoB')})</span>
              <span>Ministry</span>
              <span>Cluster / Division</span>
              <span>Intake category</span>
              <span>Go-live / Target</span>
              <span>${abbr('EP')} Status</span>
            </div>
            ${tableRows}
          </div>
          <p class="panel-footer">Showing ${lobs.length} LoB${lobs.length !== 1 ? 's' : ''}. Click a row to open the LoB profile.</p>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h3>Reference data</h3>
          </div>
          <div class="task-list">
            <div class="task task-with-actions">
              <div class="task-title">Ministries</div>
              <div class="task-meta">${ministries.length} portfolio owners (from REF#MINISTRY)</div>
              <button type="button" class="button small entity-open-type" data-type="ministry">Add Ministry</button>
            </div>
            <div class="task task-with-actions">
              <div class="task-title">Clusters & ITS</div>
              <div class="task-meta">${clusters.length} delivery groups (from REF#CLUSTER)</div>
              <button type="button" class="button small entity-open-type" data-type="cluster">Add Cluster</button>
            </div>
            <div class="task task-with-actions">
              <div class="task-title">Intake categories</div>
              <div class="task-meta">${intakeCategories.length} categories</div>
              <button type="button" class="button small entity-open-type" data-type="intake">Add Intake category</button>
            </div>
            <div class="task">
              <div class="task-title">${abbr('LoB')}s</div>
              <div class="task-meta">${lobs.length} canonical Program Areas (LOB#…). Use “Add entity” above to create.</div>
            </div>
            <div class="task">
              <div class="task-title">API</div>
              <div class="task-meta">${API_BASE}</div>
            </div>
          </div>
        </div>
      </section>`

  const topbarTitle =
    contentView === 'profile' && profileLob
      ? (profileLob.programAreaName ?? `${abbr('LoB')} Profile`)
      : contentView === 'reports'
        ? (state.reportType ? `Reports · ${reportTypeLabel(state.reportType)}` : 'Reports')
        : contentView === 'engagements'
          ? 'Engagements'
          : contentView === 'risks'
            ? 'Risks'
            : contentView === 'clients'
              ? 'Clients'
              : `${abbr('LoB')} Portfolio Overview`

  return `
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">Advisory Dashboard</div>
      <nav class="nav">
        <a class="nav-item ${contentView === 'list' ? 'active' : ''}" href="#" data-nav="overview">Overview</a>
        <a class="nav-item ${contentView === 'clients' ? 'active' : ''}" href="#" data-nav="clients">Clients</a>
        <a class="nav-item ${contentView === 'engagements' ? 'active' : ''}" href="#" data-nav="engagements">Engagements</a>
        <a class="nav-item ${contentView === 'risks' ? 'active' : ''}" href="#" data-nav="risks">Risks</a>
        <a class="nav-item ${contentView === 'reports' ? 'active' : ''}" href="#" data-nav="reports">Reports</a>
        <a class="nav-item" href="/docs.html" target="_blank" rel="noopener">Documentation</a>
        <a class="nav-item" href="#">Settings</a>
      </nav>
      <div class="sidebar-footer">
        <div class="advisor">
          <div class="avatar">EA</div>
          <div>
            <div class="advisor-name">Elena Adams</div>
            <div class="advisor-role">Principal Advisor</div>
          </div>
        </div>
      </div>
    </aside>

    <main class="main">
      <div class="main-inner">
        <header class="topbar">
          <div>
            <p class="eyebrow">Advisory Dashboard</p>
            ${contentView === 'profile' ? '<button type="button" class="button button-back" id="back-to-directory">← Back to directory</button>' : ''}
            ${contentView === 'reports' && state.reportType ? '<button type="button" class="button button-back" id="back-to-reports">← Back to reports</button>' : ''}
            ${contentView === 'list' ? `<h1>${topbarTitle}</h1><p class="subtext">Ministries, clusters, and Program Areas (${abbr('LoB')}s) from the canonical System of Record.</p>` : ''}
            ${contentView === 'profile' ? '<p class="subtext">LoB profile · advisory and CSM notes</p>' : ''}
            ${contentView === 'reports' ? `<h1>${topbarTitle}</h1><p class="subtext">Summary reports and portfolio analytics.</p>` : ''}
            ${contentView === 'engagements' ? `<h1>${topbarTitle}</h1><p class="subtext">Advisory touchpoints: meetings, workshops, reviews.</p>` : ''}
            ${contentView === 'risks' ? `<h1>${topbarTitle}</h1><p class="subtext">Delivery and EP adoption risks.</p>` : ''}
            ${contentView === 'clients' ? `<h1>${topbarTitle}</h1><p class="subtext">Client organizations and key contacts.</p>` : ''}
            </p>
          </div>
          <div class="topbar-actions">
            ${contentView === 'reports' && state.reportType === 'portfolio' ? '<button class="button ghost" type="button" id="btn-download-report">Download CSV</button>' : ''}
            ${contentView === 'clients' ? '<button class="button primary" type="button" id="btn-add-contact">Add contact</button>' : ''}
            ${contentView === 'engagements' ? '<button class="button primary" type="button" id="btn-add-engagement">Add engagement</button>' : ''}
            ${contentView === 'risks' ? '<button class="button primary" type="button" id="btn-add-risk">Add risk</button>' : ''}
            ${contentView === 'list' || contentView === 'profile' ? '<button class="button ghost" type="button">Download report</button>' : ''}
            ${contentView === 'list' || contentView === 'profile' ? '<button class="button primary" type="button" id="btn-add-entity">Add entity</button>' : ''}
          </div>
        </header>

        ${mainContent}
      </div>
    </main>
    ${state.entityModal !== 'none' ? renderEntityModal() : ''}
    ${state.engagementModal !== 'none' ? renderEngagementModal(ministries, lobs) : ''}
    ${state.riskModal !== 'none' ? renderRiskModal(ministries, clusters, lobs) : ''}
    ${state.contactModal !== 'none' ? renderContactModal(ministries, lobs) : ''}
  </div>
  `
}

function reportTypeLabel(t: 'portfolio' | 'ep-pipeline' | 'outcomes' | 'coverage' | 'intake'): string {
  const labels: Record<string, string> = {
    portfolio: 'LoB portfolio summary',
    'ep-pipeline': 'EP adoption pipeline',
    outcomes: 'Outcomes summary',
    coverage: 'Ministry / Cluster coverage',
    intake: 'Intake category distribution'
  }
  return labels[t] ?? t
}

/** Build data for a horizontal bar chart; maxVal defaults to max of values. */
function renderBarChart(
  items: { label: string; value: number; className?: string }[],
  maxVal?: number
): string {
  const max = maxVal ?? Math.max(1, ...items.map(i => i.value))
  return items
    .map(
      i => `
    <div class="report-bar-item">
      <span class="report-bar-label">${escapeHtml(i.label)}</span>
      <div class="report-bar-track"><div class="report-bar-fill ${i.className ?? ''}" style="width: ${Math.round((i.value / max) * 100)}%"></div></div>
      <span class="report-bar-value">${i.value}</span>
    </div>`
    )
    .join('')
}

/** Donut chart using CSS conic-gradient (segments: label, value, color). */
function renderDonutChart(segments: { label: string; value: number; color: string }[]): string {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  let deg = 0
  const conicParts = segments
    .map(x => {
      const pct = (x.value / total) * 100
      const next = deg + pct
      const part = `${x.color} ${deg}deg ${next}deg`
      deg = next
      return part
    })
    .join(', ')
  const style = conicParts ? `background: conic-gradient(${conicParts});` : ''
  const legend = segments
    .map(s => `<span class="report-donut-legend-item"><span class="report-donut-dot" style="background:${s.color}"></span>${escapeHtml(s.label)} (${s.value})</span>`)
    .join('')
  return `
  <div class="report-donut-wrap">
    <div class="report-donut" style="${style}"></div>
    <div class="report-donut-legend">${legend}</div>
  </div>`
}

function renderReportsContent(ministries: Ministry[], clusters: Cluster[], intakeCategories: IntakeCategory[], lobs: LoB[]) {
  const { reportType } = state
  const liveCount = lobs.filter(l => l.epAdoptionStatus === 'LIVE').length
  const onboardingCount = lobs.filter(l => l.epAdoptionStatus === 'ONBOARDING').length

  if (!reportType) {
    const byEpStatus = EP_STATUS_OPTIONS.map(s => ({
      label: s,
      value: lobs.filter(l => l.epAdoptionStatus === s).length,
      className: s === 'LIVE' ? 'bar-ok' : s === 'ONBOARDING' ? 'bar-warn' : ''
    }))
    const byMinistry = ministries
      .map(m => ({ label: m.name.length > 22 ? m.name.slice(0, 22) + '…' : m.name, value: lobs.filter(l => l.portfolioOwnerCode === m.sk).length }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)
    const byCluster = clusters
      .map(c => ({ label: (c.deliveryGroupName ?? '').length > 22 ? (c.deliveryGroupName ?? '').slice(0, 22) + '…' : (c.deliveryGroupName ?? ''), value: lobs.filter(l => l.deliveryGroupCode === c.sk).length }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)
    const donutEp = [
      { label: 'LIVE', value: liveCount, color: '#22c55e' },
      { label: 'ONBOARDING', value: onboardingCount, color: '#eab308' },
      { label: 'Other', value: lobs.length - liveCount - onboardingCount, color: '#94a3b8' }
    ].filter(x => x.value > 0)
    return `
    <section class="reports-section">
      <h2 class="reports-heading">Dashboard</h2>
      <p class="reports-intro">Quick view of portfolio and EP adoption. Click a report below for full data and download.</p>
      <div class="report-dashboard-widgets">
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">LoBs by EP status</h3>
          <div class="report-bar-chart">${renderBarChart(byEpStatus)}</div>
        </div>
        <div class="report-widget report-widget-donut">
          <h3 class="report-widget-title">EP adoption</h3>
          ${donutEp.length ? renderDonutChart(donutEp) : '<p class="report-widget-empty">No data</p>'}
        </div>
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">Top ministries (LoB count)</h3>
          <div class="report-bar-chart">${renderBarChart(byMinistry)}</div>
        </div>
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">Top clusters (LoB count)</h3>
          <div class="report-bar-chart">${renderBarChart(byCluster)}</div>
        </div>
      </div>
      <h2 class="reports-heading reports-heading-secondary">Choose a report</h2>
      <p class="reports-intro">Select a report to view full tables and download CSV where available.</p>
      <div class="report-cards">
        <button type="button" class="report-card" data-report="portfolio">
          <span class="report-card-title">LoB portfolio summary</span>
          <span class="report-card-meta">Counts by ministry, cluster, EP status. Full table + download.</span>
        </button>
        <button type="button" class="report-card" data-report="ep-pipeline">
          <span class="report-card-title">EP adoption pipeline</span>
          <span class="report-card-meta">LoBs by EP status (LIVE, ONBOARDING, etc.) and target dates.</span>
        </button>
        <button type="button" class="report-card" data-report="outcomes">
          <span class="report-card-title">Outcomes summary</span>
          <span class="report-card-meta">Outcomes across LoBs: status, priority, owner.</span>
        </button>
        <button type="button" class="report-card" data-report="coverage">
          <span class="report-card-title">Ministry / Cluster coverage</span>
          <span class="report-card-meta">LoBs per ministry and cluster; gaps.</span>
        </button>
        <button type="button" class="report-card" data-report="intake">
          <span class="report-card-title">Intake category distribution</span>
          <span class="report-card-meta">LoBs per intake category.</span>
        </button>
      </div>
    </section>`
  }

  if (reportType === 'portfolio') {
    const byMinistry = new Map<string, number>()
    const byCluster = new Map<string, number>()
    const byEpStatus = new Map<string, number>()
    for (const l of lobs) {
      const m = l.portfolioOwnerCode ?? '—'
      byMinistry.set(m, (byMinistry.get(m) ?? 0) + 1)
      const c = l.deliveryGroupCode ?? '—'
      byCluster.set(c, (byCluster.get(c) ?? 0) + 1)
      const s = l.epAdoptionStatus ?? '—'
      byEpStatus.set(s, (byEpStatus.get(s) ?? 0) + 1)
    }
    const epBarData = EP_STATUS_OPTIONS.map(s => ({
      label: s,
      value: byEpStatus.get(s) ?? 0,
      className: s === 'LIVE' ? 'bar-ok' : s === 'ONBOARDING' ? 'bar-warn' : ''
    }))
    const topMinistryBar = ministries
      .map(m => ({ label: m.name.length > 20 ? m.name.slice(0, 20) + '…' : m.name, value: byMinistry.get(m.sk) ?? 0 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8)
    const donutEp = [
      { label: 'LIVE', value: liveCount, color: '#22c55e' },
      { label: 'ONBOARDING', value: onboardingCount, color: '#eab308' },
      { label: 'Other', value: lobs.length - liveCount - onboardingCount, color: '#94a3b8' }
    ].filter(x => x.value > 0)
    const epRows = EP_STATUS_OPTIONS.map(s => `<tr><td>${s}</td><td>${byEpStatus.get(s) ?? 0}</td></tr>`).join('')
    const ministryRows = ministries.slice(0, 15).map(m => `<tr><td>${escapeHtml(m.name)}</td><td>${byMinistry.get(m.sk) ?? 0}</td></tr>`).join('')
    const clusterRows = clusters.slice(0, 15).map(c => `<tr><td>${escapeHtml(c.deliveryGroupName ?? '')}</td><td>${byCluster.get(c.sk) ?? 0}</td></tr>`).join('')
    const tableRows = lobs.map(l => `
      <tr>
        <td>${escapeHtml(l.programAreaName ?? '—')}</td>
        <td>${escapeHtml(l.portfolioOwnerName ?? '—')}</td>
        <td>${escapeHtml(l.deliveryGroupName ?? '—')}</td>
        <td>${l.epGoLiveDate || l.epTargetWindow || '—'}</td>
        <td class="status ${l.epAdoptionStatus === 'LIVE' ? 'ok' : l.epAdoptionStatus === 'ONBOARDING' ? 'warn' : ''}">${l.epAdoptionStatus ?? '—'}</td>
      </tr>`).join('')
    return `
    <section class="reports-section">
      <div class="report-metrics">
        <div class="metric-card">
          <p class="metric-label">Total ${abbr('LoB')}s</p>
          <h2>${lobs.length}</h2>
        </div>
        <div class="metric-card">
          <p class="metric-label">Live on ${abbr('EP')}</p>
          <h2>${liveCount}</h2>
          <span class="metric-meta positive">${onboardingCount} onboarding</span>
        </div>
        <div class="metric-card">
          <p class="metric-label">Ministries</p>
          <h2>${ministries.length}</h2>
        </div>
        <div class="metric-card">
          <p class="metric-label">Clusters</p>
          <h2>${clusters.length}</h2>
        </div>
      </div>
      <div class="report-dashboard-widgets">
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">By EP adoption status</h3>
          <div class="report-bar-chart">${renderBarChart(epBarData)}</div>
        </div>
        <div class="report-widget report-widget-donut">
          <h3 class="report-widget-title">EP adoption</h3>
          ${donutEp.length ? renderDonutChart(donutEp) : '<p class="report-widget-empty">No data</p>'}
        </div>
        <div class="report-widget report-widget-bar report-widget-wide">
          <h3 class="report-widget-title">Top ministries by LoB count</h3>
          <div class="report-bar-chart">${renderBarChart(topMinistryBar)}</div>
        </div>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">By EP adoption status (table)</h3>
        <table class="report-table">
          <thead><tr><th>Status</th><th>Count</th></tr></thead>
          <tbody>${epRows}</tbody>
        </table>
      </div>
      <div class="report-panel-grid">
        <div class="panel report-panel">
          <h3 class="report-panel-title">LoBs by ministry (top 15)</h3>
          <table class="report-table">
            <thead><tr><th>Ministry</th><th>Count</th></tr></thead>
            <tbody>${ministryRows}</tbody>
          </table>
        </div>
        <div class="panel report-panel">
          <h3 class="report-panel-title">LoBs by cluster (top 15)</h3>
          <table class="report-table">
            <thead><tr><th>Cluster</th><th>Count</th></tr></thead>
            <tbody>${clusterRows}</tbody>
          </table>
        </div>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">Full ${abbr('LoB')} list</h3>
        <div class="report-table-wrap">
          <table class="report-table report-table-wide">
            <thead>
              <tr><th>Program Area</th><th>Ministry</th><th>Cluster</th><th>Go-live / Target</th><th>EP Status</th></tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
      </div>
    </section>`
  }

  if (reportType === 'ep-pipeline') {
    const byStatus = EP_STATUS_OPTIONS.map(s => ({ status: s, count: lobs.filter(l => l.epAdoptionStatus === s).length }))
    const barData = byStatus.map(({ status, count }) => ({
      label: status,
      value: count,
      className: status === 'LIVE' ? 'bar-ok' : status === 'ONBOARDING' ? 'bar-warn' : ''
    }))
    const donutEp = [
      { label: 'LIVE', value: liveCount, color: '#22c55e' },
      { label: 'ONBOARDING', value: onboardingCount, color: '#eab308' },
      { label: 'Other', value: lobs.length - liveCount - onboardingCount, color: '#94a3b8' }
    ].filter(x => x.value > 0)
    const pipelineRows = byStatus.map(({ status, count }) => `<tr><td class="status ${status === 'LIVE' ? 'ok' : status === 'ONBOARDING' ? 'warn' : ''}">${status}</td><td>${count}</td></tr>`).join('')
    const listRows = lobs.map(l => `<tr><td>${escapeHtml(l.programAreaName ?? '—')}</td><td>${escapeHtml(l.portfolioOwnerName ?? '—')}</td><td>${l.epGoLiveDate || l.epTargetWindow || '—'}</td><td class="status ${l.epAdoptionStatus === 'LIVE' ? 'ok' : l.epAdoptionStatus === 'ONBOARDING' ? 'warn' : ''}">${l.epAdoptionStatus ?? '—'}</td></tr>`).join('')
    return `
    <section class="reports-section">
      <div class="report-metrics">
        <div class="metric-card"><p class="metric-label">LIVE</p><h2>${liveCount}</h2></div>
        <div class="metric-card"><p class="metric-label">ONBOARDING</p><h2>${onboardingCount}</h2></div>
        <div class="metric-card"><p class="metric-label">Other</p><h2>${lobs.length - liveCount - onboardingCount}</h2></div>
      </div>
      <div class="report-dashboard-widgets">
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">Pipeline by status</h3>
          <div class="report-bar-chart">${renderBarChart(barData)}</div>
        </div>
        <div class="report-widget report-widget-donut">
          <h3 class="report-widget-title">EP adoption</h3>
          ${donutEp.length ? renderDonutChart(donutEp) : '<p class="report-widget-empty">No data</p>'}
        </div>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">Pipeline by status</h3>
        <table class="report-table"><thead><tr><th>EP Status</th><th>Count</th></tr></thead><tbody>${pipelineRows}</tbody></table>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">All LoBs</h3>
        <div class="report-table-wrap">
          <table class="report-table report-table-wide">
            <thead><tr><th>Program Area</th><th>Ministry</th><th>Go-live / Target</th><th>EP Status</th></tr></thead>
            <tbody>${listRows}</tbody>
          </table>
        </div>
      </div>
    </section>`
  }

  if (reportType === 'outcomes') {
    let totalOutcomes = 0
    const byStatus = { 'Not started': 0, 'In progress': 0, Done: 0 }
    const outcomeRows: string[] = []
    for (const l of lobs) {
      const id = (l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
      const csm = getLoBProfileCSM(id)
      for (const o of csm.outcomes) {
        totalOutcomes++
        byStatus[o.status] = (byStatus[o.status] ?? 0) + 1
        const desc = o.description || '—'
        outcomeRows.push(`<tr><td>${escapeHtml(l.programAreaName ?? '—')}</td><td>${escapeHtml(desc.length > 60 ? desc.slice(0, 60) + '…' : desc)}</td><td>${o.status}</td><td>${o.priority ?? '—'}</td><td>${escapeHtml(o.owner ?? '—')}</td></tr>`)
      }
    }
    const summaryRows = (['Not started', 'In progress', 'Done'] as const).map(s => `<tr><td>${s}</td><td>${byStatus[s] ?? 0}</td></tr>`).join('')
    const outcomeBarData = [
      { label: 'Not started', value: byStatus['Not started'] ?? 0, className: 'bar-neutral' },
      { label: 'In progress', value: byStatus['In progress'] ?? 0, className: 'bar-warn' },
      { label: 'Done', value: byStatus.Done ?? 0, className: 'bar-ok' }
    ]
    const donutOutcomes = [
      { label: 'Not started', value: byStatus['Not started'] ?? 0, color: '#94a3b8' },
      { label: 'In progress', value: byStatus['In progress'] ?? 0, color: '#eab308' },
      { label: 'Done', value: byStatus.Done ?? 0, color: '#22c55e' }
    ].filter(x => x.value > 0)
    return `
    <section class="reports-section">
      <div class="report-metrics">
        <div class="metric-card"><p class="metric-label">Total outcomes</p><h2>${totalOutcomes}</h2></div>
        <div class="metric-card"><p class="metric-label">Not started</p><h2>${byStatus['Not started'] ?? 0}</h2></div>
        <div class="metric-card"><p class="metric-label">In progress</p><h2>${byStatus['In progress'] ?? 0}</h2></div>
        <div class="metric-card"><p class="metric-label">Done</p><h2>${byStatus.Done ?? 0}</h2></div>
      </div>
      <div class="report-dashboard-widgets">
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">Outcomes by status</h3>
          <div class="report-bar-chart">${renderBarChart(outcomeBarData)}</div>
        </div>
        <div class="report-widget report-widget-donut">
          <h3 class="report-widget-title">Status mix</h3>
          ${donutOutcomes.length ? renderDonutChart(donutOutcomes) : '<p class="report-widget-empty">No outcomes</p>'}
        </div>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">By status (table)</h3>
        <table class="report-table"><thead><tr><th>Status</th><th>Count</th></tr></thead><tbody>${summaryRows}</tbody></table>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">Outcomes list</h3>
        <div class="report-table-wrap">
          <table class="report-table report-table-wide">
            <thead><tr><th>LoB</th><th>Description</th><th>Status</th><th>Priority</th><th>Owner</th></tr></thead>
            <tbody>${outcomeRows.length ? outcomeRows.join('') : '<tr><td colspan="5">No outcomes recorded.</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    </section>`
  }

  if (reportType === 'coverage') {
    const byMinistry = new Map<string, number>()
    const byCluster = new Map<string, number>()
    for (const l of lobs) {
      byMinistry.set(l.portfolioOwnerCode ?? '—', (byMinistry.get(l.portfolioOwnerCode ?? '—') ?? 0) + 1)
      byCluster.set(l.deliveryGroupCode ?? '—', (byCluster.get(l.deliveryGroupCode ?? '—') ?? 0) + 1)
    }
    const ministryBar = ministries
      .map(m => ({ label: m.name.length > 18 ? m.name.slice(0, 18) + '…' : m.name, value: byMinistry.get(m.sk) ?? 0 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
    const clusterBar = clusters
      .map(c => ({ label: (c.deliveryGroupName ?? '').length > 18 ? (c.deliveryGroupName ?? '').slice(0, 18) + '…' : (c.deliveryGroupName ?? ''), value: byCluster.get(c.sk) ?? 0 }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
    const ministryRows = ministries.map(m => `<tr><td>${escapeHtml(m.name)}</td><td>${byMinistry.get(m.sk) ?? 0}</td></tr>`).join('')
    const clusterRows = clusters.map(c => `<tr><td>${escapeHtml(c.deliveryGroupName ?? '')}</td><td>${byCluster.get(c.sk) ?? 0}</td></tr>`).join('')
    return `
    <section class="reports-section">
      <div class="report-dashboard-widgets">
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">LoBs per ministry (top 10)</h3>
          <div class="report-bar-chart">${renderBarChart(ministryBar)}</div>
        </div>
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">LoBs per cluster (top 10)</h3>
          <div class="report-bar-chart">${renderBarChart(clusterBar)}</div>
        </div>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">LoBs per ministry</h3>
        <div class="report-table-wrap">
          <table class="report-table"><thead><tr><th>Ministry</th><th>LoB count</th></tr></thead><tbody>${ministryRows}</tbody></table>
        </div>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">LoBs per cluster</h3>
        <div class="report-table-wrap">
          <table class="report-table"><thead><tr><th>Cluster</th><th>LoB count</th></tr></thead><tbody>${clusterRows}</tbody></table>
        </div>
      </div>
    </section>`
  }

  if (reportType === 'intake') {
    const byIntake = new Map<string, number>()
    for (const l of lobs) {
      const id = (l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
      const csm = getLoBProfileCSM(id)
      const key = csm.intakeCategoryId ? (intakeCategories.find(i => i.sk === csm.intakeCategoryId)?.name ?? csm.intakeCategoryId) : 'Not set'
      byIntake.set(key, (byIntake.get(key) ?? 0) + 1)
    }
    const intakeSorted = Array.from(byIntake.entries()).sort((a, b) => b[1] - a[1])
    const intakeBar = intakeSorted.slice(0, 8).map(([name, count]) => ({
      label: name.length > 24 ? name.slice(0, 24) + '…' : name,
      value: count
    }))
    const colors = ['#1d4ed8', '#22c55e', '#eab308', '#f97316', '#8b5cf6', '#ec4899', '#06b6d4', '#94a3b8']
    const donutIntake = intakeSorted.slice(0, 6).map(([name, count], i) => ({
      label: name.length > 12 ? name.slice(0, 12) + '…' : name,
      value: count,
      color: colors[i % colors.length]
    }))
    const intakeRows = intakeSorted.map(([name, count]) => `<tr><td>${escapeHtml(name)}</td><td>${count}</td></tr>`).join('')
    return `
    <section class="reports-section">
      <div class="report-dashboard-widgets">
        <div class="report-widget report-widget-bar">
          <h3 class="report-widget-title">LoBs by intake category (top 8)</h3>
          <div class="report-bar-chart">${renderBarChart(intakeBar)}</div>
        </div>
        <div class="report-widget report-widget-donut">
          <h3 class="report-widget-title">Distribution</h3>
          ${donutIntake.length ? renderDonutChart(donutIntake) : '<p class="report-widget-empty">No intake data</p>'}
        </div>
      </div>
      <div class="panel report-panel">
        <h3 class="report-panel-title">LoBs by intake category (table)</h3>
        <table class="report-table"><thead><tr><th>Intake category</th><th>Count</th></tr></thead><tbody>${intakeRows}</tbody></table>
      </div>
    </section>`
  }

  return ''
}

function renderEngagementsContent(_ministries: Ministry[], lobs: LoB[]) {
  const engagements = getEngagements()
  const lobName = (lobId: string) => lobs.find(l => ((l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? '') === lobId)?.programAreaName ?? lobId
  const rows = engagements.map(e => `
    <tr class="engagement-row" data-engagement-id="${e.id}">
      <td>${e.date.slice(0, 10)}</td>
      <td>${e.type}</td>
      <td>${escapeHtml(lobName(e.lobId))}</td>
      <td>${escapeHtml(e.title)}</td>
      <td><button type="button" class="button small engagement-edit" data-engagement-id="${e.id}">Edit</button> <button type="button" class="button small engagement-delete" data-engagement-id="${e.id}">Delete</button></td>
    </tr>`).join('')
  return `
  <section class="reports-section engagements-section">
    <div class="panel report-panel">
      <h3 class="report-panel-title">All engagements</h3>
      <p class="reports-intro">Advisory touchpoints: kickoffs, reviews, workshops. Add via button above or from a LoB profile.</p>
      <div class="report-table-wrap">
        <table class="report-table report-table-wide">
          <thead><tr><th>Date</th><th>Type</th><th>LoB</th><th>Title</th><th>Actions</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="5">No engagements yet. Click “Add engagement” to add one.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  </section>`
}

function renderRisksContent(_ministries: Ministry[], _clusters: Cluster[], lobs: LoB[]) {
  const risks = getRisks()
  const openRisks = risks.filter(r => r.status === 'Open' || r.status === 'Mitigating')
  const bySeverity = { High: openRisks.filter(r => r.severity === 'High').length, Medium: openRisks.filter(r => r.severity === 'Medium').length, Low: openRisks.filter(r => r.severity === 'Low').length }
  const lobName = (lobId: string) => lobs.find(l => ((l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? '') === lobId)?.programAreaName ?? lobId
  const severityClass = (s: RiskSeverity) => s === 'High' ? 'severity-high' : s === 'Medium' ? 'severity-medium' : 'severity-low'
  const rows = risks.map(r => `
    <tr class="risk-row" data-risk-id="${r.id}">
      <td>${escapeHtml(r.title)}</td>
      <td class="${severityClass(r.severity)}">${r.severity}</td>
      <td>${r.status}</td>
      <td>${r.lobId ? escapeHtml(lobName(r.lobId)) : '—'}</td>
      <td>${escapeHtml(r.owner ?? '—')}</td>
      <td><button type="button" class="button small risk-edit" data-risk-id="${r.id}">Edit</button> <button type="button" class="button small risk-delete" data-risk-id="${r.id}">Delete</button></td>
    </tr>`).join('')
  const widgetBars = renderBarChart([
    { label: 'High', value: bySeverity.High, className: 'bar-high' },
    { label: 'Medium', value: bySeverity.Medium, className: 'bar-warn' },
    { label: 'Low', value: bySeverity.Low, className: 'bar-ok' }
  ])
  return `
  <section class="reports-section risks-section">
    <div class="report-dashboard-widgets">
      <div class="report-widget report-widget-bar">
        <h3 class="report-widget-title">Open risks by severity</h3>
        <div class="report-bar-chart">${widgetBars}</div>
      </div>
    </div>
    <div class="panel report-panel">
      <h3 class="report-panel-title">Risk register</h3>
      <p class="reports-intro">Delivery and EP adoption risks. Add via button above or from a LoB profile.</p>
      <div class="report-table-wrap">
        <table class="report-table report-table-wide">
          <thead><tr><th>Title</th><th>Severity</th><th>Status</th><th>LoB</th><th>Owner</th><th>Actions</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6">No risks yet. Click “Add risk” to add one.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  </section>`
}

function renderClientsContent(ministries: Ministry[], clusters: Cluster[], lobs: LoB[]) {
  const byMinistry = new Map<string, number>()
  const byCluster = new Map<string, number>()
  for (const l of lobs) {
    const m = l.portfolioOwnerCode ?? '—'
    byMinistry.set(m, (byMinistry.get(m) ?? 0) + 1)
    const c = l.deliveryGroupCode ?? '—'
    byCluster.set(c, (byCluster.get(c) ?? 0) + 1)
  }
  const lobName = (lobId: string) => lobs.find(l => ((l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? '') === lobId)?.programAreaName ?? lobId
  const ministryName = (sk: string) => ministries.find(m => m.sk === sk)?.name ?? sk
  const ministryCards = ministries.map(m => {
    const count = byMinistry.get(m.sk) ?? 0
    return `
    <div class="client-org-card">
      <div class="client-org-name">${escapeHtml(m.name)}</div>
      <div class="client-org-meta">Code: ${escapeHtml(m.sk)} · ${count} LoB${count !== 1 ? 's' : ''}</div>
      <button type="button" class="button ghost client-view-lobs" data-filter-type="ministry" data-filter-value="${escapeHtml(m.sk)}">View LoBs</button>
    </div>`
  }).join('')
  const clusterCards = clusters.map(c => {
    const count = byCluster.get(c.sk) ?? 0
    return `
    <div class="client-org-card">
      <div class="client-org-name">${escapeHtml(c.deliveryGroupName ?? '')}</div>
      <div class="client-org-meta">Code: ${escapeHtml(c.sk)} · ${count} LoB${count !== 1 ? 's' : ''}</div>
      <button type="button" class="button ghost client-view-lobs" data-filter-type="cluster" data-filter-value="${escapeHtml(c.sk)}">View LoBs</button>
    </div>`
  }).join('')
  const contacts = getContacts()
  const contactRows = contacts.map(c => `
    <tr class="contact-row" data-contact-id="${c.id}">
      <td>${escapeHtml(c.name)}</td>
      <td>${escapeHtml(c.role)}</td>
      <td>${escapeHtml(c.email)}</td>
      <td>${c.lobId ? escapeHtml(lobName(c.lobId)) : '—'}</td>
      <td>${c.ministrySk ? escapeHtml(ministryName(c.ministrySk)) : '—'}</td>
      <td><button type="button" class="button small contact-edit" data-contact-id="${c.id}">Edit</button> <button type="button" class="button small contact-delete" data-contact-id="${c.id}">Delete</button></td>
    </tr>`).join('')
  return `
  <section class="reports-section clients-section">
    <h2 class="reports-heading">Client organizations</h2>
    <p class="reports-intro">Ministries and clusters you serve. Use “View LoBs” to see Program Areas for that organization.</p>
    <div class="client-org-grid">
      <div class="client-org-group">
        <h3 class="client-org-group-title">Ministries (portfolio owners)</h3>
        <div class="client-org-cards">${ministryCards}</div>
      </div>
      <div class="client-org-group">
        <h3 class="client-org-group-title">Clusters / delivery groups</h3>
        <div class="client-org-cards">${clusterCards}</div>
      </div>
    </div>
    <h2 class="reports-heading reports-heading-secondary">Key contacts</h2>
    <p class="reports-intro">People linked to a LoB or ministry. Add contacts via the button above or from a LoB profile.</p>
    <div class="panel report-panel">
      <div class="report-table-wrap">
        <table class="report-table report-table-wide">
          <thead><tr><th>Name</th><th>Role</th><th>Email</th><th>LoB</th><th>Ministry</th><th>Actions</th></tr></thead>
          <tbody>${contactRows || '<tr><td colspan="6">No contacts yet. Click “Add contact” to add one.</td></tr>'}</tbody>
        </table>
      </div>
    </div>
  </section>`
}

function renderContactModal(ministries: Ministry[], lobs: LoB[]): string {
  const { contactEditId, contactLobId, contactMinistrySk } = state
  const isEdit = !!contactEditId
  const contacts = getContacts()
  const contact: Contact | null = isEdit ? (contacts.find(c => c.id === contactEditId) ?? null) : null
  const lobOpts = lobs.map(l => {
    const id = (l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
    const sel = (contact?.lobId ?? contactLobId) === id ? ' selected' : ''
    return `<option value="${id}"${sel}>${escapeHtml(l.programAreaName ?? id)}</option>`
  }).join('')
  const ministryOpts = ministries.map(m => {
    const sel = (contact?.ministrySk ?? contactMinistrySk) === m.sk ? ' selected' : ''
    return `<option value="${m.sk}"${sel}>${escapeHtml(m.name)}</option>`
  }).join('')
  return `
  <div class="entity-modal-overlay" id="contact-modal-overlay">
    <div class="entity-modal entity-modal-wide">
      <h2 class="entity-modal-title">${isEdit ? 'Edit contact' : 'Add contact'}</h2>
      <form class="entity-form" id="contact-form" data-form="contact">
        <input type="hidden" name="contactId" value="${contact?.id ?? ''}" />
        <label class="entity-label">Name</label>
        <input type="text" class="entity-input" name="name" value="${escapeHtml(contact?.name ?? '')}" placeholder="Full name" required />
        <label class="entity-label">Role</label>
        <input type="text" class="entity-input" name="role" value="${escapeHtml(contact?.role ?? '')}" placeholder="e.g. LoB Lead, CSM" />
        <label class="entity-label">Email</label>
        <input type="email" class="entity-input" name="email" value="${escapeHtml(contact?.email ?? '')}" placeholder="email@example.com" required />
        <label class="entity-label">Phone (optional)</label>
        <input type="text" class="entity-input" name="phone" value="${escapeHtml(contact?.phone ?? '')}" placeholder="Phone" />
        <label class="entity-label">LoB (optional)</label>
        <select class="entity-input" name="lobId"><option value="">— None —</option>${lobOpts}</select>
        <label class="entity-label">Ministry (optional)</label>
        <select class="entity-input" name="ministrySk"><option value="">— None —</option>${ministryOpts}</select>
        <label class="entity-label">Notes (optional)</label>
        <textarea class="entity-input entity-textarea" name="notes" placeholder="Notes">${escapeHtml(contact?.notes ?? '')}</textarea>
        <div class="entity-form-actions">
          <button type="submit" class="button primary">${isEdit ? 'Save' : 'Add'}</button>
          <button type="button" class="button ghost contact-modal-cancel">Cancel</button>
        </div>
      </form>
    </div>
  </div>`
}

function renderEngagementModal(_ministries: Ministry[], lobs: LoB[]): string {
  const { engagementEditId, engagementLobId } = state
  const isEdit = !!engagementEditId
  const engagements = getEngagements()
  const eng = isEdit ? engagements.find(e => e.id === engagementEditId) : null
  const typeOpts = ENGAGEMENT_TYPES.map(t => `<option value="${t}" ${eng?.type === t ? 'selected' : ''}>${t}</option>`).join('')
  const lobOpts = lobs.map(l => {
    const id = (l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
    const sel = (eng?.lobId ?? engagementLobId) === id ? ' selected' : ''
    return `<option value="${id}"${sel}>${escapeHtml(l.programAreaName ?? id)}</option>`
  }).join('')
  return `
  <div class="entity-modal-overlay" id="engagement-modal-overlay">
    <div class="entity-modal">
      <h2 class="entity-modal-title">${isEdit ? 'Edit engagement' : 'Add engagement'}</h2>
      <form class="entity-form" id="engagement-form" data-form="engagement">
        <input type="hidden" name="engagementId" value="${eng?.id ?? ''}" />
        <label class="entity-label">Date</label>
        <input type="date" class="entity-input" name="date" value="${eng?.date?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)}" required />
        <label class="entity-label">Type</label>
        <select class="entity-input" name="type" required>${typeOpts}</select>
        <label class="entity-label">LoB</label>
        <select class="entity-input" name="lobId" required><option value="">— Select —</option>${lobOpts}</select>
        <label class="entity-label">Title / summary</label>
        <input type="text" class="entity-input" name="title" value="${escapeHtml(eng?.title ?? '')}" placeholder="e.g. Q1 review" required />
        <label class="entity-label">Attendees (optional)</label>
        <input type="text" class="entity-input" name="attendees" value="${escapeHtml(eng?.attendees ?? '')}" placeholder="Names or roles" />
        <label class="entity-label">Notes (optional)</label>
        <textarea class="entity-input entity-textarea" name="notes" placeholder="Meeting notes">${escapeHtml(eng?.notes ?? '')}</textarea>
        <label class="entity-label">Next steps (optional)</label>
        <textarea class="entity-input entity-textarea" name="nextSteps" placeholder="Follow-up">${escapeHtml(eng?.nextSteps ?? '')}</textarea>
        <div class="entity-form-actions">
          <button type="submit" class="button primary">${isEdit ? 'Save' : 'Add'}</button>
          <button type="button" class="button ghost engagement-modal-cancel">Cancel</button>
        </div>
      </form>
    </div>
  </div>`
}

function renderRiskModal(_ministries: Ministry[], clusters: Cluster[], lobs: LoB[]): string {
  const { riskEditId, riskLobId } = state
  const isEdit = !!riskEditId
  const risks = getRisks()
  const risk = isEdit ? risks.find(r => r.id === riskEditId) : null
  const severityOpts = RISK_SEVERITIES.map(s => `<option value="${s}" ${risk?.severity === s ? 'selected' : ''}>${s}</option>`).join('')
  const statusOpts = RISK_STATUSES.map(s => `<option value="${s}" ${risk?.status === s ? 'selected' : ''}>${s}</option>`).join('')
  const lobOpts = lobs.map(l => {
    const id = (l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
    const sel = (risk?.lobId ?? riskLobId) === id ? ' selected' : ''
    return `<option value="${id}"${sel}>${escapeHtml(l.programAreaName ?? id)}</option>`
  }).join('')
  const clusterOpts = clusters.map(c => `<option value="${c.sk}" ${risk?.cluster === c.sk ? 'selected' : ''}>${escapeHtml(c.deliveryGroupName ?? '')}</option>`).join('')
  return `
  <div class="entity-modal-overlay" id="risk-modal-overlay">
    <div class="entity-modal entity-modal-wide">
      <h2 class="entity-modal-title">${isEdit ? 'Edit risk' : 'Add risk'}</h2>
      <form class="entity-form" id="risk-form" data-form="risk">
        <input type="hidden" name="riskId" value="${risk?.id ?? ''}" />
        <label class="entity-label">Title</label>
        <input type="text" class="entity-input" name="title" value="${escapeHtml(risk?.title ?? '')}" placeholder="Short title" required />
        <label class="entity-label">Description</label>
        <textarea class="entity-input entity-textarea" name="description" placeholder="What is the risk?">${escapeHtml(risk?.description ?? '')}</textarea>
        <label class="entity-label">Severity</label>
        <select class="entity-input" name="severity" required>${severityOpts}</select>
        <label class="entity-label">Status</label>
        <select class="entity-input" name="status" required>${statusOpts}</select>
        <label class="entity-label">Owner (optional)</label>
        <input type="text" class="entity-input" name="owner" value="${escapeHtml(risk?.owner ?? '')}" placeholder="Who owns this risk?" />
        <label class="entity-label">LoB (optional)</label>
        <select class="entity-input" name="lobId"><option value="">— None —</option>${lobOpts}</select>
        <label class="entity-label">Cluster (optional)</label>
        <select class="entity-input" name="cluster"><option value="">— None —</option>${clusterOpts}</select>
        <label class="entity-label">Mitigation notes (optional)</label>
        <textarea class="entity-input entity-textarea" name="mitigationNotes" placeholder="How is it being addressed">${escapeHtml(risk?.mitigationNotes ?? '')}</textarea>
        <div class="entity-form-actions">
          <button type="submit" class="button primary">${isEdit ? 'Save' : 'Add'}</button>
          <button type="button" class="button ghost risk-modal-cancel">Cancel</button>
        </div>
      </form>
    </div>
  </div>`
}

function renderProfileContent(lob: LoB & Record<string, unknown>, lobId: string) {
  const statusClass = lob.epAdoptionStatus === 'LIVE' ? 'ok' : lob.epAdoptionStatus === 'ONBOARDING' ? 'warn' : ''
  const csm = getLoBProfileCSM(lobId)
  const outcomeStatusOptions = ['Not started', 'In progress', 'Done'] as const
  const outcomePriorityOptions = ['High', 'Medium', 'Low'] as const
  const outcomeRows = csm.outcomes.map(o => `
    <tr class="outcome-row" data-outcome-id="${o.id}" data-lob-id="${lobId}">
      <td><textarea class="profile-csm-input outcome-desc" rows="2" placeholder="What was agreed or committed (description)">${escapeHtml(o.description)}</textarea></td>
      <td><select class="profile-csm-input outcome-status">${outcomeStatusOptions.map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td><input type="number" class="profile-csm-input outcome-progress" min="0" max="100" value="${o.progress}" placeholder="0–100" title="Progress 0–100%" /></td>
      <td><textarea class="profile-csm-input outcome-recommendation" rows="2" placeholder="Recommendation or action">${escapeHtml(o.recommendation)}</textarea></td>
      <td><input type="date" class="profile-csm-input outcome-date" value="${o.dateCaptured.slice(0, 10)}" title="Date captured" /></td>
      <td><input type="date" class="profile-csm-input outcome-target" value="${o.targetDate?.slice(0, 10) ?? ''}" placeholder="Target" title="Target date" /></td>
      <td><input type="text" class="profile-csm-input outcome-owner" value="${escapeHtml(o.owner ?? '')}" placeholder="Owner" title="Who is responsible" /></td>
      <td><select class="profile-csm-input outcome-priority" title="Priority"><option value="">—</option>${outcomePriorityOptions.map(p => `<option value="${p}" ${o.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></td>
      <td><textarea class="profile-csm-input outcome-notes" rows="2" placeholder="Notes / next steps">${escapeHtml(o.notesNextSteps ?? '')}</textarea></td>
      <td><input type="date" class="profile-csm-input outcome-completed" value="${o.completedDate?.slice(0, 10) ?? ''}" placeholder="Completed" title="Completed date (when status = Done)" /></td>
      <td><button type="button" class="button small outcome-delete" aria-label="Delete outcome">Delete</button></td>
    </tr>`).join('')
  return `
  <section class="profile-section">
    <div class="profile-hero">
      <div class="profile-hero-main">
        <h1 class="profile-name">${escapeHtml(lob.programAreaName ?? '—')}</h1>
        ${lob.acronym ? `<p class="profile-acronym">${escapeHtml(lob.acronym)}</p>` : ''}
        <p class="profile-hero-meta">${escapeHtml(lob.portfolioOwnerName ?? '—')} · ${escapeHtml(lob.deliveryGroupName ?? '—')}</p>
      </div>
      <div class="profile-hero-badges">
        <span class="profile-badge profile-badge-ep status ${statusClass}" title="${abbr('EP')} adoption status">${escapeHtml(lob.epAdoptionStatus ?? '—')}</span>
        ${lob.serviceOntarioFlag ? `<span class="profile-badge profile-badge-so" title="Service Ontario">SO: ${escapeHtml(String(lob.serviceOntarioFlag))}</span>` : ''}
        <button type="button" class="button ghost profile-edit-lob" data-lob-id="${lobId}">Edit LoB</button>
        <button type="button" class="button small profile-delete-lob" data-lob-id="${lobId}">Delete LoB</button>
      </div>
    </div>
    <div class="profile-card profile-overview">
      <h2 class="profile-section-heading">Overview</h2>
      <div class="profile-grid">
        <div class="profile-field">
          <span class="profile-label">${abbr('LoB')} ID</span>
          <span class="profile-value">${escapeHtml(String(lob.lobId ?? (lob.pk as string) ?? '—'))}</span>
        </div>
        <div class="profile-field">
          <span class="profile-label">Portfolio owner (Ministry)</span>
          <span class="profile-value">${escapeHtml(lob.portfolioOwnerName ?? '—')}</span>
        </div>
        <div class="profile-field">
          <span class="profile-label">Portfolio owner code</span>
          <span class="profile-value">${escapeHtml(lob.portfolioOwnerCode ?? '—')}</span>
        </div>
        <div class="profile-field">
          <span class="profile-label">Delivery group (Cluster)</span>
          <span class="profile-value">${escapeHtml(lob.deliveryGroupName ?? '—')}</span>
        </div>
        <div class="profile-field">
          <span class="profile-label">Delivery group code</span>
          <span class="profile-value">${escapeHtml(lob.deliveryGroupCode ?? '—')}</span>
        </div>
        <div class="profile-field">
          <span class="profile-label">${abbr('EP')} adoption status</span>
          <span class="profile-value status ${statusClass}">${escapeHtml(lob.epAdoptionStatus ?? '—')}</span>
        </div>
        <div class="profile-field">
          <span class="profile-label">Go-live date</span>
          <span class="profile-value">${escapeHtml(lob.epGoLiveDate ?? '—')}</span>
        </div>
        <div class="profile-field">
          <span class="profile-label">Target window</span>
          <span class="profile-value">${escapeHtml(lob.epTargetWindow ?? '—')}</span>
        </div>
        ${lob.serviceOntarioFlag ? `
        <div class="profile-field">
          <span class="profile-label">Service Ontario flag</span>
          <span class="profile-value">${escapeHtml(String(lob.serviceOntarioFlag))}</span>
        </div>` : ''}
      </div>
    </div>

    <div class="profile-card profile-csm-card" data-lob-id="${lobId}">
      <h2 class="profile-section-heading">Intake category</h2>
      <p class="profile-card-hint">Editable by ${abbr('CSM')}. Category from EP intake (1–9).</p>
      <select class="profile-csm-input profile-intake-category" id="profile-intake-category" data-lob-id="${lobId}" aria-label="Intake category">
        <option value="">— Not set —</option>
        ${state.intakeCategories.map(i => `<option value="${i.sk}" ${csm.intakeCategoryId === i.sk ? 'selected' : ''}>${escapeHtml(i.name)}</option>`).join('')}
      </select>
    </div>

    <div class="profile-card profile-csm-card" data-lob-id="${lobId}">
      <h2 class="profile-section-heading">Roadmap</h2>
      <p class="profile-card-hint">Editable by ${abbr('CSM')}. Captured after advisory meetings.</p>
      <div class="profile-editable">
        <label class="profile-label-block">Roadmap analysis</label>
        <textarea class="profile-csm-textarea" id="roadmap-analysis" data-lob-id="${lobId}" rows="4" placeholder="Analysis of roadmap for this LoB…">${escapeHtml(csm.roadmapAnalysis)}</textarea>
        <label class="profile-label-block">Roadmap description</label>
        <textarea class="profile-csm-textarea" id="roadmap-description" data-lob-id="${lobId}" rows="4" placeholder="Description of roadmap…">${escapeHtml(csm.roadmapDescription)}</textarea>
      </div>
    </div>

    <div class="profile-card profile-csm-card" data-lob-id="${lobId}">
      <h2 class="profile-section-heading">Platform capabilities</h2>
      <p class="profile-card-hint">All ${abbr('EP')} capabilities; mark Included or Excluded for this LoB. Editable by ${abbr('CSM')}—change Excluded to Included when needed.</p>
      <div class="capabilities-table-wrap">
        <table class="capabilities-table">
          <thead>
            <tr>
              <th>Domain</th>
              <th>Feature</th>
              <th>Notes</th>
              <th>Included / Excluded</th>
            </tr>
          </thead>
          <tbody>
            ${(state.capabilities || []).map(cap => {
              const value = csm.capabilityStates?.[cap.capabilityId] ?? 'excluded'
              return `<tr data-capability-id="${escapeHtml(cap.capabilityId)}">
              <td>${escapeHtml(cap.domain ?? '')}</td>
              <td>${escapeHtml(cap.feature ?? '')}</td>
              <td>${escapeHtml((cap as Capability & { Notes?: string }).Notes ?? '')}</td>
              <td><select class="profile-csm-input capability-include-select" data-lob-id="${lobId}" data-capability-id="${escapeHtml(cap.capabilityId)}">
                <option value="excluded" ${value === 'excluded' ? 'selected' : ''}>Excluded</option>
                <option value="included" ${value === 'included' ? 'selected' : ''}>Included</option>
              </select></td>
            </tr>`
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="profile-card profile-csm-card" data-lob-id="${lobId}">
      <h2 class="profile-section-heading">Recommendations</h2>
      <p class="profile-card-hint">Recommendations from ${abbr('CSM')} for this LoB.</p>
      <textarea class="profile-csm-textarea" id="recommendations" data-lob-id="${lobId}" rows="4" placeholder="Recommendations…">${escapeHtml(csm.recommendations)}</textarea>
    </div>

    <div class="profile-card profile-csm-card" data-lob-id="${lobId}">
      <h2 class="profile-section-heading">Engagements</h2>
      <p class="profile-card-hint">Advisory touchpoints for this LoB. Add engagements from here or from the Engagements page.</p>
      ${(() => {
        const engList = getEngagementsByLob(lobId)
        if (engList.length === 0) return '<p class="profile-empty">No engagements yet. Click “Add engagement” below.</p>'
        const listHtml = engList.slice(0, 10).map(e => `<tr><td>${e.date.slice(0, 10)}</td><td>${e.type}</td><td>${escapeHtml(e.title)}</td><td><button type="button" class="button small engagement-edit" data-engagement-id="${e.id}">Edit</button> <button type="button" class="button small engagement-delete" data-engagement-id="${e.id}">Delete</button></td></tr>`).join('')
        return `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Actions</th></tr></thead><tbody>${listHtml}</tbody></table></div>`
      })()}
      <div class="profile-actions" style="margin-top:12px">
        <button type="button" class="button primary btn-add-engagement-for-lob" data-lob-id="${lobId}">Add engagement</button>
      </div>
    </div>

    <div class="profile-card profile-csm-card" data-lob-id="${lobId}">
      <h2 class="profile-section-heading">Risks</h2>
      <p class="profile-card-hint">Risks linked to this LoB. Add risks from here or from the Risks page.</p>
      ${(() => {
        const riskList = getRisksByLob(lobId)
        if (riskList.length === 0) return '<p class="profile-empty">No risks yet. Click “Add risk” below.</p>'
        const listHtml = riskList.map(r => `<tr><td>${escapeHtml(r.title)}</td><td class="severity-${r.severity.toLowerCase()}">${r.severity}</td><td>${r.status}</td><td><button type="button" class="button small risk-edit" data-risk-id="${r.id}">Edit</button> <button type="button" class="button small risk-delete" data-risk-id="${r.id}">Delete</button></td></tr>`).join('')
        return `<div class="report-table-wrap"><table class="report-table"><thead><tr><th>Title</th><th>Severity</th><th>Status</th><th>Actions</th></tr></thead><tbody>${listHtml}</tbody></table></div>`
      })()}
      <div class="profile-actions" style="margin-top:12px">
        <button type="button" class="button primary btn-add-risk-for-lob" data-lob-id="${lobId}">Add risk</button>
      </div>
    </div>

    <div class="profile-card profile-csm-card" data-lob-id="${lobId}">
      <h2 class="profile-section-heading">Outcomes</h2>
      <p class="profile-card-hint">Outcomes captured by ${abbr('CSM')} after meetings with the LoB. Work backward from outcomes: capture what was agreed, who owns it, priority, next steps, and dates. All fields are editable; add outcomes with the button below.</p>
      <div class="outcomes-best-practice">
        <strong>Best practice:</strong> For each outcome record the <strong>description</strong> (what was agreed), <strong>recommendation</strong> (action to take), <strong>owner</strong> (who is responsible), <strong>priority</strong>, <strong>date captured</strong>, <strong>target date</strong>, and when done set status to Done and fill <strong>completed date</strong>. Use <strong>notes / next steps</strong> for follow-up.
      </div>
      <div class="outcomes-actions">
        <button type="button" class="button primary outcome-add" data-lob-id="${lobId}">Add outcome</button>
      </div>
      <div class="outcomes-table-wrap">
        <table class="outcomes-table">
          <thead>
            <tr>
              <th>Description</th>
              <th>Status</th>
              <th>Progress %</th>
              <th>Recommendation</th>
              <th>Date captured</th>
              <th>Target date</th>
              <th>Owner</th>
              <th>Priority</th>
              <th>Notes / Next steps</th>
              <th>Completed date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${outcomeRows || '<tr><td colspan="11" class="outcomes-empty">No outcomes yet. Click “Add outcome” to add one. All cells are editable; changes are saved when you leave a field or change a dropdown.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  </section>`
}

function escapeHtml(s: string): string {
  const div = document.createElement('div')
  div.textContent = s
  return div.innerHTML
}

function renderEntityModal(): string {
  const { entityModal, entityEditId, ministries, clusters, intakeCategories } = state
  const isEdit = !!entityEditId

  if (entityModal === 'choose') {
    return `
    <div class="entity-modal-overlay" id="entity-modal-overlay">
      <div class="entity-modal entity-modal-choose">
        <h2 class="entity-modal-title">Add entity</h2>
        <p class="entity-modal-hint">Create a new LoB, Ministry, Cluster, or Intake category. Data is saved locally until the backend supports it.</p>
        <div class="entity-modal-actions">
          <button type="button" class="button primary entity-open-type" data-type="lob">New LoB</button>
          <button type="button" class="button primary entity-open-type" data-type="ministry">New Ministry</button>
          <button type="button" class="button primary entity-open-type" data-type="cluster">New Cluster</button>
          <button type="button" class="button primary entity-open-type" data-type="intake">New Intake category</button>
          <button type="button" class="button ghost entity-modal-cancel">Cancel</button>
        </div>
      </div>
    </div>`
  }

  if (entityModal === 'ministry') {
    const m = isEdit ? ministries.find(x => x.sk === entityEditId) : null
    return `
    <div class="entity-modal-overlay" id="entity-modal-overlay">
      <div class="entity-modal">
        <h2 class="entity-modal-title">${isEdit ? 'Edit Ministry' : 'New Ministry'}</h2>
        <form class="entity-form" id="entity-form-ministry" data-entity-type="ministry">
          <label class="entity-label">Code (sk)</label>
          <input type="text" class="entity-input" name="sk" value="${escapeHtml(m?.sk ?? '')}" ${isEdit ? 'readonly' : ''} placeholder="e.g. EDU" required />
          <label class="entity-label">Name</label>
          <input type="text" class="entity-input" name="name" value="${escapeHtml(m?.name ?? '')}" placeholder="Ministry name" required />
          <label class="entity-label">Owner type (typical)</label>
          <input type="text" class="entity-input" name="ownerTypeTypical" value="${escapeHtml(m?.ownerTypeTypical ?? '')}" placeholder="e.g. Ministry/Office" />
          <div class="entity-form-actions">
            <button type="submit" class="button primary">${isEdit ? 'Save' : 'Create'}</button>
            <button type="button" class="button ghost entity-modal-cancel">Cancel</button>
          </div>
        </form>
      </div>
    </div>`
  }

  if (entityModal === 'cluster') {
    const c = isEdit ? clusters.find(x => x.sk === entityEditId) : null
    return `
    <div class="entity-modal-overlay" id="entity-modal-overlay">
      <div class="entity-modal">
        <h2 class="entity-modal-title">${isEdit ? 'Edit Cluster' : 'New Cluster'}</h2>
        <form class="entity-form" id="entity-form-cluster" data-entity-type="cluster">
          <label class="entity-label">Delivery group code (sk)</label>
          <input type="text" class="entity-input" name="sk" value="${escapeHtml(c?.sk ?? '')}" ${isEdit ? 'readonly' : ''} placeholder="e.g. CSC" required />
          <label class="entity-label">Delivery group name</label>
          <input type="text" class="entity-input" name="deliveryGroupName" value="${escapeHtml(c?.deliveryGroupName ?? '')}" placeholder="Cluster name" required />
          <label class="entity-label">Delivery group type</label>
          <input type="text" class="entity-input" name="deliveryGroupType" value="${escapeHtml(c?.deliveryGroupType ?? '')}" placeholder="e.g. CLUSTER" />
          <label class="entity-label entity-label-inline"><input type="checkbox" name="isCluster" ${(c as Cluster & { isCluster?: boolean })?.isCluster ? 'checked' : ''} /> Is cluster</label>
          <div class="entity-form-actions">
            <button type="submit" class="button primary">${isEdit ? 'Save' : 'Create'}</button>
            <button type="button" class="button ghost entity-modal-cancel">Cancel</button>
          </div>
        </form>
      </div>
    </div>`
  }

  if (entityModal === 'intake') {
    const i = isEdit ? intakeCategories.find(x => x.sk === entityEditId) : null
    return `
    <div class="entity-modal-overlay" id="entity-modal-overlay">
      <div class="entity-modal">
        <h2 class="entity-modal-title">${isEdit ? 'Edit Intake category' : 'New Intake category'}</h2>
        <form class="entity-form" id="entity-form-intake" data-entity-type="intake">
          <label class="entity-label">ID (sk)</label>
          <input type="text" class="entity-input" name="sk" value="${escapeHtml(i?.sk ?? '')}" ${isEdit ? 'readonly' : ''} placeholder="e.g. 10" required />
          <label class="entity-label">Name</label>
          <input type="text" class="entity-input" name="name" value="${escapeHtml(i?.name ?? '')}" placeholder="Category name" required />
          <label class="entity-label">Description</label>
          <textarea class="entity-input entity-textarea" name="description" placeholder="Optional">${escapeHtml(i?.description ?? '')}</textarea>
          <div class="entity-form-actions">
            <button type="submit" class="button primary">${isEdit ? 'Save' : 'Create'}</button>
            <button type="button" class="button ghost entity-modal-cancel">Cancel</button>
          </div>
        </form>
      </div>
    </div>`
  }

  if (entityModal === 'lob') {
    const l = isEdit && state.profileLob ? state.profileLob : (isEdit && entityEditId ? state.lobs.find(x => ((x as LoB & { pk?: string }).lobId ?? (x as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? '') === entityEditId) : null) ?? null
    const ministryOpts = ministries.map(m => `<option value="${m.sk}" ${l?.portfolioOwnerCode === m.sk ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')
    const clusterOpts = clusters.map(c => `<option value="${c.sk}" ${l?.deliveryGroupCode === c.sk ? 'selected' : ''}>${escapeHtml(c.deliveryGroupName ?? '')}</option>`).join('')
    const epStatusOpts = EP_STATUS_OPTIONS.map(s => `<option value="${s}" ${l?.epAdoptionStatus === s ? 'selected' : ''}>${s}</option>`).join('')
    const lobId = (l as LoB & { lobId?: string })?.lobId ?? entityEditId ?? ''
    return `
    <div class="entity-modal-overlay" id="entity-modal-overlay">
      <div class="entity-modal entity-modal-wide">
        <h2 class="entity-modal-title">${isEdit ? 'Edit LoB' : 'New LoB'}</h2>
        <form class="entity-form" id="entity-form-lob" data-entity-type="lob">
          ${isEdit ? `<input type="hidden" name="lobId" value="${escapeHtml(lobId)}" />` : ''}
          <label class="entity-label">Program area name</label>
          <input type="text" class="entity-input" name="programAreaName" value="${escapeHtml(l?.programAreaName ?? '')}" placeholder="LoB name" required />
          <label class="entity-label">Acronym</label>
          <input type="text" class="entity-input" name="acronym" value="${escapeHtml(l?.acronym ?? '')}" placeholder="e.g. EQAO" />
          <label class="entity-label">Ministry (portfolio owner)</label>
          <select class="entity-input" name="portfolioOwnerCode" required><option value="">— Select —</option>${ministryOpts}</select>
          <label class="entity-label">Portfolio owner name</label>
          <input type="text" class="entity-input" name="portfolioOwnerName" value="${escapeHtml(l?.portfolioOwnerName ?? '')}" placeholder="Filled from ministry or type" />
          <label class="entity-label">Cluster (delivery group)</label>
          <select class="entity-input" name="deliveryGroupCode" required><option value="">— Select —</option>${clusterOpts}</select>
          <label class="entity-label">Delivery group name</label>
          <input type="text" class="entity-input" name="deliveryGroupName" value="${escapeHtml(l?.deliveryGroupName ?? '')}" placeholder="Filled from cluster or type" />
          <label class="entity-label">EP adoption status</label>
          <select class="entity-input" name="epAdoptionStatus">${epStatusOpts}</select>
          <label class="entity-label">Go-live date</label>
          <input type="date" class="entity-input" name="epGoLiveDate" value="${(l?.epGoLiveDate ?? '').toString().slice(0, 10)}" />
          <label class="entity-label">Target window</label>
          <input type="text" class="entity-input" name="epTargetWindow" value="${escapeHtml(l?.epTargetWindow ?? '')}" placeholder="e.g. In-Progress" />
          <label class="entity-label">Service Ontario flag</label>
          <input type="text" class="entity-input" name="serviceOntarioFlag" value="${escapeHtml(l?.serviceOntarioFlag ?? '')}" placeholder="e.g. N" />
          <div class="entity-form-actions">
            <button type="submit" class="button primary">${isEdit ? 'Save' : 'Create'}</button>
            <button type="button" class="button ghost entity-modal-cancel">Cancel</button>
          </div>
        </form>
      </div>
    </div>`
  }

  return ''
}

function saveProfileCSMFromDOM(lobId: string) {
  const csm = getLoBProfileCSM(lobId)
  const roadmapAnalysis = (document.getElementById('roadmap-analysis') as HTMLTextAreaElement)?.value ?? csm.roadmapAnalysis
  const roadmapDescription = (document.getElementById('roadmap-description') as HTMLTextAreaElement)?.value ?? csm.roadmapDescription
  const platformCapabilities = (document.getElementById('platform-capabilities') as HTMLTextAreaElement)?.value ?? csm.platformCapabilities
  const recommendations = (document.getElementById('recommendations') as HTMLTextAreaElement)?.value ?? csm.recommendations
  const intakeCategoryId = (document.getElementById('profile-intake-category') as HTMLSelectElement)?.value ?? csm.intakeCategoryId ?? ''
  const capabilityStates: Record<string, 'included' | 'excluded'> = { ...csm.capabilityStates }
  document.querySelectorAll('.capability-include-select[data-lob-id="' + CSS.escape(lobId) + '"]').forEach(sel => {
    const capId = (sel as HTMLElement).getAttribute('data-capability-id')
    const val = (sel as HTMLSelectElement).value
    if (capId) capabilityStates[capId] = val === 'included' ? 'included' : 'excluded'
  })
  const rows = document.querySelectorAll('.outcome-row[data-lob-id="' + CSS.escape(lobId) + '"]')
  const outcomes: Outcome[] = []
  rows.forEach(tr => {
    const id = tr.getAttribute('data-outcome-id')!
    const desc = (tr.querySelector('.outcome-desc') as HTMLTextAreaElement)?.value ?? ''
    const status = (tr.querySelector('.outcome-status') as HTMLSelectElement)?.value as Outcome['status'] ?? 'Not started'
    const progress = parseInt((tr.querySelector('.outcome-progress') as HTMLInputElement)?.value ?? '0', 10) || 0
    const recommendation = (tr.querySelector('.outcome-recommendation') as HTMLTextAreaElement)?.value ?? ''
    const dateCaptured = (tr.querySelector('.outcome-date') as HTMLInputElement)?.value ?? new Date().toISOString().slice(0, 10)
    const targetDate = (tr.querySelector('.outcome-target') as HTMLInputElement)?.value || undefined
    const owner = (tr.querySelector('.outcome-owner') as HTMLInputElement)?.value?.trim() || undefined
    const priorityVal = (tr.querySelector('.outcome-priority') as HTMLSelectElement)?.value
    const priority = (priorityVal === 'High' || priorityVal === 'Medium' || priorityVal === 'Low') ? priorityVal : undefined
    const notesNextSteps = (tr.querySelector('.outcome-notes') as HTMLTextAreaElement)?.value?.trim() || undefined
    const completedDate = (tr.querySelector('.outcome-completed') as HTMLInputElement)?.value || undefined
    outcomes.push({
      id, description: desc, status, progress, recommendation,
      dateCaptured: dateCaptured + 'T00:00:00Z', targetDate: targetDate || undefined,
      owner, priority, notesNextSteps, completedDate: completedDate ? completedDate + 'T00:00:00Z' : undefined
    })
  })
  const next: LoBProfileCSM = { roadmapAnalysis, roadmapDescription, platformCapabilities, recommendations, outcomes, intakeCategoryId, capabilityStates }
  saveLoBProfileCSM(lobId, next)
  showToast('Saved.')
}

function addOutcome(lobId: string) {
  const csm = getLoBProfileCSM(lobId)
  const id = 'outcome-' + Date.now()
  csm.outcomes.push({
    id,
    description: '',
    status: 'Not started',
    progress: 0,
    recommendation: '',
    dateCaptured: new Date().toISOString().slice(0, 10) + 'T00:00:00Z',
    owner: '',
    priority: 'Medium',
    notesNextSteps: '',
    completedDate: undefined
  })
  saveLoBProfileCSM(lobId, csm)
  renderFromState()
}

function deleteOutcome(lobId: string, outcomeId: string) {
  const csm = getLoBProfileCSM(lobId)
  csm.outcomes = csm.outcomes.filter(o => o.id !== outcomeId)
  saveLoBProfileCSM(lobId, csm)
  renderFromState()
}

function downloadReportCSV() {
  const { lobs } = state
  if (lobs.length === 0) {
    showToast('No LoB data to download.')
    return
  }
  const headers = ['Program Area', 'Ministry', 'Cluster', 'Go-live / Target', 'EP Status']
  const rows = lobs.map(l => [
    l.programAreaName ?? '',
    l.portfolioOwnerName ?? '',
    l.deliveryGroupName ?? '',
    (l.epGoLiveDate || l.epTargetWindow || '—') ?? '',
    l.epAdoptionStatus ?? ''
  ])
  const csv = [headers.join(','), ...rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `lob-portfolio-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  showToast('Report downloaded.')
}

function showToast(message: string) {
  const existing = document.getElementById('toast')
  if (existing) existing.remove()
  const toast = document.createElement('div')
  toast.id = 'toast'
  toast.className = 'toast'
  toast.textContent = message
  document.body.appendChild(toast)
  requestAnimationFrame(() => toast.classList.add('toast-visible'))
  setTimeout(() => {
    toast.classList.remove('toast-visible')
    setTimeout(() => toast.remove(), 300)
  }, 2500)
}

function getFormValue(form: HTMLFormElement, name: string): string {
  const el = form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${name}"]`)
  if (el && 'value' in el) return String(el.value ?? '').trim()
  return ''
}

function handleEntityFormSubmit(form: HTMLFormElement) {
  const type = form.getAttribute('data-entity-type') as 'ministry' | 'cluster' | 'intake' | 'lob'
  const isEdit = !!state.entityEditId

  if (type === 'ministry') {
    const sk = getFormValue(form, 'sk')
    const name = getFormValue(form, 'name')
    const ownerTypeTypical = getFormValue(form, 'ownerTypeTypical')
    if (!sk || !name) return
    if (isEdit && state.entityEditId) updateMinistry(state.entityEditId, { sk, name, ownerTypeTypical: ownerTypeTypical || undefined })
    else createMinistry({ sk, name, ownerTypeTypical: ownerTypeTypical || undefined })
  } else if (type === 'cluster') {
    const sk = getFormValue(form, 'sk')
    const deliveryGroupName = getFormValue(form, 'deliveryGroupName')
    const deliveryGroupType = getFormValue(form, 'deliveryGroupType')
    const isClusterEl = form.querySelector<HTMLInputElement>('input[name="isCluster"]')
    const isCluster = isClusterEl?.checked ?? false
    if (!sk || !deliveryGroupName) return
    if (isEdit && state.entityEditId) updateCluster(state.entityEditId, { sk, deliveryGroupName, deliveryGroupType: deliveryGroupType || 'CLUSTER', isCluster })
    else createCluster({ sk, deliveryGroupName, deliveryGroupType: deliveryGroupType || 'CLUSTER', isCluster })
  } else if (type === 'intake') {
    const sk = getFormValue(form, 'sk')
    const name = getFormValue(form, 'name')
    const description = getFormValue(form, 'description')
    if (!sk || !name) return
    if (isEdit && state.entityEditId) updateIntakeCategory(state.entityEditId, { sk, name, description: description || undefined })
    else createIntakeCategory({ sk, name, description: description || undefined })
  } else if (type === 'lob') {
    const lobId: string = isEdit ? (getFormValue(form, 'lobId') || state.entityEditId || '') : 'LOB_LOCAL_' + Date.now()
    const programAreaName = getFormValue(form, 'programAreaName')
    const acronym = getFormValue(form, 'acronym')
    const portfolioOwnerCode = getFormValue(form, 'portfolioOwnerCode')
    const portfolioOwnerName = getFormValue(form, 'portfolioOwnerName')
    const deliveryGroupCode = getFormValue(form, 'deliveryGroupCode')
    const deliveryGroupName = getFormValue(form, 'deliveryGroupName')
    const epAdoptionStatus = getFormValue(form, 'epAdoptionStatus') || 'NOT_ON_EP'
    const epGoLiveDate = getFormValue(form, 'epGoLiveDate')
    const epTargetWindow = getFormValue(form, 'epTargetWindow')
    const serviceOntarioFlag = getFormValue(form, 'serviceOntarioFlag')
    if (!programAreaName || !portfolioOwnerCode || !deliveryGroupCode) return
    const lob: LoB = {
      lobId,
      programAreaName,
      acronym: acronym || undefined,
      portfolioOwnerCode,
      portfolioOwnerName: portfolioOwnerName || (state.ministries.find(m => m.sk === portfolioOwnerCode)?.name ?? ''),
      deliveryGroupCode,
      deliveryGroupName: deliveryGroupName || (state.clusters.find(c => c.sk === deliveryGroupCode)?.deliveryGroupName ?? ''),
      epAdoptionStatus,
      epGoLiveDate: epGoLiveDate || undefined,
      epTargetWindow: epTargetWindow || undefined,
      serviceOntarioFlag: serviceOntarioFlag || undefined
    }
    if (isEdit && state.entityEditId) updateLoB(state.entityEditId, lob)
    else createLoB(lob)

    state.entityModal = 'none'
    state.entityEditId = null
    showToast(isEdit ? 'Saved.' : 'Created.')
    if (isEdit && state.profileLobId) {
      state.profileLob = lob
      renderFromState()
      return
    }
  }

  state.entityModal = 'none'
  state.entityEditId = null
  showToast(isEdit ? 'Saved.' : 'Created.')
  loadAndRender(state.filterMinistry, state.filterCluster, state.filterEpStatus, state.filterIntakeCategory)
}

function renderFromState() {
  const app = document.querySelector<HTMLDivElement>('#app')!
  const filteredLobs = state.filterIntakeCategory
    ? state.lobs.filter(l => {
        const id = (l as LoB & { pk?: string }).lobId ?? (l as LoB & { pk?: string }).pk?.replace(/^LOB#/, '') ?? ''
        return getLoBProfileCSM(id).intakeCategoryId === state.filterIntakeCategory
      })
    : state.lobs
  const contentView: 'list' | 'profile' | 'reports' | 'engagements' | 'risks' | 'clients' = state.viewMode === 'reports' ? 'reports' : state.viewMode === 'engagements' ? 'engagements' : state.viewMode === 'risks' ? 'risks' : state.viewMode === 'clients' ? 'clients' : state.viewMode === 'profile' ? 'profile' : 'list'
  const lobsForContent = contentView === 'reports' || contentView === 'engagements' || contentView === 'risks' || contentView === 'clients' ? state.lobs : filteredLobs
  app.innerHTML = renderShell(
    state.ministries,
    state.clusters,
    state.intakeCategories,
    lobsForContent,
    state.filterMinistry,
    state.filterCluster,
    state.filterEpStatus,
    state.filterIntakeCategory,
    contentView,
    state.profileLob
  )
}

async function loadAndRender(filterMinistry = '', filterCluster = '', filterEpStatus = '', filterIntakeCategory = '') {
  const app = document.querySelector<HTMLDivElement>('#app')!
  app.innerHTML = '<div class="loading">Loading ministries, clusters, intake categories, capabilities, and LoBs…</div>'

  try {
    const [ministries, clusters, intakeCategories, lobs, capabilities] = await Promise.all([
      getMinistries(),
      getClusters(),
      getIntakeCategories(),
      getLoBs({
        ministry: filterMinistry || undefined,
        cluster: filterCluster || undefined,
        epStatus: filterEpStatus || undefined
      }),
      fetch('/EP_Capability_Library.json').then(r => r.ok ? r.json() : []).catch(() => [])
    ])
    state = {
      ...state,
      ministries: mergeMinistries(ministries),
      clusters: mergeClusters(clusters),
      intakeCategories: mergeIntakeCategories(intakeCategories),
      capabilities: Array.isArray(capabilities) ? capabilities : [],
      lobs: mergeLoBs(lobs),
      filterMinistry,
      filterCluster,
      filterEpStatus,
      filterIntakeCategory,
      viewMode: 'list',
      profileLobId: null,
      profileLob: null
    }
    renderFromState()
  } catch (e) {
    app.innerHTML = `<div class="loading error">Failed to load data: ${(e as Error).message}. Check API: ${API_BASE}</div>`
  }
}

/** Get LoB from API or local store (for local-only LoBs). */
async function getLoBOrLocal(lobId: string): Promise<LoB | null> {
  try {
    const data = await getLoB(lobId)
    if (data && typeof data === 'object' && !('error' in data)) return data as LoB
  } catch (_) {}
  const local = loadLocal()
  const found = local.lobs.find((l: LoB) => (l.lobId || '') === lobId)
  return found ?? null
}

async function showProfileView(lobId: string) {
  const app = document.querySelector<HTMLDivElement>('#app')!
  app.innerHTML = '<div class="loading">Loading LoB profile…</div>'
  const data = await getLoBOrLocal(lobId)
  if (!data) {
    app.innerHTML = `<div class="loading error">LoB not found.</div>`
    return
  }
  state.viewMode = 'profile'
  state.profileLobId = lobId
  state.profileLob = data
  renderFromState()
}

function setupEventDelegation() {
  const app = document.getElementById('app')!
  app.addEventListener('change', (e) => {
    const t = e.target as HTMLElement
    if (t.id === 'filter-ministry' || t.id === 'filter-cluster' || t.id === 'filter-ep-status' || t.id === 'filter-intake-category') {
      const ministryEl = document.getElementById('filter-ministry') as HTMLSelectElement
      const clusterEl = document.getElementById('filter-cluster') as HTMLSelectElement
      const epStatusEl = document.getElementById('filter-ep-status') as HTMLSelectElement
      const intakeEl = document.getElementById('filter-intake-category') as HTMLSelectElement
      if (ministryEl && clusterEl) {
        loadAndRender(ministryEl.value, clusterEl.value, epStatusEl?.value ?? '', intakeEl?.value ?? '')
      }
    }
  })
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const lobRow = t.closest?.('.lob-row')
    if (lobRow && lobRow instanceof HTMLElement) {
      const id = lobRow.getAttribute('data-lob-id')
      if (id) showProfileView(id)
      return
    }
    if (t.id === 'back-to-directory' || t.closest?.('#back-to-directory')) {
      state.viewMode = 'list'
      state.profileLobId = null
      state.profileLob = null
      renderFromState()
      return
    }
    if (t.id === 'btn-add-entity') {
      state.entityModal = 'choose'
      state.entityEditId = null
      renderFromState()
      return
    }
    const openTypeBtn = t.closest?.('.entity-open-type')
    if (openTypeBtn && openTypeBtn instanceof HTMLElement) {
      const type = openTypeBtn.getAttribute('data-type') as 'ministry' | 'cluster' | 'intake' | 'lob'
      if (type) {
        state.entityModal = type
        state.entityEditId = null
        renderFromState()
      }
      return
    }
    if (t.id === 'entity-modal-overlay') {
      state.entityModal = 'none'
      state.entityEditId = null
      renderFromState()
      return
    }
    if (t.id === 'engagement-modal-overlay') {
      state.engagementModal = 'none'
      state.engagementEditId = null
      state.engagementLobId = null
      renderFromState()
      return
    }
    if (t.id === 'risk-modal-overlay') {
      state.riskModal = 'none'
      state.riskEditId = null
      state.riskLobId = null
      renderFromState()
      return
    }
    if (t.id === 'contact-modal-overlay') {
      state.contactModal = 'none'
      state.contactEditId = null
      state.contactLobId = null
      state.contactMinistrySk = null
      renderFromState()
      return
    }
    if (t.classList?.contains('entity-modal-cancel')) {
      state.entityModal = 'none'
      state.entityEditId = null
      renderFromState()
      return
    }
    if (t.classList?.contains('engagement-modal-cancel')) {
      state.engagementModal = 'none'
      state.engagementEditId = null
      state.engagementLobId = null
      renderFromState()
      return
    }
    if (t.classList?.contains('risk-modal-cancel')) {
      state.riskModal = 'none'
      state.riskEditId = null
      state.riskLobId = null
      renderFromState()
      return
    }
    if (t.classList?.contains('contact-modal-cancel')) {
      state.contactModal = 'none'
      state.contactEditId = null
      state.contactLobId = null
      state.contactMinistrySk = null
      renderFromState()
      return
    }
    const editLobBtn = t.closest?.('.profile-edit-lob')
    if (editLobBtn && editLobBtn instanceof HTMLElement) {
      const lid = editLobBtn.getAttribute('data-lob-id')
      if (lid) {
        state.entityModal = 'lob'
        state.entityEditId = lid
        renderFromState()
      }
      return
    }
    const deleteLobBtn = t.closest?.('.profile-delete-lob')
    if (deleteLobBtn && deleteLobBtn instanceof HTMLElement) {
      const lid = deleteLobBtn.getAttribute('data-lob-id')
      if (lid && confirm('Delete this LoB? This cannot be undone.')) {
        deleteLoB(lid)
        state.viewMode = 'list'
        state.profileLobId = null
        state.profileLob = null
        loadAndRender(state.filterMinistry, state.filterCluster, state.filterEpStatus, state.filterIntakeCategory)
      }
      return
    }
    const button = t.closest?.('button')
    const navItem = t.closest?.('.nav-item')
    if (button) {
      e.preventDefault()
      if (button.textContent?.includes('Download report')) {
        downloadReportCSV()
      }
      return
    }
    if (navItem && !navItem.getAttribute('href')?.startsWith('/') && !navItem.getAttribute('target')) {
      e.preventDefault()
      const nav = navItem.getAttribute('data-nav')
      if (nav === 'reports') {
        state.viewMode = 'reports'
        state.reportType = null
        app.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'))
        navItem.classList.add('active')
        renderFromState()
        return
      }
      if (nav === 'overview') {
        state.viewMode = 'list'
        state.reportType = null
        app.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'))
        navItem.classList.add('active')
        renderFromState()
        return
      }
      if (nav === 'engagements') {
        state.viewMode = 'engagements'
        app.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'))
        navItem.classList.add('active')
        renderFromState()
        return
      }
      if (nav === 'risks') {
        state.viewMode = 'risks'
        app.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'))
        navItem.classList.add('active')
        renderFromState()
        return
      }
      if (nav === 'clients') {
        state.viewMode = 'clients'
        app.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'))
        navItem.classList.add('active')
        renderFromState()
        return
      }
      app.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'))
      navItem.classList.add('active')
      const label = navItem.textContent?.trim()
      if (label && label !== 'Overview' && label !== 'Reports' && label !== 'Engagements' && label !== 'Risks' && label !== 'Clients') showToast(`${label} — coming soon.`)
    }
    if (t.id === 'back-to-reports' || t.closest?.('#back-to-reports')) {
      state.reportType = null
      renderFromState()
      return
    }
    const reportCard = t.closest?.('.report-card')
    if (reportCard && reportCard instanceof HTMLElement) {
      const report = reportCard.getAttribute('data-report') as 'portfolio' | 'ep-pipeline' | 'outcomes' | 'coverage' | 'intake' | null
      if (report) {
        state.reportType = report
        renderFromState()
      }
      return
    }
    if (t.id === 'btn-download-report') {
      downloadReportCSV()
      return
    }
    const viewLobsBtn = t.closest?.('.client-view-lobs')
    if (viewLobsBtn && viewLobsBtn instanceof HTMLElement) {
      const filterType = viewLobsBtn.getAttribute('data-filter-type')
      const filterValue = viewLobsBtn.getAttribute('data-filter-value')
      if (filterType === 'ministry' && filterValue) {
        state.viewMode = 'list'
        state.filterMinistry = filterValue
        state.filterCluster = ''
        renderFromState()
      } else if (filterType === 'cluster' && filterValue) {
        state.viewMode = 'list'
        state.filterMinistry = ''
        state.filterCluster = filterValue
        renderFromState()
      }
      return
    }
    if (t.id === 'btn-add-contact' || t.closest?.('#btn-add-contact')) {
      state.contactModal = 'form'
      state.contactEditId = null
      state.contactLobId = null
      state.contactMinistrySk = null
      renderFromState()
      return
    }
    const contactEditBtn = t.closest?.('.contact-edit')
    if (contactEditBtn && contactEditBtn instanceof HTMLElement) {
      const cid = contactEditBtn.getAttribute('data-contact-id')
      if (cid) {
        state.contactModal = 'form'
        state.contactEditId = cid
        state.contactLobId = null
        state.contactMinistrySk = null
        renderFromState()
      }
      return
    }
    const contactDeleteBtn = t.closest?.('.contact-delete')
    if (contactDeleteBtn && contactDeleteBtn instanceof HTMLElement) {
      const cid = contactDeleteBtn.getAttribute('data-contact-id')
      if (cid && confirm('Delete this contact?')) {
        deleteContact(cid)
        showToast('Deleted.')
        renderFromState()
      }
      return
    }
    if (t.id === 'btn-add-engagement' || t.closest?.('#btn-add-engagement')) {
      state.engagementModal = 'form'
      state.engagementEditId = null
      state.engagementLobId = null
      renderFromState()
      return
    }
    const addEngForLob = t.closest?.('.btn-add-engagement-for-lob')
    if (addEngForLob && addEngForLob instanceof HTMLElement) {
      const lid = addEngForLob.getAttribute('data-lob-id')
      if (lid) {
        state.engagementModal = 'form'
        state.engagementEditId = null
        state.engagementLobId = lid
        renderFromState()
      }
      return
    }
    if (t.id === 'btn-add-risk' || t.closest?.('#btn-add-risk')) {
      state.riskModal = 'form'
      state.riskEditId = null
      state.riskLobId = null
      renderFromState()
      return
    }
    const addRiskForLob = t.closest?.('.btn-add-risk-for-lob')
    if (addRiskForLob && addRiskForLob instanceof HTMLElement) {
      const lid = addRiskForLob.getAttribute('data-lob-id')
      if (lid) {
        state.riskModal = 'form'
        state.riskEditId = null
        state.riskLobId = lid
        renderFromState()
      }
      return
    }
    const engEditBtn = t.closest?.('.engagement-edit')
    if (engEditBtn && engEditBtn instanceof HTMLElement) {
      const eid = engEditBtn.getAttribute('data-engagement-id')
      if (eid) {
        state.engagementModal = 'form'
        state.engagementEditId = eid
        state.engagementLobId = null
        renderFromState()
      }
      return
    }
    const engDeleteBtn = t.closest?.('.engagement-delete')
    if (engDeleteBtn && engDeleteBtn instanceof HTMLElement) {
      const eid = engDeleteBtn.getAttribute('data-engagement-id')
      if (eid && confirm('Delete this engagement?')) {
        deleteEngagement(eid)
        showToast('Deleted.')
        renderFromState()
      }
      return
    }
    const riskEditBtn = t.closest?.('.risk-edit')
    if (riskEditBtn && riskEditBtn instanceof HTMLElement) {
      const rid = riskEditBtn.getAttribute('data-risk-id')
      if (rid) {
        state.riskModal = 'form'
        state.riskEditId = rid
        state.riskLobId = null
        renderFromState()
      }
      return
    }
    const riskDeleteBtn = t.closest?.('.risk-delete')
    if (riskDeleteBtn && riskDeleteBtn instanceof HTMLElement) {
      const rid = riskDeleteBtn.getAttribute('data-risk-id')
      if (rid && confirm('Delete this risk?')) {
        deleteRisk(rid)
        showToast('Deleted.')
        renderFromState()
      }
      return
    }
    const addOutcomeBtn = t.closest?.('.outcome-add')
    if (addOutcomeBtn && addOutcomeBtn instanceof HTMLElement) {
      const lid = addOutcomeBtn.getAttribute('data-lob-id')
      if (lid) addOutcome(lid)
      return
    }
    const deleteOutcomeBtn = t.closest?.('.outcome-delete')
    if (deleteOutcomeBtn) {
      const row = deleteOutcomeBtn.closest?.('.outcome-row') as HTMLElement
      const lid = row?.getAttribute('data-lob-id')
      const oid = row?.getAttribute('data-outcome-id')
      if (lid && oid) deleteOutcome(lid, oid)
      return
    }
  })
  app.addEventListener('blur', (e) => {
    const t = e.target as HTMLElement
    if (t.classList?.contains('profile-csm-textarea') || t.classList?.contains('profile-csm-input')) {
      const lobId = t.getAttribute('data-lob-id') || (t.closest?.('[data-lob-id]') as HTMLElement)?.getAttribute('data-lob-id')
      if (lobId) saveProfileCSMFromDOM(lobId)
    }
  }, true)
  app.addEventListener('change', (e) => {
    const t = e.target as HTMLElement
    if (t.classList?.contains('outcome-status') || t.classList?.contains('outcome-progress') || t.classList?.contains('outcome-date') || t.classList?.contains('outcome-target') ||
        t.classList?.contains('outcome-owner') || t.classList?.contains('outcome-priority') || t.classList?.contains('outcome-notes') || t.classList?.contains('outcome-completed')) {
      const row = t.closest?.('.outcome-row') as HTMLElement
      const lobId = row?.getAttribute('data-lob-id')
      if (lobId) saveProfileCSMFromDOM(lobId)
    }
    if (t.classList?.contains('profile-intake-category') || t.classList?.contains('capability-include-select')) {
      const lobId = t.getAttribute('data-lob-id') || (t.closest?.('[data-lob-id]') as HTMLElement)?.getAttribute('data-lob-id')
      if (lobId) saveProfileCSMFromDOM(lobId)
    }
  })
  app.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement
    if (!form) return
    if (form.classList?.contains('entity-form') && form.getAttribute('data-entity-type')) {
      e.preventDefault()
      handleEntityFormSubmit(form)
      return
    }
    if (form.getAttribute('data-form') === 'engagement') {
      e.preventDefault()
      handleEngagementFormSubmit(form)
      return
    }
    if (form.getAttribute('data-form') === 'risk') {
      e.preventDefault()
      handleRiskFormSubmit(form)
      return
    }
    if (form.getAttribute('data-form') === 'contact') {
      e.preventDefault()
      handleContactFormSubmit(form)
    }
  })
}

function handleContactFormSubmit(form: HTMLFormElement) {
  const id = getFormValue(form, 'contactId')
  const name = getFormValue(form, 'name')
  const role = getFormValue(form, 'role')
  const email = getFormValue(form, 'email')
  const phone = getFormValue(form, 'phone')
  const lobId = getFormValue(form, 'lobId')
  const ministrySk = getFormValue(form, 'ministrySk')
  const notes = getFormValue(form, 'notes')
  if (!name || !email) return
  if (id) {
    updateContact(id, { name, role, email, phone: phone || undefined, lobId: lobId || undefined, ministrySk: ministrySk || undefined, notes: notes || undefined })
    showToast('Saved.')
  } else {
    createContact({ name, role, email, phone: phone || undefined, lobId: lobId || undefined, ministrySk: ministrySk || undefined, notes: notes || undefined })
    showToast('Added.')
  }
  state.contactModal = 'none'
  state.contactEditId = null
  state.contactLobId = null
  state.contactMinistrySk = null
  renderFromState()
}

function handleEngagementFormSubmit(form: HTMLFormElement) {
  const id = getFormValue(form, 'engagementId')
  const date = getFormValue(form, 'date')
  const type = getFormValue(form, 'type') as EngagementType
  const lobId = getFormValue(form, 'lobId')
  const title = getFormValue(form, 'title')
  const attendees = getFormValue(form, 'attendees')
  const notes = getFormValue(form, 'notes')
  const nextSteps = getFormValue(form, 'nextSteps')
  if (!date || !type || !lobId || !title) return
  if (id) {
    updateEngagement(id, { date: date + 'T00:00:00Z', type, lobId, title, attendees: attendees || undefined, notes: notes || undefined, nextSteps: nextSteps || undefined })
    showToast('Saved.')
  } else {
    createEngagement({ date: date + 'T00:00:00Z', type, lobId, title, attendees: attendees || undefined, notes: notes || undefined, nextSteps: nextSteps || undefined })
    showToast('Added.')
  }
  state.engagementModal = 'none'
  state.engagementEditId = null
  state.engagementLobId = null
  renderFromState()
}

function handleRiskFormSubmit(form: HTMLFormElement) {
  const id = getFormValue(form, 'riskId')
  const title = getFormValue(form, 'title')
  const description = getFormValue(form, 'description')
  const severity = getFormValue(form, 'severity') as RiskSeverity
  const status = getFormValue(form, 'status') as RiskStatus
  const owner = getFormValue(form, 'owner')
  const lobId = getFormValue(form, 'lobId')
  const cluster = getFormValue(form, 'cluster')
  const mitigationNotes = getFormValue(form, 'mitigationNotes')
  if (!title || !severity || !status) return
  if (id) {
    updateRisk(id, { title, description, severity, status, owner: owner || undefined, lobId: lobId || undefined, cluster: cluster || undefined, mitigationNotes: mitigationNotes || undefined })
    showToast('Saved.')
  } else {
    createRisk({ title, description, severity, status, owner: owner || undefined, lobId: lobId || undefined, cluster: cluster || undefined, mitigationNotes: mitigationNotes || undefined })
    showToast('Added.')
  }
  state.riskModal = 'none'
  state.riskEditId = null
  state.riskLobId = null
  renderFromState()
}

setupEventDelegation()
loadAndRender()

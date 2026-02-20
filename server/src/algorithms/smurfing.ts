import type { FraudGraph, GraphEdge } from '../graph'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SmurfingResult {
  accountId: string
  patternType: 'fan_in' | 'fan_out'
  connectedAccounts: string[]
  transactionsIn72hrs: number
  ringId: string
}

// ── Constants ─────────────────────────────────────────────────────────────────

const FAN_THRESHOLD    = 10          // 10+ connections = suspicious
const WINDOW_72HRS_MS  = 72 * 60 * 60 * 1000

// ── Temporal analysis — count transactions within 72hr window ─────────────────

function countTransactionsInWindow(
  timestamps: Date[],
  referenceTime: Date
): number {
  return timestamps.filter(ts =>
    Math.abs(ts.getTime() - referenceTime.getTime()) <= WINDOW_72HRS_MS
  ).length
}

// ── Get edges involving an account within 72hr window ────────────────────────

function getEdgesInWindow(
  edges: GraphEdge[],
  accountId: string,
  direction: 'in' | 'out'
): GraphEdge[] {
  const relevant = edges.filter(e =>
    direction === 'out' ? e.source === accountId : e.target === accountId
  )
  if (relevant.length === 0) return []

  // Sort by timestamp
  relevant.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())

  // Find max cluster within 72hr window using sliding window
  let maxEdges: GraphEdge[] = []
  for (let i = 0; i < relevant.length; i++) {
    const window = relevant.filter(e =>
      Math.abs(
        e.timestamp.getTime() - relevant[i].timestamp.getTime()
      ) <= WINDOW_72HRS_MS
    )
    if (window.length > maxEdges.length) maxEdges = window
  }

  return maxEdges
}

// ── False positive guard — detect payroll/merchant accounts ──────────────────

function isLegitimateAccount(
  accountId: string,
  edges: GraphEdge[],
  direction: 'in' | 'out'
): boolean {
  const relevant = edges.filter(e =>
    direction === 'out' ? e.source === accountId : e.target === accountId
  )
  if (relevant.length < 2) return false

  // Check for regular intervals (payroll pattern)
  const times = relevant
    .map(e => e.timestamp.getTime())
    .sort((a, b) => a - b)

  const intervals: number[] = []
  for (let i = 1; i < times.length; i++) {
    intervals.push(times[i] - times[i - 1])
  }

  if (intervals.length < 2) return false

  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
  const variance    = intervals.reduce((sum, iv) =>
    sum + Math.pow(iv - avgInterval, 2), 0
  ) / intervals.length
  const stdDev      = Math.sqrt(variance)

  // Low variance = regular intervals = likely payroll or merchant
  const coefficientOfVariation = stdDev / avgInterval
  return coefficientOfVariation < 0.2   // < 20% variation = legitimate

}

// ── Main smurfing detector ────────────────────────────────────────────────────

export function detectSmurfing(
  graph: FraudGraph,
  ringOffset: number = 0
): SmurfingResult[] {
  const results: SmurfingResult[] = []
  let ringCounter = ringOffset + 1

  for (const [accountId, node] of graph.nodes) {

    // ── Fan-out detection (1 sender → 10+ receivers) ──────────────
    if (node.outDegree >= FAN_THRESHOLD) {
      const outEdges = getEdgesInWindow(graph.edges, accountId, 'out')

      if (outEdges.length >= FAN_THRESHOLD) {
        // Guard against legitimate merchants/payroll
        if (!isLegitimateAccount(accountId, graph.edges, 'out')) {
          const receivers = [...new Set(outEdges.map(e => e.target))]
          const txIn72hrs = countTransactionsInWindow(
            outEdges.map(e => e.timestamp),
            outEdges[0].timestamp
          )

          results.push({
            accountId,
            patternType:        'fan_out',
            connectedAccounts:  receivers,
            transactionsIn72hrs: txIn72hrs,
            ringId: `SMURF_${String(ringCounter++).padStart(3, '0')}`,
          })
        }
      }
    }

    // ── Fan-in detection (10+ senders → 1 receiver) ───────────────
    if (node.inDegree >= FAN_THRESHOLD) {
      const inEdges = getEdgesInWindow(graph.edges, accountId, 'in')

      if (inEdges.length >= FAN_THRESHOLD) {
        if (!isLegitimateAccount(accountId, graph.edges, 'in')) {
          const senders = [...new Set(inEdges.map(e => e.source))]
          const txIn72hrs = countTransactionsInWindow(
            inEdges.map(e => e.timestamp),
            inEdges[0].timestamp
          )

          results.push({
            accountId,
            patternType:        'fan_in',
            connectedAccounts:  senders,
            transactionsIn72hrs: txIn72hrs,
            ringId: `SMURF_${String(ringCounter++).padStart(3, '0')}`,
          })
        }
      }
    }
  }

  return results
}
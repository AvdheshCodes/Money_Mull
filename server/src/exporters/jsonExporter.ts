import type { SuspiciousAccount } from '../scoring'
import type { DetectedCycle } from '../algorithms/cycleDetection'
import type { SmurfingResult } from '../algorithms/smurfing'
import type { ShellNetworkResult } from '../algorithms/shellNetwork'
import type { FraudGraph } from '../graph'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface FraudRing {
  ring_id: string
  member_accounts: string[]
  pattern_type: 'cycle' | 'smurfing' | 'shell'
  risk_score: number
}

export interface JSONReport {
  suspicious_accounts: SuspiciousAccount[]
  fraud_rings: FraudRing[]
  summary: {
    total_accounts_analyzed: number
    suspicious_accounts_flagged: number
    fraud_rings_detected: number
    processing_time_seconds: number
  }
}

// ── Build fraud rings list ─────────────────────────────────────────────────────

function buildFraudRings(
  cycles: DetectedCycle[],
  smurfing: SmurfingResult[],
  shellNetworks: ShellNetworkResult[],
  suspiciousAccounts: SuspiciousAccount[]
): FraudRing[] {
  const rings: FraudRing[] = []

  // Score lookup for risk calculation
  const scoreMap = new Map(
    suspiciousAccounts.map(a => [a.account_id, a.suspicion_score])
  )

  const avgScore = (members: string[]) => {
    const scores = members.map(m => scoreMap.get(m) ?? 0)
    const total  = scores.reduce((a, b) => a + b, 0)
    return scores.length > 0
      ? parseFloat((total / scores.length).toFixed(1))
      : 0
  }

  // ── Cycle rings ──────────────────────────────────────────────────
  for (const cycle of cycles) {
    rings.push({
      ring_id:         cycle.ringId,
      member_accounts: cycle.members,
      pattern_type:    'cycle',
      risk_score:      avgScore(cycle.members),
    })
  }

  // ── Smurfing rings ───────────────────────────────────────────────
  for (const smurf of smurfing) {
    const members = [smurf.accountId, ...smurf.connectedAccounts]
    rings.push({
      ring_id:         smurf.ringId,
      member_accounts: members,
      pattern_type:    'smurfing',
      risk_score:      avgScore(members),
    })
  }

  // ── Shell network rings ───────────────────────────────────────────
  for (const shell of shellNetworks) {
    rings.push({
      ring_id:         shell.ringId,
      member_accounts: shell.chain,
      pattern_type:    'shell',
      risk_score:      avgScore(shell.chain),
    })
  }

  return rings
}

// ── Main JSON report builder ───────────────────────────────────────────────────

export function buildJSONReport(
  graph: FraudGraph,
  cycles: DetectedCycle[],
  smurfing: SmurfingResult[],
  shellNetworks: ShellNetworkResult[],
  suspiciousAccounts: SuspiciousAccount[],
  processingTimeMs: number
): JSONReport {
  const fraudRings = buildFraudRings(
    cycles,
    smurfing,
    shellNetworks,
    suspiciousAccounts
  )

  return {
    suspicious_accounts: suspiciousAccounts,
    fraud_rings:         fraudRings,
    summary: {
      total_accounts_analyzed:   graph.nodes.size,
      suspicious_accounts_flagged: suspiciousAccounts.length,
      fraud_rings_detected:      fraudRings.length,
      processing_time_seconds:   parseFloat(
        (processingTimeMs / 1000).toFixed(2)
      ),
    },
  }
}
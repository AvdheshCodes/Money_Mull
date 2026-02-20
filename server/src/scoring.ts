import type { FraudGraph } from './graph'
import type { DetectedCycle } from './algorithms/cycleDetection'
import type { SmurfingResult } from './algorithms/smurfing'
import type { ShellNetworkResult } from './algorithms/shellNetwork'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SuspiciousAccount {
  account_id: string
  suspicion_score: number
  detected_patterns: string[]
  ring_id: string
}

// ── Scoring weights ───────────────────────────────────────────────────────────

const WEIGHTS = {
  cycle_length_3:   40,   // strongest signal
  cycle_length_4:   35,
  cycle_length_5:   30,
  fan_out:          25,
  fan_in:           25,
  shell_network:    20,
  high_velocity:    15,   // many transactions in short time
  high_volume:       5,   // large total amount
}

// ── Velocity score — transactions per day ─────────────────────────────────────

function calculateVelocityScore(
  accountId: string,
  graph: FraudGraph
): { score: number; isHighVelocity: boolean } {
  const node = graph.nodes.get(accountId)
  if (!node || node.timestamps.length < 2) return { score: 0, isHighVelocity: false }

  const times = node.timestamps.map(t => t.getTime()).sort((a, b) => a - b)
  const spanMs = times[times.length - 1] - times[0]
  const spanDays = spanMs / (1000 * 60 * 60 * 24)

  if (spanDays === 0) return { score: WEIGHTS.high_velocity, isHighVelocity: true }

  const txPerDay = node.transactionCount / spanDays
  const isHighVelocity = txPerDay > 5

  return {
    score: isHighVelocity ? WEIGHTS.high_velocity : 0,
    isHighVelocity,
  }
}

// ── Main scoring function ─────────────────────────────────────────────────────

export function calculateSuspicionScores(
  graph: FraudGraph,
  cycles: DetectedCycle[],
  smurfing: SmurfingResult[],
  shellNetworks: ShellNetworkResult[]
): SuspiciousAccount[] {
  // account_id → accumulated score + patterns + ring
  const scoreMap = new Map<string, {
    score: number
    patterns: Set<string>
    ringId: string
  }>()

  const getOrCreate = (id: string, ringId: string) => {
    if (!scoreMap.has(id)) {
      scoreMap.set(id, { score: 0, patterns: new Set(), ringId })
    }
    const entry = scoreMap.get(id)!
    // Keep highest priority ring
    if (ringId && !entry.ringId) entry.ringId = ringId
    return entry
  }

  // ── Score cycle members ──────────────────────────────────────────
  for (const cycle of cycles) {
    const pattern = `cycle_length_${cycle.length}` as keyof typeof WEIGHTS
    const weight  = WEIGHTS[pattern] ?? WEIGHTS.cycle_length_5

    for (const memberId of cycle.members) {
      const entry = getOrCreate(memberId, cycle.ringId)
      entry.score += weight
      entry.patterns.add(pattern)
    }
  }

  // ── Score smurfing accounts ──────────────────────────────────────
  for (const smurf of smurfing) {
    const entry = getOrCreate(smurf.accountId, smurf.ringId)
    entry.score += WEIGHTS[smurf.patternType]
    entry.patterns.add(smurf.patternType)

    // Also add partial score to connected accounts
    for (const connected of smurf.connectedAccounts) {
      const connEntry = getOrCreate(connected, smurf.ringId)
      connEntry.score += 10
      connEntry.patterns.add(smurf.patternType)
    }
  }

  // ── Score shell network members ──────────────────────────────────
  for (const shell of shellNetworks) {
    for (const shellAccount of shell.shellAccounts) {
      const entry = getOrCreate(shellAccount, shell.ringId)
      entry.score += WEIGHTS.shell_network
      entry.patterns.add('layered_shell')
    }

    // Score chain endpoints too
    const first = shell.chain[0]
    const last  = shell.chain[shell.chain.length - 1]
    getOrCreate(first, shell.ringId).score += 10
    getOrCreate(last,  shell.ringId).score += 10
    scoreMap.get(first)?.patterns.add('layered_shell')
    scoreMap.get(last)?.patterns.add('layered_shell')
  }

  // ── Add velocity scores ──────────────────────────────────────────
  for (const [accountId] of scoreMap) {
    const { score, isHighVelocity } = calculateVelocityScore(accountId, graph)
    if (isHighVelocity) {
      const entry = scoreMap.get(accountId)!
      entry.score += score
      entry.patterns.add('high_velocity')
    }
  }

  // ── Normalize scores to 0–100 ────────────────────────────────────
  const maxPossible = 100
  const results: SuspiciousAccount[] = []

  for (const [accountId, entry] of scoreMap) {
    const normalizedScore = Math.min(
      parseFloat(((entry.score / maxPossible) * 100).toFixed(1)),
      100
    )

    // Only include accounts with meaningful suspicion
    if (normalizedScore >= 5) {
      results.push({
        account_id:        accountId,
        suspicion_score:   normalizedScore,
        detected_patterns: Array.from(entry.patterns),
        ring_id:           entry.ringId ?? '',
      })
    }
  }

  // Sort descending by suspicion score — judges require this
  results.sort((a, b) => b.suspicion_score - a.suspicion_score)

  return results
}
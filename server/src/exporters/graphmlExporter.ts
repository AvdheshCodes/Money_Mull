import type { FraudGraph, GraphEdge } from '../graph'
import type { SuspiciousAccount } from '../scoring'

// ── Helpers ───────────────────────────────────────────────────────────────────

function escapeXml(str: string): string {
  return str
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&apos;')
}

function getNodeType(
  accountId: string,
  suspiciousAccounts: SuspiciousAccount[]
): string {
  const account = suspiciousAccounts.find(a => a.account_id === accountId)
  if (!account) return 'normal'
  if (account.suspicion_score > 75) return 'aggregator'
  if (account.suspicion_score > 40) return 'mule'
  return 'origin'
}

// ── Main GraphML builder ───────────────────────────────────────────────────────

export function buildGraphML(
  graph: FraudGraph,
  suspiciousAccounts: SuspiciousAccount[]
): string {
  const suspiciousMap = new Map(
    suspiciousAccounts.map(a => [a.account_id, a])
  )

  const lines: string[] = []

  // Header
  lines.push('<?xml version="1.0" encoding="UTF-8"?>')
  lines.push('<graphml>')

  // Key definitions
  lines.push('  <key id="node_type"          for="node" attr.name="node_type"          attr.type="string"/>')
  lines.push('  <key id="suspicion_score"    for="node" attr.name="suspicion_score"    attr.type="double"/>')
  lines.push('  <key id="ring_id"            for="node" attr.name="ring_id"            attr.type="string"/>')
  lines.push('  <key id="detected_patterns"  for="node" attr.name="detected_patterns"  attr.type="string"/>')
  lines.push('  <key id="transaction_count"  for="node" attr.name="transaction_count"  attr.type="int"/>')
  lines.push('  <key id="total_amount"       for="node" attr.name="total_amount"       attr.type="double"/>')
  lines.push('  <key id="amount"             for="edge" attr.name="amount"             attr.type="double"/>')
  lines.push('  <key id="timestamp"          for="edge" attr.name="timestamp"          attr.type="string"/>')

  lines.push('  <graph id="G" edgedefault="directed">')

  // Nodes
  for (const [nodeId, node] of graph.nodes) {
    const suspicious = suspiciousMap.get(nodeId)
    const nodeType   = getNodeType(nodeId, suspiciousAccounts)
    const score      = suspicious?.suspicion_score ?? 0
    const ringId     = suspicious?.ring_id ?? ''
    const patterns   = suspicious?.detected_patterns.join(',') ?? ''

    lines.push(`    <node id="${escapeXml(nodeId)}">`)
    lines.push(`      <data key="node_type">${nodeType}</data>`)
    lines.push(`      <data key="suspicion_score">${score}</data>`)

    if (ringId) {
      lines.push(`      <data key="ring_id">${escapeXml(ringId)}</data>`)
    }
    if (patterns) {
      lines.push(`      <data key="detected_patterns">${escapeXml(patterns)}</data>`)
    }

    lines.push(`      <data key="transaction_count">${node.transactionCount}</data>`)
    lines.push(`      <data key="total_amount">${parseFloat((node.totalSent + node.totalReceived).toFixed(2))}</data>`)
    lines.push(`    </node>`)
  }

  // Edges
  graph.edges.forEach((edge: GraphEdge, index: number) => {
    lines.push(`    <edge id="e${index}" source="${escapeXml(edge.source)}" target="${escapeXml(edge.target)}">`)
    lines.push(`      <data key="amount">${edge.amount}</data>`)
    lines.push(`      <data key="timestamp">${edge.timestamp.toISOString()}</data>`)
    lines.push(`    </edge>`)
  })

  lines.push('  </graph>')
  lines.push('</graphml>')

  return lines.join('\n')
}
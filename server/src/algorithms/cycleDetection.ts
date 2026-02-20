import type { FraudGraph } from '../graph'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface DetectedCycle {
  members: string[]
  length: number
  ringId: string
}

// ── DFS based cycle detection (Johnson's algorithm simplified) ────────────────

export function detectCycles(graph: FraudGraph): DetectedCycle[] {
  const adjacency = graph.adjacencyList
  const nodes     = Array.from(graph.nodes.keys())
  const cycles: DetectedCycle[] = []
  const seenCycles  = new Set<string>()
  let ringCounter   = 1

  // DFS to find cycles of length 3–5
  function dfs(
    startNode: string,
    currentNode: string,
    path: string[],
    visited: Set<string>
  ) {
    // Path too long — prune
    if (path.length > 5) return

    const neighbors = adjacency.get(currentNode) ?? []

    for (const neighbor of neighbors) {
      // Found a cycle back to start
      if (neighbor === startNode && path.length >= 3) {
        const cycle     = [...path]
        const cycleKey  = [...cycle].sort().join(',')

        if (!seenCycles.has(cycleKey)) {
          seenCycles.add(cycleKey)
          cycles.push({
            members: cycle,
            length:  cycle.length,
            ringId:  `RING_${String(ringCounter++).padStart(3, '0')}`,
          })
        }
        continue
      }

      // Continue DFS if not visited and path not too long
      if (!visited.has(neighbor) && path.length < 5) {
        visited.add(neighbor)
        dfs(startNode, neighbor, [...path, neighbor], visited)
        visited.delete(neighbor)
      }
    }
  }

  // Run DFS from every node
  for (const node of nodes) {
    const visited = new Set<string>([node])
    dfs(node, node, [node], visited)
  }

  return cycles
}
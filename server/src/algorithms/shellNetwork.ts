import type { FraudGraph } from '../graph'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ShellNetworkResult {
  chain: string[]
  shellAccounts: string[]   // intermediate low-activity accounts
  hopCount: number
  ringId: string
}

// ── Constants ─────────────────────────────────────────────────────────────────

const MIN_HOPS            = 3    // minimum chain length
const MAX_HOPS            = 6    // maximum chain length to search
const SHELL_TX_THRESHOLD  = 3    // accounts with ≤ 3 transactions = shell

// ── Check if account is a shell account ──────────────────────────────────────

function isShellAccount(
  accountId: string,
  graph: FraudGraph
): boolean {
  const node = graph.nodes.get(accountId)
  if (!node) return false
  return node.transactionCount <= SHELL_TX_THRESHOLD
}

// ── DFS to find layered shell chains ─────────────────────────────────────────

export function detectShellNetworks(
  graph: FraudGraph,
  ringOffset: number = 0
): ShellNetworkResult[] {
  const results:     ShellNetworkResult[] = []
  const seenChains   = new Set<string>()
  let ringCounter    = ringOffset + 1

  function dfs(
    currentNode: string,
    path: string[],
    shellsInPath: string[]
  ) {
    // Exceeded max hops — prune
    if (path.length > MAX_HOPS) return

    const neighbors = graph.adjacencyList.get(currentNode) ?? []

    for (const neighbor of neighbors) {
      // Avoid loops
      if (path.includes(neighbor)) continue

      const newPath   = [...path, neighbor]
      const newShells = isShellAccount(neighbor, graph)
        ? [...shellsInPath, neighbor]
        : shellsInPath

      // Valid shell chain — at least MIN_HOPS with shell intermediaries
      if (
        newPath.length >= MIN_HOPS &&
        newShells.length >= 1
      ) {
        // Only count if intermediaries (not first/last) are shells
        const intermediaries = newPath.slice(1, -1)
        const shellIntermediaries = intermediaries.filter(n =>
          isShellAccount(n, graph)
        )

        if (shellIntermediaries.length >= 1) {
          const chainKey = newPath.join('->')
          if (!seenChains.has(chainKey)) {
            seenChains.add(chainKey)
            results.push({
              chain:        newPath,
              shellAccounts: shellIntermediaries,
              hopCount:     newPath.length - 1,
              ringId: `SHELL_${String(ringCounter++).padStart(3, '0')}`,
            })
          }
        }
      }

      // Continue DFS
      if (newPath.length < MAX_HOPS) {
        dfs(neighbor, newPath, newShells)
      }
    }
  }

  // Start DFS from every node
  for (const nodeId of graph.nodes.keys()) {
    dfs(nodeId, [nodeId], [])
  }

  return results
}
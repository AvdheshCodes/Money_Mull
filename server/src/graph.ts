// ── Graph Data Structures ─────────────────────────────────────────────────────

export interface Transaction {
  transaction_id: string
  sender_id: string
  receiver_id: string
  amount: number
  timestamp: Date
}

export interface AccountNode {
  id: string
  totalSent: number
  totalReceived: number
  transactionCount: number
  inDegree: number
  outDegree: number
  neighbors: Set<string>
  incomingFrom: Set<string>
  outgoingTo: Set<string>
  timestamps: Date[]
}

export interface GraphEdge {
  source: string
  target: string
  amount: number
  timestamp: Date
}

export interface FraudGraph {
  nodes: Map<string, AccountNode>
  edges: GraphEdge[]
  adjacencyList: Map<string, string[]>       // outgoing
  reverseAdjacency: Map<string, string[]>    // incoming
}

// ── Build graph from transactions ────────────────────────────────────────────

export function buildGraph(transactions: Transaction[]): FraudGraph {
  const nodes     = new Map<string, AccountNode>()
  const edges: GraphEdge[] = []
  const adjacencyList     = new Map<string, string[]>()
  const reverseAdjacency  = new Map<string, string[]>()

  const getOrCreate = (id: string): AccountNode => {
    if (!nodes.has(id)) {
      nodes.set(id, {
        id,
        totalSent: 0,
        totalReceived: 0,
        transactionCount: 0,
        inDegree: 0,
        outDegree: 0,
        neighbors: new Set(),
        incomingFrom: new Set(),
        outgoingTo: new Set(),
        timestamps: [],
      })
      adjacencyList.set(id, [])
      reverseAdjacency.set(id, [])
    }
    return nodes.get(id)!
  }

  for (const tx of transactions) {
    const sender   = getOrCreate(tx.sender_id)
    const receiver = getOrCreate(tx.receiver_id)

    // Update sender stats
    sender.totalSent        += tx.amount
    sender.transactionCount += 1
    sender.outDegree        += 1
    sender.neighbors.add(tx.receiver_id)
    sender.outgoingTo.add(tx.receiver_id)
    sender.timestamps.push(tx.timestamp)

    // Update receiver stats
    receiver.totalReceived     += tx.amount
    receiver.transactionCount  += 1
    receiver.inDegree          += 1
    receiver.neighbors.add(tx.sender_id)
    receiver.incomingFrom.add(tx.sender_id)
    receiver.timestamps.push(tx.timestamp)

    // Add edge
    edges.push({
      source:    tx.sender_id,
      target:    tx.receiver_id,
      amount:    tx.amount,
      timestamp: tx.timestamp,
    })

    // Update adjacency lists
    adjacencyList.get(tx.sender_id)!.push(tx.receiver_id)
    reverseAdjacency.get(tx.receiver_id)!.push(tx.sender_id)
  }

  return { nodes, edges, adjacencyList, reverseAdjacency }
}
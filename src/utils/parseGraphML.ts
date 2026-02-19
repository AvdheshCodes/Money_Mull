export type NodeType = 'origin' | 'mule' | 'aggregator' | 'normal'

export interface CytoscapeNode {
  data: {
    id: string
    label: string
    nodeType: NodeType
    suspicionScore: number
    ringId: string | null
    transactionCount: number
    totalAmount: number
    detectedPatterns: string[]
  }
}

export interface CytoscapeEdge {
  data: {
    id: string
    source: string
    target: string
    amount?: number
    timestamp?: string
  }
}

export interface GraphData {
  nodes: CytoscapeNode[]
  edges: CytoscapeEdge[]
}

// Safely query elements regardless of XML namespace
function getElements(xmlDoc: Document, tagName: string): Element[] {
  // Try without namespace first
  let elements = Array.from(xmlDoc.getElementsByTagName(tagName))
  // If empty try with local name matching
  if (elements.length === 0) {
    elements = Array.from(xmlDoc.getElementsByTagNameNS('*', tagName))
  }
  return elements
}

// Get <data key="xxx"> value from a node/edge element
function getData(element: Element, key: string): string | null {
  const dataElements = Array.from(element.getElementsByTagNameNS('*', 'data'))
    .concat(Array.from(element.getElementsByTagName('data')))

  // Deduplicate
  const seen = new Set<Element>()
  const all = dataElements.filter(el => {
    if (seen.has(el)) return false
    seen.add(el)
    return true
  })

  const found = all.find(el => el.getAttribute('key') === key)
  return found?.textContent ?? null
}

export function parseGraphML(xmlString: string): GraphData {
  const parser = new DOMParser()
  const xmlDoc = parser.parseFromString(xmlString, 'application/xml')

  const parseError = xmlDoc.querySelector('parsererror')
  if (parseError) {
    throw new Error('Invalid GraphML file: XML parsing failed.')
  }

  // Parse nodes
  const nodeElements = getElements(xmlDoc, 'node')
  if (nodeElements.length === 0) {
    throw new Error('No nodes found in GraphML file.')
  }

  const nodes: CytoscapeNode[] = nodeElements.map((node) => {
    const id = node.getAttribute('id') ?? 'unknown'
    const suspicionScore = parseFloat(getData(node, 'suspicion_score') ?? '0')
    const nodeType = (getData(node, 'node_type') as NodeType) ?? 'normal'
    const ringId = getData(node, 'ring_id')
    const transactionCount = parseInt(getData(node, 'transaction_count') ?? '0')
    const totalAmount = parseFloat(getData(node, 'total_amount') ?? '0')
    const patternsRaw = getData(node, 'detected_patterns')
    const detectedPatterns = patternsRaw ? patternsRaw.split(',') : []

    return {
      data: {
        id,
        label: id,
        nodeType,
        suspicionScore,
        ringId,
        transactionCount,
        totalAmount,
        detectedPatterns,
      },
    }
  })

  // Parse edges
  const edgeElements = getElements(xmlDoc, 'edge')
  const edges: CytoscapeEdge[] = edgeElements.map((edge, index) => {
    const source = edge.getAttribute('source') ?? ''
    const target = edge.getAttribute('target') ?? ''
    const amount = parseFloat(getData(edge, 'amount') ?? '0')
    const timestamp = getData(edge, 'timestamp') ?? undefined

    return {
      data: {
        id: `edge-${index}`,
        source,
        target,
        amount,
        timestamp,
      },
    }
  })

  return { nodes, edges }
}

export function enrichGraphData(
  graphData: GraphData,
  suspiciousAccounts: {
    account_id: string
    suspicion_score: number
    detected_patterns: string[]
    ring_id: string
  }[]
): GraphData {
  const suspiciousMap = new Map(
    suspiciousAccounts.map((acc) => [acc.account_id, acc])
  )

  const enrichedNodes = graphData.nodes.map((node) => {
    const match = suspiciousMap.get(node.data.id)
    if (!match) return node

    return {
      ...node,
      data: {
        ...node.data,
        suspicionScore: match.suspicion_score,
        ringId: match.ring_id,
        detectedPatterns: match.detected_patterns,
        nodeType: match.suspicion_score > 75
          ? 'aggregator'
          : match.suspicion_score > 40
          ? 'mule'
          : 'normal' as NodeType,
      },
    }
  })

  return { nodes: enrichedNodes, edges: graphData.edges }
}
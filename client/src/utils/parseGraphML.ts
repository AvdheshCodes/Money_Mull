import type { GraphData, CytoscapeNode, CytoscapeEdge, NodeType } from '../types/graphTypes'

function getElements(xmlDoc: Document, tagName: string): Element[] {
  const direct = Array.from(xmlDoc.getElementsByTagName(tagName))
  if (direct.length > 0) return direct
  return Array.from(xmlDoc.getElementsByTagNameNS('*', tagName))
}

function getData(element: Element, key: string): string | null {
  const all = [
    ...Array.from(element.getElementsByTagName('data')),
    ...Array.from(element.getElementsByTagNameNS('*', 'data')),
  ]
  const seen = new Set<Element>()
  const unique = all.filter(el => {
    if (seen.has(el)) return false
    seen.add(el)
    return true
  })
  return unique.find(el => el.getAttribute('key') === key)?.textContent ?? null
}

export function parseGraphML(xmlString: string): GraphData {
  const parser = new DOMParser()
  const xmlDoc = parser.parseFromString(xmlString, 'application/xml')

  if (xmlDoc.querySelector('parsererror')) {
    throw new Error('Invalid GraphML file: XML parsing failed.')
  }

  const nodeElements = getElements(xmlDoc, 'node')
  if (nodeElements.length === 0) {
    throw new Error('No nodes found in GraphML file.')
  }

  const nodes: CytoscapeNode[] = nodeElements.map(node => {
    const id               = node.getAttribute('id') ?? 'unknown'
    const suspicionScore   = parseFloat(getData(node, 'suspicion_score')    ?? '0')
    const nodeType         = (getData(node, 'node_type') as NodeType)        ?? 'normal'
    const ringId           = getData(node, 'ring_id')
    const transactionCount = parseInt(getData(node, 'transaction_count')     ?? '0')
    const totalAmount      = parseFloat(getData(node, 'total_amount')        ?? '0')
    const patternsRaw      = getData(node, 'detected_patterns')
    const detectedPatterns = patternsRaw ? patternsRaw.split(',') : []

    return {
      data: {
        id, label: id,
        nodeType, suspicionScore, ringId,
        transactionCount, totalAmount, detectedPatterns,
      },
    }
  })

  const edgeElements = getElements(xmlDoc, 'edge')
  const edges: CytoscapeEdge[] = edgeElements.map((edge, index) => ({
    data: {
      id:        `edge-${index}`,
      source:    edge.getAttribute('source') ?? '',
      target:    edge.getAttribute('target') ?? '',
      amount:    parseFloat(getData(edge, 'amount')    ?? '0'),
      timestamp: getData(edge, 'timestamp') ?? undefined,
    },
  }))

  return { nodes, edges }
}
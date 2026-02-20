export type NodeType = 'origin' | 'mule' | 'aggregator' | 'normal'

export type LayoutName =
  | 'dagre'
  | 'cose'
  | 'circle'
  | 'breadthfirst'
  | 'concentric'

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

export interface TooltipState {
  visible: boolean
  x: number
  y: number
  nodeId: string
  nodeType: string
  suspicionScore: number
  ringId: string | null
  detectedPatterns: string[]
  transactionCount: number
  totalAmount: number
}
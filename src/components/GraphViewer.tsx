import { useEffect, useRef, memo, useState, useCallback, useMemo } from 'react'
import cytoscape from 'cytoscape'
import dagre from 'cytoscape-dagre'
import type { GraphData } from '../utils/parseGraphML'

cytoscape.use(dagre)

// ── Types ────────────────────────────────────────────────────────────
interface GraphViewerProps { data: GraphData }

interface TooltipState {
  visible: boolean; x: number; y: number
  nodeId: string; nodeType: string; suspicionScore: number
  ringId: string | null; detectedPatterns: string[]
  transactionCount: number; totalAmount: number
}

type LayoutName = 'dagre' | 'cose' | 'circle' | 'breadthfirst' | 'concentric'
type NodeType   = 'origin' | 'mule' | 'aggregator' | 'normal'

// ── Constants ────────────────────────────────────────────────────────
const NODE_COLORS: Record<NodeType, { bg: string; border: string }> = {
  origin:     { bg: '#8e44ad', border: '#6c3483' },
  aggregator: { bg: '#E74C3C', border: '#c0392b' },
  mule:       { bg: '#e67e22', border: '#ca6f1e' },
  normal:     { bg: '#4A90D9', border: '#2471a3' },
}

const RISK_LABEL: Record<string, string> = {
  aggregator: '🔴 HIGH RISK',
  mule:       '🟠 MEDIUM RISK',
  origin:     '🟣 ORIGIN',
  normal:     '🟢 NORMAL',
}

const LAYOUT_OPTIONS: { label: string; value: LayoutName }[] = [
  { label: '⚡ Hierarchical',   value: 'dagre'        },
  { label: '🔵 Force-Directed', value: 'cose'         },
  { label: '⭕ Circle',         value: 'circle'       },
  { label: '🌲 Breadth-First',  value: 'breadthfirst' },
  { label: '🎯 Concentric',     value: 'concentric'   },
]

// ── Helpers ──────────────────────────────────────────────────────────
function scoreToHeatColor(score: number): string {
  const hue = 120 - (score / 100) * 120
  return `hsl(${hue}, 90%, 45%)`
}

function buildLayout(name: LayoutName, isLarge: boolean): cytoscape.LayoutOptions {
  switch (name) {
    case 'dagre':
      return {
        name: 'dagre', rankDir: 'LR', nodeSep: 60, rankSep: 100,
        animate: !isLarge, animationDuration: 600,
      } as cytoscape.LayoutOptions
    case 'cose':
      return {
        name: 'cose', animate: !isLarge, randomize: false,
        componentSpacing: 40, nodeRepulsion: () => 400000,
        edgeElasticity: () => 100, gravity: 80, numIter: 1000,
        initialTemp: 200, coolingFactor: 0.95, minTemp: 1.0,
      } as cytoscape.LayoutOptions
    case 'circle':
      return {
        name: 'circle', animate: !isLarge, animationDuration: 500,
        padding: 40, avoidOverlap: true,
      } as cytoscape.LayoutOptions
    case 'breadthfirst':
      return {
        name: 'breadthfirst', animate: !isLarge, animationDuration: 500,
        directed: true, padding: 40, spacingFactor: 1.5, avoidOverlap: true,
      } as cytoscape.LayoutOptions
    case 'concentric':
      return {
        name: 'concentric', animate: !isLarge, animationDuration: 500,
        padding: 40, minNodeSpacing: 40,
        concentric: (node: any) => node.degree(),
        levelWidth: () => 2,
      } as cytoscape.LayoutOptions
  }
}

// BFS path finder — tries directed first, falls back to undirected
function bfsPath(cy: cytoscape.Core, srcId: string, tgtId: string): string[] {
  // Directed BFS
  const visited = new Set<string>()
  const queue: { id: string; path: string[] }[] = [{ id: srcId, path: [srcId] }]
  while (queue.length > 0) {
    const { id, path } = queue.shift()!
    if (id === tgtId) return path
    if (visited.has(id)) continue
    visited.add(id)
    cy.getElementById(id).outgoers('node').forEach((n: any) => {
      if (!visited.has(n.id()))
        queue.push({ id: n.id(), path: [...path, n.id()] })
    })
  }
  // Undirected fallback
  const v2 = new Set<string>()
  const q2: { id: string; path: string[] }[] = [{ id: srcId, path: [srcId] }]
  while (q2.length > 0) {
    const { id, path } = q2.shift()!
    if (id === tgtId) return path
    if (v2.has(id)) continue
    v2.add(id)
    cy.getElementById(id).neighborhood('node').forEach((n: any) => {
      if (!v2.has(n.id()))
        q2.push({ id: n.id(), path: [...path, n.id()] })
    })
  }
  return []
}

// ── Component ─────────────────────────────────────────────────────────
const GraphViewer = memo(function GraphViewer({ data }: GraphViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const cyRef        = useRef<cytoscape.Core | null>(null)
  const animFrameRef = useRef<number>(0)
  const canvasRef    = useRef<HTMLCanvasElement | null>(null)

  // Stale-ref pattern so event listeners always read fresh values
  const pathTracerModeRef = useRef(false)
  const pathSourceRef     = useRef<string | null>(null)
  const pathTargetRef     = useRef<string | null>(null)

  // ── State ──────────────────────────────────────────────────────────
  const [selectedLayout, setSelectedLayout] = useState<LayoutName>('dagre')
  const [dropdownOpen,   setDropdownOpen]   = useState(false)
  const [heatmapMode,    setHeatmapMode]    = useState(false)
  const [animationMode,  setAnimationMode]  = useState(false)
  const [isolatedRing,   setIsolatedRing]   = useState<string | null>(null)
  const [pathTracerMode, setPathTracerMode] = useState(false)
  const [pathSource,     setPathSource]     = useState<string | null>(null)
  const [pathTarget,     setPathTarget]     = useState<string | null>(null)
  const [pathStatus,     setPathStatus]     = useState('')
  const [searchValue,    setSearchValue]    = useState('')
  const [searchError,    setSearchError]    = useState<string | null>(null)
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false, x: 0, y: 0, nodeId: '', nodeType: 'normal',
    suspicionScore: 0, ringId: null, detectedPatterns: [],
    transactionCount: 0, totalAmount: 0,
  })

  const isLargeGraph = data.nodes.length > 500

  // Sync refs with state
  useEffect(() => { pathTracerModeRef.current = pathTracerMode }, [pathTracerMode])
  useEffect(() => { pathSourceRef.current = pathSource },         [pathSource])
  useEffect(() => { pathTargetRef.current = pathTarget },         [pathTarget])

  // ── Computed ───────────────────────────────────────────────────────
  const ringIds = useMemo(() => {
    const ids = new Set<string>()
    data.nodes.forEach(n => { if (n.data.ringId) ids.add(n.data.ringId) })
    return Array.from(ids).sort()
  }, [data])

  const maxAmount = useMemo(() => {
    const amounts = data.edges.map(e => (e.data as any).amount ?? 0)
    return Math.max(...amounts, 1)
  }, [data])

  // ── Layout switch ──────────────────────────────────────────────────
  const applyLayout = useCallback((name: LayoutName) => {
    if (!cyRef.current) return
    const layout = cyRef.current.layout(buildLayout(name, isLargeGraph))
    layout.run()
    cyRef.current.once('layoutstop', () => {
      cyRef.current?.fit(undefined, 60)
      cyRef.current?.center()
    })
  }, [isLargeGraph])

  const handleLayoutChange = (name: LayoutName) => {
    setSelectedLayout(name)
    setDropdownOpen(false)
    applyLayout(name)
  }

  // ── Heatmap ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!cyRef.current) return
    if (heatmapMode) {
      cyRef.current.nodes().forEach(node => {
        const score = node.data('suspicionScore') ?? 0
        const color = scoreToHeatColor(score)
        node.style({ 'background-color': color, 'border-color': color })
      })
    } else {
      cyRef.current.nodes().forEach(node => {
        const type   = (node.data('nodeType') ?? 'normal') as NodeType
        const colors = NODE_COLORS[type] ?? NODE_COLORS.normal
        node.style({ 'background-color': colors.bg, 'border-color': colors.border })
      })
    }
  }, [heatmapMode])

  // ── Ring isolation ─────────────────────────────────────────────────
  const isolateRing = useCallback((ringId: string | null) => {
    if (!cyRef.current) return
    setIsolatedRing(ringId)
    if (!ringId) {
      cyRef.current.elements().style('display', 'element')
      cyRef.current.fit(undefined, 60)
      return
    }
    const ringNodes = cyRef.current.nodes().filter(n => n.data('ringId') === ringId)
    const ringEdges = cyRef.current.edges().filter(e =>
      e.source().data('ringId') === ringId &&
      e.target().data('ringId') === ringId
    )
    cyRef.current.elements().style('display', 'none')
    ringNodes.style('display', 'element')
    ringEdges.style('display', 'element')
    cyRef.current.fit(ringNodes, 80)
  }, [])

  // ── Path tracer ────────────────────────────────────────────────────
  const tracePath = useCallback((srcId: string, tgtId: string) => {
    const cy = cyRef.current
    if (!cy) return
    const path = bfsPath(cy, srcId, tgtId)
    if (path.length === 0) {
      setPathStatus(`❌ No path found between ${srcId} and ${tgtId}`)
      cy.elements().removeClass('highlighted dimmed')
      return
    }
    setPathStatus(`✅ Path (${path.length} hops): ${path.join(' → ')}`)
    cy.elements().addClass('dimmed').removeClass('highlighted')
    path.forEach(id => {
      cy.getElementById(id).removeClass('dimmed').addClass('highlighted')
    })
    for (let i = 0; i < path.length - 1; i++) {
      cy.edges().filter(e =>
        (e.source().id() === path[i] && e.target().id() === path[i + 1]) ||
        (e.source().id() === path[i + 1] && e.target().id() === path[i])
      ).removeClass('dimmed').addClass('highlighted')
    }
    const pathNodes = cy.nodes().filter(n => path.includes(n.id()))
    cy.animate({ fit: { eles: pathNodes, padding: 80 }, duration: 600 })
  }, [])

  const resetPathTracer = useCallback(() => {
    setPathSource(null); setPathTarget(null); setPathStatus('')
    pathSourceRef.current = null; pathTargetRef.current = null
    cyRef.current?.nodes().removeClass('path-source')
    cyRef.current?.elements().removeClass('highlighted dimmed')
  }, [])

  const togglePathTracer = () => {
    const next = !pathTracerMode
    setPathTracerMode(next)
    if (!next) { resetPathTracer() }
    else {
      setPathStatus('🖱️ Click a source node...')
      cyRef.current?.elements().removeClass('highlighted dimmed')
    }
  }

  // ── Money flow animation ───────────────────────────────────────────
  useEffect(() => {
    if (!animationMode || !containerRef.current || !cyRef.current) {
      cancelAnimationFrame(animFrameRef.current)
      canvasRef.current?.remove()
      canvasRef.current = null
      return
    }

    const canvas      = document.createElement('canvas')
    canvas.style.cssText =
      'position:absolute;top:0;left:0;pointer-events:none;border-radius:8px;'
    canvas.width  = containerRef.current.offsetWidth
    canvas.height = containerRef.current.offsetHeight
    containerRef.current.appendChild(canvas)
    canvasRef.current = canvas

    // Spawn 1–2 particles per edge
    const particles: { edgeId: string; progress: number; speed: number }[] = []
    cyRef.current.edges().forEach(edge => {
      const count = Math.floor(Math.random() * 2) + 1
      for (let i = 0; i < count; i++) {
        particles.push({
          edgeId:   edge.id(),
          progress: Math.random(),
          speed:    0.003 + Math.random() * 0.004,
        })
      }
    })

    const draw = () => {
      const ctx = canvas.getContext('2d')
      if (!ctx || !cyRef.current) return
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      particles.forEach(p => {
        p.progress += p.speed
        if (p.progress > 1) p.progress = 0

        const edge = cyRef.current!.getElementById(p.edgeId)
        if (!edge || edge.removed()) return

        const src = edge.source().renderedPosition()
        const tgt = edge.target().renderedPosition()
        const x   = src.x + (tgt.x - src.x) * p.progress
        const y   = src.y + (tgt.y - src.y) * p.progress

        const grad = ctx.createRadialGradient(x, y, 0, x, y, 6)
        grad.addColorStop(0,   'rgba(241,196,15,1)')
        grad.addColorStop(0.5, 'rgba(230,126,34,0.7)')
        grad.addColorStop(1,   'rgba(231,76,60,0)')

        ctx.beginPath()
        ctx.arc(x, y, 6, 0, Math.PI * 2)
        ctx.fillStyle = grad
        ctx.fill()
      })

      animFrameRef.current = requestAnimationFrame(draw)
    }
    draw()

    return () => {
      cancelAnimationFrame(animFrameRef.current)
      canvas.remove()
      canvasRef.current = null
    }
  }, [animationMode, data])

  // ── Search ────────────────────────────────────────────────────────
  const handleSearch = useCallback(() => {
    const cy = cyRef.current
    if (!cy) return
    const term = searchValue.trim()
    if (!term) { setSearchError('Please enter a node ID.'); return }
    const found = cy.getElementById(term)
    if (found.length === 0) { setSearchError(`No node found: "${term}"`); return }
    setSearchError(null)
    cy.elements().removeClass('highlighted dimmed')
    const neighborhood = found.closedNeighborhood()
    cy.elements().not(neighborhood).addClass('dimmed')
    neighborhood.addClass('highlighted')
    cy.animate({ fit: { eles: found, padding: 150 }, duration: 600 })
  }, [searchValue])

  // ── Main Cytoscape init ───────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return
    if (cyRef.current) cyRef.current.destroy()

    cyRef.current = cytoscape({
      container: containerRef.current,
      elements:  [...data.nodes, ...data.edges],
      layout:    buildLayout(selectedLayout, isLargeGraph),
      textureOnViewport: isLargeGraph,
      hideEdgesOnViewport: isLargeGraph,
      motionBlur: false,

      style: [
        // ── Normal ──────────────────────────────────────────────────
        {
          selector: 'node[nodeType = "normal"]',
          style: {
            'background-color': NODE_COLORS.normal.bg,
            'border-color':     NODE_COLORS.normal.border,
            'border-width': 2,
            'width':  'mapData(suspicionScore, 0, 100, 32, 62)',
            'height': 'mapData(suspicionScore, 0, 100, 32, 62)',
            'label':  isLargeGraph ? '' : 'data(label)',
            'color': '#fff', 'font-size': '11px',
            'text-valign': 'center', 'text-halign': 'center',
          },
        },
        // ── Mule ────────────────────────────────────────────────────
        {
          selector: 'node[nodeType = "mule"]',
          style: {
            'background-color': NODE_COLORS.mule.bg,
            'border-color':     NODE_COLORS.mule.border,
            'border-width': 3,
            'width':  'mapData(suspicionScore, 0, 100, 38, 68)',
            'height': 'mapData(suspicionScore, 0, 100, 38, 68)',
            'label':  isLargeGraph ? '' : 'data(label)',
            'color': '#fff', 'font-size': '11px', 'font-weight': 'bold',
            'text-valign': 'center', 'text-halign': 'center',
          },
        },
        // ── Aggregator ──────────────────────────────────────────────
        {
          selector: 'node[nodeType = "aggregator"]',
          style: {
            'background-color': NODE_COLORS.aggregator.bg,
            'border-color':     NODE_COLORS.aggregator.border,
            'border-width': 4,
            'width':  'mapData(suspicionScore, 0, 100, 48, 80)',
            'height': 'mapData(suspicionScore, 0, 100, 48, 80)',
            'label': 'data(label)',
            'color': '#fff', 'font-size': '11px', 'font-weight': 'bold',
            'text-valign': 'center', 'text-halign': 'center',
            'shadow-blur': 20, 'shadow-color': '#E74C3C',
            'shadow-opacity': 0.8, 'shadow-offset-x': 0, 'shadow-offset-y': 0,
          },
        },
        // ── Origin ──────────────────────────────────────────────────
        {
          selector: 'node[nodeType = "origin"]',
          style: {
            'background-color': NODE_COLORS.origin.bg,
            'border-color':     NODE_COLORS.origin.border,
            'border-width': 3,
            'width':  'mapData(suspicionScore, 0, 100, 38, 68)',
            'height': 'mapData(suspicionScore, 0, 100, 38, 68)',
            'label':  isLargeGraph ? '' : 'data(label)',
            'color': '#fff', 'font-size': '11px', 'font-weight': 'bold',
            'text-valign': 'center', 'text-halign': 'center',
          },
        },
        // ── Ring members: yellow dashed border ───────────────────────
        {
          selector: 'node[?ringId]',
          style: {
            'border-width': 4,
            'border-style': 'dashed',
            'border-color': '#f1c40f',
          },
        },
        // ── Edges scaled by amount ───────────────────────────────────
        {
          selector: 'edge',
          style: {
            'width': `mapData(amount, 0, ${maxAmount}, 1, 8)`,
            'line-color':          '#4a5568',
            'target-arrow-color':  '#4a5568',
            'target-arrow-shape':  'triangle',
            'curve-style': isLargeGraph ? 'haystack' : 'bezier',
            'opacity': 0.7,
          },
        },
        // ── Interaction states ───────────────────────────────────────
        {
          selector: 'node:selected',
          style: {
            'border-color': '#fff', 'border-width': 4,
            'label': 'data(label)', 'font-size': '13px',
          },
        },
        {
          selector: '.highlighted',
          style: {
            'border-color': '#f1c40f', 'border-width': 4,
            'label': 'data(label)', 'opacity': 1,
          },
        },
        {
          selector: 'edge.highlighted',
          style: {
            'line-color': '#f1c40f', 'target-arrow-color': '#f1c40f',
            'width': 3, 'opacity': 1,
          },
        },
        {
          selector: '.dimmed',
          style: { 'opacity': 0.1 },
        },
        // ── Path tracer source marker ────────────────────────────────
        {
          selector: '.path-source',
          style: {
            'border-color': '#2ecc71', 'border-width': 5,
            'label': 'data(label)',
          },
        },
      ],

      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: true,
    })

    cyRef.current.on('layoutstop', () => {
      cyRef.current?.fit(undefined, 60)
      cyRef.current?.center()
    })

    // Hover — tooltip
    cyRef.current.on('mouseover', 'node', (evt) => {
      const node = evt.target
      const d    = node.data()
      const pos  = node.renderedPosition()
      const rect = containerRef.current!.getBoundingClientRect()
      setTooltip({
        visible: true,
        x: pos.x + rect.left + 30,
        y: pos.y + rect.top  - 10,
        nodeId:           d.id,
        nodeType:         d.nodeType         ?? 'normal',
        suspicionScore:   d.suspicionScore   ?? 0,
        ringId:           d.ringId           ?? null,
        detectedPatterns: d.detectedPatterns ?? [],
        transactionCount: d.transactionCount ?? 0,
        totalAmount:      d.totalAmount      ?? 0,
      })
    })
    cyRef.current.on('mouseout', 'node', () => {
      setTooltip(p => ({ ...p, visible: false }))
    })

    // Click — path tracer OR highlight
    cyRef.current.on('tap', 'node', (evt) => {
      const cy   = cyRef.current!
      const node = evt.target

      if (pathTracerModeRef.current) {
        if (!pathSourceRef.current) {
          node.addClass('path-source')
          setPathSource(node.id())
          setPathStatus(`✅ Source: ${node.id()} — Now click a target node...`)
        } else if (!pathTargetRef.current && node.id() !== pathSourceRef.current) {
          setPathTarget(node.id())
          cy.nodes().removeClass('path-source')
          tracePath(pathSourceRef.current, node.id())
        } else if (node.id() === pathSourceRef.current) {
          node.removeClass('path-source')
          setPathSource(null)
          pathSourceRef.current = null
          setPathStatus('🖱️ Click a source node...')
        }
        return
      }

      // Normal highlight mode
      cy.elements().removeClass('highlighted dimmed')
      const neighborhood = node.closedNeighborhood()
      cy.elements().not(neighborhood).addClass('dimmed')
      neighborhood.addClass('highlighted')
    })

    // Background click — reset highlights
    cyRef.current.on('tap', (evt) => {
      if (evt.target === cyRef.current && !pathTracerModeRef.current) {
        cyRef.current?.elements().removeClass('highlighted dimmed')
      }
    })

    return () => { cyRef.current?.destroy() }
  }, [data, isLargeGraph, maxAmount, tracePath])

  ;(window as any).__cy = cyRef

  // ── Button style helper ────────────────────────────────────────────
  const btn = (active: boolean, color = '#4A90D9'): React.CSSProperties => ({
    padding: '8px 14px',
    backgroundColor: active ? color : '#16213e',
    border: `1px solid ${active ? color : '#2c3e50'}`,
    borderRadius: '6px',
    color: active ? '#fff' : '#bdc3c7',
    fontSize: '13px', cursor: 'pointer',
    fontWeight: active ? 'bold' : 'normal',
    whiteSpace: 'nowrap',
    transition: 'all 0.2s',
  })

  // ── Render ─────────────────────────────────────────────────────────
  return (
    <div style={{ position: 'relative' }}>

      {/* ── Row 1: Layout + Feature Toggles ── */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap', alignItems: 'center' }}>

        {/* Layout dropdown */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setDropdownOpen(o => !o)}
            style={{ ...btn(false), minWidth: '180px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span>{LAYOUT_OPTIONS.find(l => l.value === selectedLayout)?.label}</span>
            <span style={{ fontSize: '10px' }}>{dropdownOpen ? '▲' : '▼'}</span>
          </button>
          {dropdownOpen && (
            <div style={{
              position: 'absolute', top: '42px', left: 0, zIndex: 200,
              backgroundColor: '#16213e', border: '1px solid #2c3e50',
              borderRadius: '6px', minWidth: '180px',
              boxShadow: '0 4px 20px rgba(0,0,0,0.6)', overflow: 'hidden',
            }}>
              {LAYOUT_OPTIONS.map(opt => (
                <div key={opt.value} onClick={() => handleLayoutChange(opt.value)}
                  style={{
                    padding: '9px 14px', cursor: 'pointer', fontSize: '13px',
                    color: selectedLayout === opt.value ? '#4A90D9' : '#bdc3c7',
                    backgroundColor: selectedLayout === opt.value
                      ? 'rgba(74,144,217,0.15)' : 'transparent',
                    borderBottom: '1px solid #2c3e50',
                  }}
                >
                  {opt.label}
                </div>
              ))}
            </div>
          )}
        </div>

        <button onClick={() => setHeatmapMode(m => !m)}    style={btn(heatmapMode,   '#e74c3c')}>🌡 Heatmap</button>
        <button onClick={() => setAnimationMode(m => !m)}  style={btn(animationMode, '#f39c12')}>✨ Money Flow</button>
        <button onClick={togglePathTracer}                  style={btn(pathTracerMode,'#2ecc71')}>🔍 Path Tracer</button>
        {pathTracerMode && pathSource && (
          <button onClick={resetPathTracer} style={btn(false)}>↺ Reset Path</button>
        )}
      </div>

      {/* ── Row 2: Ring Isolation ── */}
      {ringIds.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ color: '#7f8c8d', fontSize: '12px' }}>Isolate Ring:</span>
          {ringIds.map(id => (
            <button key={id}
              onClick={() => isolateRing(isolatedRing === id ? null : id)}
              style={btn(isolatedRing === id, '#f1c40f')}
            >
              💍 {id}
            </button>
          ))}
          {isolatedRing && (
            <button onClick={() => isolateRing(null)} style={btn(false)}>👁 Show All</button>
          )}
        </div>
      )}

      {/* ── Path tracer status ── */}
      {pathTracerMode && (
        <div style={{
          padding: '8px 14px', marginBottom: '8px',
          backgroundColor: '#16213e', border: '1px solid #2ecc71',
          borderRadius: '6px', color: '#2ecc71', fontSize: '13px',
        }}>
          {pathStatus || '🖱️ Click a source node...'}
        </div>
      )}

      {/* ── Row 3: Search ── */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', alignItems: 'center' }}>
        <input
          type="text" placeholder="Search node by ID…"
          value={searchValue}
          onChange={e => { setSearchValue(e.target.value); setSearchError(null) }}
          onKeyDown={e => { if (e.key === 'Enter') handleSearch() }}
          style={{
            flex: 1, padding: '9px 14px', backgroundColor: '#16213e',
            border: `1px solid ${searchError ? '#E74C3C' : '#2c3e50'}`,
            borderRadius: '6px', color: '#fff', fontSize: '13px', outline: 'none',
          }}
        />
        <button onClick={handleSearch}
          style={{ ...btn(false), backgroundColor: '#4A90D9', color: '#fff', border: 'none' }}>
          Search
        </button>
        <button onClick={() => {
          setSearchValue(''); setSearchError(null)
          cyRef.current?.elements().removeClass('highlighted dimmed')
          cyRef.current?.fit(undefined, 60)
        }} style={btn(false)}>
          Reset
        </button>
      </div>

      {searchError && (
        <div style={{ color: '#E74C3C', fontSize: '12px', marginBottom: '8px' }}>⚠ {searchError}</div>
      )}

      {/* Performance badge */}
      {isLargeGraph && (
        <div style={{
          position: 'absolute', top: 10, right: 10,
          backgroundColor: '#f39c12', color: '#000',
          padding: '3px 8px', borderRadius: '4px',
          fontSize: '11px', fontWeight: 'bold', zIndex: 10,
        }}>⚡ Performance Mode</div>
      )}

      {/* ── Tooltip ── */}
      {tooltip.visible && (
        <div style={{
          position: 'fixed', left: tooltip.x, top: tooltip.y,
          backgroundColor: '#1a1a2e', border: '1px solid #2c3e50',
          borderRadius: '8px', padding: '12px 16px',
          zIndex: 9999, minWidth: '220px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.6)', pointerEvents: 'none',
        }}>
          <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '14px', marginBottom: '8px', borderBottom: '1px solid #2c3e50', paddingBottom: '6px' }}>
            {tooltip.nodeId}
          </div>
          <div style={{ fontSize: '12px', marginBottom: '6px' }}>
            {RISK_LABEL[tooltip.nodeType] ?? '🟢 NORMAL'}
          </div>
          <div style={{ marginBottom: '8px' }}>
            <div style={{ color: '#7f8c8d', fontSize: '11px', marginBottom: '3px' }}>SUSPICION SCORE</div>
            <div style={{ backgroundColor: '#2c3e50', borderRadius: '4px', height: '8px' }}>
              <div style={{
                height: '8px', borderRadius: '4px',
                width: `${tooltip.suspicionScore}%`,
                backgroundColor:
                  tooltip.suspicionScore > 75 ? '#E74C3C' :
                  tooltip.suspicionScore > 40 ? '#e67e22' : '#2ecc71',
              }} />
            </div>
            <div style={{ color: '#bdc3c7', fontSize: '11px', marginTop: '2px' }}>
              {tooltip.suspicionScore.toFixed(1)} / 100
            </div>
          </div>
          {tooltip.ringId && (
            <div style={{ fontSize: '12px', color: '#f1c40f', marginBottom: '4px' }}>🔗 Ring: {tooltip.ringId}</div>
          )}
          {tooltip.detectedPatterns.length > 0 && (
            <div style={{ marginTop: '6px' }}>
              <div style={{ color: '#7f8c8d', fontSize: '11px', marginBottom: '3px' }}>PATTERNS</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {tooltip.detectedPatterns.map(p => (
                  <span key={p} style={{ backgroundColor: '#2c3e50', color: '#bdc3c7', borderRadius: '4px', padding: '2px 6px', fontSize: '10px' }}>
                    {p}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Legend ── */}
      <div style={{
        position: 'absolute', bottom: 16, left: 16,
        backgroundColor: 'rgba(15,15,26,0.92)',
        border: '1px solid #2c3e50', borderRadius: '8px',
        padding: '12px 16px', zIndex: 10,
        display: 'flex', flexDirection: 'column', gap: '6px',
      }}>
        <div style={{ color: '#7f8c8d', fontSize: '11px', fontWeight: 'bold', marginBottom: '2px' }}>NODE TYPES</div>
        {(Object.entries(NODE_COLORS) as [NodeType, { bg: string }][]).map(([type, { bg }]) => (
          <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: 12, height: 12, borderRadius: '50%', backgroundColor: bg, flexShrink: 0 }} />
            <span style={{ color: '#bdc3c7', fontSize: '11px', textTransform: 'capitalize' }}>{type}</span>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
          <div style={{ width: 12, height: 12, borderRadius: '50%', border: '2px dashed #f1c40f', flexShrink: 0 }} />
          <span style={{ color: '#bdc3c7', fontSize: '11px' }}>In Fraud Ring</span>
        </div>
        {heatmapMode && (
          <div style={{ marginTop: '6px', borderTop: '1px solid #2c3e50', paddingTop: '8px' }}>
            <div style={{ color: '#7f8c8d', fontSize: '11px', fontWeight: 'bold', marginBottom: '4px' }}>RISK HEATMAP</div>
            <div style={{ width: 100, height: 8, borderRadius: 4, background: 'linear-gradient(to right, #27ae60, #f39c12, #e74c3c)' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px' }}>
              <span style={{ color: '#7f8c8d', fontSize: '10px' }}>Low</span>
              <span style={{ color: '#7f8c8d', fontSize: '10px' }}>High</span>
            </div>
          </div>
        )}
      </div>

      {/* ── Graph Container ── */}
      <div
        ref={containerRef}
        style={{
          width: '100%', height: '640px',
          backgroundColor: '#1a1a2e',
          borderRadius: '8px', border: '1px solid #2c3e50',
          position: 'relative',
        }}
      />
    </div>
  )
})

export default GraphViewer
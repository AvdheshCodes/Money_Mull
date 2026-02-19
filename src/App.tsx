import { useState } from 'react'
import GraphViewer from './components/GraphViewer'
import { parseGraphML } from './utils/parseGraphML'
import type { GraphData } from './utils/parseGraphML'

function App() {
  const [graphData, setGraphData] = useState<GraphData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    // Validate file extension
    if (!file.name.endsWith('.graphml') && !file.name.endsWith('.xml')) {
      setError('Please upload a valid .graphml or .xml file.')
      setGraphData(null)
      return
    }

    setFileName(file.name)
    setError(null)

    const reader = new FileReader()

    reader.onload = (e) => {
      try {
        const xmlString = e.target?.result as string
        const parsed = parseGraphML(xmlString)

        if (parsed.nodes.length === 0) {
          setError('No nodes found in this GraphML file.')
          setGraphData(null)
          return
        }

        setGraphData(parsed)
      } catch (err) {
        setError('Failed to parse GraphML file. Please check the file format.')
        setGraphData(null)
      }
    }

    reader.onerror = () => {
      setError('Failed to read the file.')
      setGraphData(null)
    }

    reader.readAsText(file)
  }

  return (
    <div style={{
      padding: '24px',
      backgroundColor: '#0f0f1a',
      minHeight: '100vh',
      width: '100%',
      boxSizing: 'border-box',
    }}>
      {/* Header */}
      <h1 style={{
        color: '#ffffff',
        marginBottom: '8px',
        fontSize: '28px',
      }}>
        Graph Visualizer
      </h1>
      <p style={{ color: '#7f8c8d', marginBottom: '24px' }}>
        Upload a GraphML file to visualize the transaction network
      </p>

      {/* Upload Area */}
      <div style={{
        backgroundColor: '#16213e',
        border: '2px dashed #2c3e50',
        borderRadius: '10px',
        padding: '24px',
        marginBottom: '24px',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
      }}>
        <label
          htmlFor="graphml-upload"
          style={{
            backgroundColor: '#4A90D9',
            color: '#ffffff',
            padding: '10px 20px',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: 'bold',
            fontSize: '14px',
          }}
        >
          Choose File
        </label>
        <input
          id="graphml-upload"
          type="file"
          accept=".graphml,.xml"
          onChange={handleFileUpload}
          style={{ display: 'none' }}
        />
        <span style={{ color: '#bdc3c7', fontSize: '14px' }}>
          {fileName ? `Loaded: ${fileName}` : 'No file selected — accepts .graphml or .xml'}
        </span>
      </div>

      {/* Error Message */}
      {error && (
        <div style={{
          backgroundColor: '#2c0a0a',
          border: '1px solid #E74C3C',
          color: '#E74C3C',
          padding: '12px 16px',
          borderRadius: '6px',
          marginBottom: '24px',
          fontSize: '14px',
        }}>
          ⚠ {error}
        </div>
      )}

      {/* Stats Bar */}
      {graphData && (
        <div style={{
          display: 'flex',
          gap: '20px',
          marginBottom: '16px',
        }}>
          <div style={{
            backgroundColor: '#16213e',
            borderRadius: '8px',
            padding: '12px 20px',
            color: '#4A90D9',
            fontWeight: 'bold',
          }}>
            Nodes: {graphData.nodes.length}
          </div>
          <div style={{
            backgroundColor: '#16213e',
            borderRadius: '8px',
            padding: '12px 20px',
            color: '#2ecc71',
            fontWeight: 'bold',
          }}>
            Edges: {graphData.edges.length}
          </div>
        </div>
      )}

      {/* Graph Viewer */}
      {graphData ? (
        <GraphViewer data={graphData} />
      ) : (
        <div style={{
          backgroundColor: '#16213e',
          borderRadius: '8px',
          height: '600px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#4a5568',
          fontSize: '16px',
        }}>
          Upload a GraphML file to see the graph here
        </div>
      )}
    </div>
  )
}

export default App  
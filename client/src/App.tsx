import { useState } from 'react'
import GraphViewer from './components/GraphVisualization/GraphViewer'
import { parseGraphML } from './utils/parseGraphML'
import type { GraphData } from './types/graphTypes'


const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

function App() {
  const [graphData,    setGraphData]    = useState<GraphData | null>(null)
  const [jsonReport,   setJsonReport]   = useState<any | null>(null)
  const [fileName,     setFileName]     = useState<string | null>(null)
  const [error,        setError]        = useState<string | null>(null)
  const [loading,      setLoading]      = useState(false)

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!file.name.endsWith('.csv')) {
      setError('Please upload a valid .csv file.')
      return
    }

    setFileName(file.name)
    setError(null)
    setLoading(true)
    setGraphData(null)
    setJsonReport(null)

    try {
      // Send CSV to backend for analysis
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch(`${API_URL}/api/analyze`, {
        method: 'POST',
        body:   formData,
      })

      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error ?? 'Server error')
      }

      const result = await response.json()

      // Parse GraphML from backend response
      const parsed = parseGraphML(result.graphml)
      setGraphData(parsed)
      setJsonReport(result.report)

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze file.')
    } finally {
      setLoading(false)
    }
  }

  // Download JSON report
  const handleDownloadJSON = () => {
    if (!jsonReport) return
    const blob = new Blob(
      [JSON.stringify(jsonReport, null, 2)],
      { type: 'application/json' }
    )
    const url  = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href     = url
    link.download = 'fraud_report.json'
    link.click()
    URL.revokeObjectURL(url)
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
      <h1 style={{ color: '#ffffff', marginBottom: '4px', fontSize: '28px' }}>
        RIFT — Money Muling Detection
      </h1>
      <p style={{ color: '#7f8c8d', marginBottom: '24px' }}>
        Upload a CSV transaction file to detect fraud rings
      </p>

      {/* Upload Area */}
      <div style={{
        backgroundColor: '#16213e',
        border: '2px dashed #2c3e50',
        borderRadius: '10px',
        padding: '24px',
        marginBottom: '16px',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        flexWrap: 'wrap',
      }}>
        <label htmlFor="csv-upload" style={{
          backgroundColor: '#4A90D9',
          color: '#ffffff',
          padding: '10px 20px',
          borderRadius: '6px',
          cursor: 'pointer',
          fontWeight: 'bold',
          fontSize: '14px',
        }}>
          Upload CSV
        </label>
        <input
          id="csv-upload"
          type="file"
          accept=".csv"
          onChange={handleFileUpload}
          style={{ display: 'none' }}
        />
        <span style={{ color: '#bdc3c7', fontSize: '14px' }}>
          {fileName ? `Loaded: ${fileName}` : 'No file selected — accepts .csv'}
        </span>

        {/* Download JSON button */}
        {jsonReport && (
          <button
            onClick={handleDownloadJSON}
            style={{
              marginLeft: 'auto',
              backgroundColor: '#2ecc71',
              color: '#fff',
              border: 'none',
              padding: '10px 20px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontSize: '14px',
            }}
          >
            ⬇ Download JSON Report
          </button>
        )}
      </div>

      {/* Error */}
      {error && (
        <div style={{
          backgroundColor: '#2c0a0a',
          border: '1px solid #E74C3C',
          color: '#E74C3C',
          padding: '12px 16px',
          borderRadius: '6px',
          marginBottom: '16px',
          fontSize: '14px',
        }}>
          ⚠ {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div style={{
          backgroundColor: '#16213e',
          border: '1px solid #4A90D9',
          color: '#4A90D9',
          padding: '12px 16px',
          borderRadius: '6px',
          marginBottom: '16px',
          fontSize: '14px',
        }}>
          ⏳ Analyzing transactions... please wait
        </div>
      )}

      {/* Stats */}
      {jsonReport && (
        <div style={{
          display: 'flex', gap: '12px',
          marginBottom: '16px', flexWrap: 'wrap',
        }}>
          {[
            { label: 'Accounts Analyzed',  value: jsonReport.summary.total_accounts_analyzed,    color: '#4A90D9' },
            { label: 'Suspicious Accounts', value: jsonReport.summary.suspicious_accounts_flagged, color: '#e67e22' },
            { label: 'Fraud Rings',         value: jsonReport.summary.fraud_rings_detected,         color: '#E74C3C' },
            { label: 'Processing Time',     value: `${jsonReport.summary.processing_time_seconds}s`, color: '#2ecc71' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              backgroundColor: '#16213e',
              borderRadius: '8px',
              padding: '12px 20px',
              borderLeft: `4px solid ${color}`,
            }}>
              <div style={{ color: '#7f8c8d', fontSize: '11px' }}>{label}</div>
              <div style={{ color, fontWeight: 'bold', fontSize: '20px' }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Fraud Ring Summary Table */}
      {jsonReport?.fraud_rings?.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <h2 style={{ color: '#ffffff', marginBottom: '12px', fontSize: '18px' }}>
            Fraud Ring Summary
          </h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{
              width: '100%',
              borderCollapse: 'collapse',
              backgroundColor: '#16213e',
              borderRadius: '8px',
              overflow: 'hidden',
              fontSize: '13px',
            }}>
              <thead>
                <tr style={{ backgroundColor: '#0f0f1a' }}>
                  {['Ring ID', 'Pattern Type', 'Member Count', 'Risk Score', 'Member Accounts'].map(h => (
                    <th key={h} style={{
                      padding: '12px 16px',
                      color: '#7f8c8d',
                      textAlign: 'left',
                      fontWeight: 'bold',
                      borderBottom: '1px solid #2c3e50',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {jsonReport.fraud_rings.map((ring: any, i: number) => (
                  <tr key={ring.ring_id} style={{
                    borderBottom: '1px solid #2c3e50',
                    backgroundColor: i % 2 === 0 ? '#16213e' : '#1a2744',
                  }}>
                    <td style={{ padding: '10px 16px', color: '#f1c40f', fontWeight: 'bold' }}>
                      {ring.ring_id}
                    </td>
                    <td style={{ padding: '10px 16px', color: '#bdc3c7' }}>
                      {ring.pattern_type}
                    </td>
                    <td style={{ padding: '10px 16px', color: '#bdc3c7' }}>
                      {ring.member_accounts.length}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{
                        color: ring.risk_score > 75 ? '#E74C3C' :
                               ring.risk_score > 40 ? '#e67e22' : '#2ecc71',
                        fontWeight: 'bold',
                      }}>
                        {ring.risk_score}
                      </span>
                    </td>
                    <td style={{
                      padding: '10px 16px', color: '#7f8c8d',
                      maxWidth: '300px', overflow: 'hidden',
                      textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {ring.member_accounts.join(', ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Graph Viewer */}
      {graphData ? (
        <GraphViewer data={graphData} />
      ) : (
        !loading && (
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
            Upload a CSV file to see the fraud network graph
          </div>
        )
      )}
    </div>
  )
}

export default App
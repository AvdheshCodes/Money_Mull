import { useState, useRef } from 'react'
import GraphViewer from './components/GraphVisualization/GraphViewer'
import { parseGraphML } from './utils/parseGraphML'
import type { GraphData } from './types/graphTypes'
import './home.css'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

function App() {
  const [graphData,  setGraphData]  = useState<GraphData | null>(null)
  const [jsonReport, setJsonReport] = useState<any | null>(null)
  const [fileName,   setFileName]   = useState<string | null>(null)
  const [error,      setError]      = useState<string | null>(null)
  const [loading,    setLoading]    = useState(false)
  const [dragOver,   setDragOver]   = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const processFile = async (file: File) => {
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
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch(`${API_URL}/api/analyze`, {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error ?? 'Server error')
      }
      const result = await response.json()
      const parsed = parseGraphML(result.graphml)
      setGraphData(parsed)
      setJsonReport(result.report)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze file.')
    } finally {
      setLoading(false)
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) processFile(file)
  }

  const handleDownloadJSON = () => {
    if (!jsonReport) return
    const blob = new Blob([JSON.stringify(jsonReport, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'fraud_report.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const scrollToUpload = () => {
    document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="app-root">

      {/* ─── NAV ─── */}
      <nav className="navbar">
        <div className="nav-brand">
          <span className="nav-icon">🔍</span>
          <span className="nav-title">MoneyMull</span>
          <span className="nav-badge">RIFT 2026</span>
        </div>
        <div className="nav-links">
          <a href="#how-it-works">How It Works</a>
          <a href="#patterns">Patterns</a>
          <a href="#csv-format">CSV Format</a>
          <button className="nav-cta" onClick={scrollToUpload}>Launch Engine ↗</button>
        </div>
      </nav>

      {/* ─── HERO ─── */}
      <section className="hero">
        <div className="hero-glow hero-glow-1" />
        <div className="hero-glow hero-glow-2" />
        <div className="hero-content">
          <div className="hero-chip">🏆 RIFT Hackathon 2026 — Financial Forensics Track</div>
          <h1 className="hero-title">
            Expose Hidden<br />
            <span className="gradient-text">Money Muling Networks</span>
          </h1>
          <p className="hero-sub">
            A graph-powered Financial Forensics Engine that ingests raw transaction CSVs
            and surfaces fraud rings, smurfing patterns, and layered shell networks — in seconds.
          </p>
          <div className="hero-actions">
            <button className="btn-primary" onClick={scrollToUpload}>
              <span>Analyze Transactions</span>
              <span className="btn-arrow">→</span>
            </button>
            <a className="btn-secondary" href="/sample_transactions.csv" download>
              ⬇ Download Sample CSV
            </a>
          </div>
          <div className="hero-stats">
            <div className="stat"><span className="stat-num">3</span><span className="stat-label">Detection Algorithms</span></div>
            <div className="stat-divider" />
            <div className="stat"><span className="stat-num">≤30s</span><span className="stat-label">Processing Time</span></div>
            <div className="stat-divider" />
            <div className="stat"><span className="stat-num">10K+</span><span className="stat-label">Transactions Supported</span></div>
            <div className="stat-divider" />
            <div className="stat"><span className="stat-num">≥70%</span><span className="stat-label">Precision Target</span></div>
          </div>
        </div>
        <div className="hero-visual">
          <div className="network-preview">
            <svg viewBox="0 0 320 240" fill="none" xmlns="http://www.w3.org/2000/svg">
              {/* edges */}
              <line x1="160" y1="120" x2="80"  y2="60"  stroke="#E74C3C" strokeWidth="1.5" strokeDasharray="4 2" opacity="0.6"/>
              <line x1="160" y1="120" x2="240" y2="60"  stroke="#E74C3C" strokeWidth="1.5" strokeDasharray="4 2" opacity="0.6"/>
              <line x1="80"  y1="60"  x2="240" y2="60"  stroke="#E74C3C" strokeWidth="1.5" strokeDasharray="4 2" opacity="0.6"/>
              <line x1="160" y1="120" x2="60"  y2="180" stroke="#4A90D9" strokeWidth="1"   opacity="0.4"/>
              <line x1="160" y1="120" x2="260" y2="180" stroke="#4A90D9" strokeWidth="1"   opacity="0.4"/>
              <line x1="160" y1="120" x2="160" y2="200" stroke="#f1c40f" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.5"/>
              <line x1="60"  y1="180" x2="110" y2="210" stroke="#4A90D9" strokeWidth="1"   opacity="0.3"/>
              <line x1="260" y1="180" x2="210" y2="210" stroke="#4A90D9" strokeWidth="1"   opacity="0.3"/>
              {/* suspicious ring nodes */}
              <circle cx="160" cy="120" r="18" fill="#E74C3C" fillOpacity="0.15" stroke="#E74C3C" strokeWidth="2"/>
              <circle cx="160" cy="120" r="8"  fill="#E74C3C"/>
              <circle cx="80"  cy="60"  r="14" fill="#E74C3C" fillOpacity="0.15" stroke="#E74C3C" strokeWidth="2"/>
              <circle cx="80"  cy="60"  r="6"  fill="#E74C3C"/>
              <circle cx="240" cy="60"  r="14" fill="#E74C3C" fillOpacity="0.15" stroke="#E74C3C" strokeWidth="2"/>
              <circle cx="240" cy="60"  r="6"  fill="#E74C3C"/>
              {/* normal nodes */}
              <circle cx="60"  cy="180" r="8"  fill="#4A90D9" fillOpacity="0.8"/>
              <circle cx="260" cy="180" r="8"  fill="#4A90D9" fillOpacity="0.8"/>
              <circle cx="160" cy="200" r="10" fill="#f1c40f" fillOpacity="0.8"/>
              <circle cx="110" cy="210" r="6"  fill="#4A90D9" fillOpacity="0.5"/>
              <circle cx="210" cy="210" r="6"  fill="#4A90D9" strokeWidth="1" fillOpacity="0.5"/>
              {/* labels */}
              <text x="160" y="108" textAnchor="middle" fill="#fff" fontSize="7" fontFamily="monospace">ACC_001</text>
              <text x="80"  y="48"  textAnchor="middle" fill="#fff" fontSize="7" fontFamily="monospace">ACC_002</text>
              <text x="240" y="48"  textAnchor="middle" fill="#fff" fontSize="7" fontFamily="monospace">ACC_003</text>
              <text x="155" y="235" textAnchor="middle" fill="#f1c40f" fontSize="7" fontFamily="monospace">RING_001</text>
            </svg>
            <div className="preview-badge">Live Graph Preview</div>
          </div>
        </div>
      </section>

      {/* ─── HOW IT WORKS ─── */}
      <section id="how-it-works" className="section">
        <div className="section-inner">
          <div className="section-chip">Process</div>
          <h2 className="section-title">How It Works</h2>
          <p className="section-sub">From raw CSV to fraud graph in four automated steps</p>
          <div className="steps-grid">
            {[
              { icon: '📤', step: '01', title: 'Upload CSV', desc: 'Drop your transaction file — the engine accepts any CSV matching the standard schema.' },
              { icon: '🕸️', step: '02', title: 'Build Graph', desc: 'Every sender and receiver becomes a node. Transactions become directed weighted edges.' },
              { icon: '🔬', step: '03', title: 'Run Algorithms', desc: 'Cycle detection (DFS), fan-in / fan-out smurfing analysis, and shell-hop chain detection run in parallel.' },
              { icon: '📊', step: '04', title: 'View & Export', desc: 'Interactive force-directed graph + downloadable JSON report + fraud ring summary table.' },
            ].map(s => (
              <div key={s.step} className="step-card">
                <div className="step-number">{s.step}</div>
                <div className="step-icon">{s.icon}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── DETECTION PATTERNS ─── */}
      <section id="patterns" className="section section-alt">
        <div className="section-inner">
          <div className="section-chip">Algorithms</div>
          <h2 className="section-title">Detection Patterns</h2>
          <p className="section-sub">Three graph-theoretic methods to surface financial crime</p>
          <div className="patterns-grid">

            <div className="pattern-card pattern-red">
              <div className="pattern-header">
                <span className="pattern-tag">Cycle Detection</span>
                <span className="pattern-complexity">O(V+E)</span>
              </div>
              <div className="pattern-icon">🔄</div>
              <h3>Circular Fund Routing</h3>
              <p>Money flows in a loop to obscure origin. DFS-based cycle detection finds loops of length 3–5.</p>
              <div className="pattern-example">
                <code>A → B → C → A</code>
              </div>
              <ul>
                <li>All accounts in cycle flagged as ring members</li>
                <li>Cycle length encoded in detected_patterns</li>
              </ul>
            </div>

            <div className="pattern-card pattern-orange">
              <div className="pattern-header">
                <span className="pattern-tag">Smurfing</span>
                <span className="pattern-complexity">O(V+E)</span>
              </div>
              <div className="pattern-icon">🐡</div>
              <h3>Fan-In / Fan-Out</h3>
              <p>Many small deposits aggregate into one account, then disperse quickly to avoid thresholds.</p>
              <div className="pattern-example">
                <code>10+ senders → 1 account → 10+ receivers</code>
              </div>
              <ul>
                <li>72-hour temporal window analysis</li>
                <li>Degree-based threshold scoring</li>
              </ul>
            </div>

            <div className="pattern-card pattern-yellow">
              <div className="pattern-header">
                <span className="pattern-tag">Shell Networks</span>
                <span className="pattern-complexity">O(V+E)</span>
              </div>
              <div className="pattern-icon">🐚</div>
              <h3>Layered Shell Accounts</h3>
              <p>Money hops through "shell" accounts with minimal activity before reaching its destination.</p>
              <div className="pattern-example">
                <code>Source → Shell₁ → Shell₂ → Dest</code>
              </div>
              <ul>
                <li>Chains of 3+ hops</li>
                <li>Intermediate accounts with ≤3 transactions</li>
              </ul>
            </div>

          </div>
        </div>
      </section>

      {/* ─── CSV FORMAT ─── */}
      <section id="csv-format" className="section">
        <div className="section-inner">
          <div className="section-chip">Input Spec</div>
          <h2 className="section-title">CSV File Format</h2>
          <p className="section-sub">Your file must contain these exact columns in any order</p>
          <div className="csv-layout">
            <div className="csv-table-wrap">
              <table className="csv-table">
                <thead>
                  <tr>
                    <th>Column Name</th>
                    <th>Data Type</th>
                    <th>Description</th>
                    <th>Example</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { col: 'transaction_id', type: 'String',   desc: 'Unique transaction identifier',     ex: 'TXN_0001' },
                    { col: 'sender_id',      type: 'String',   desc: 'Account ID of sender (node)',        ex: 'ACC_001' },
                    { col: 'receiver_id',    type: 'String',   desc: 'Account ID of receiver (node)',      ex: 'ACC_002' },
                    { col: 'amount',         type: 'Float',    desc: 'Transaction amount in currency',     ex: '1500.00' },
                    { col: 'timestamp',      type: 'DateTime', desc: 'Format: YYYY-MM-DD HH:MM:SS',        ex: '2024-01-15 09:00:00' },
                  ].map(r => (
                    <tr key={r.col}>
                      <td><code className="col-name">{r.col}</code></td>
                      <td><span className={`type-badge type-${r.type.toLowerCase()}`}>{r.type}</span></td>
                      <td>{r.desc}</td>
                      <td><code className="ex-val">{r.ex}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="csv-preview-wrap">
              <div className="csv-preview-header">
                <span>📄 sample_transactions.csv</span>
                <a className="download-sample-btn" href="/sample_transactions.csv" download>
                  ⬇ Download
                </a>
              </div>
              <pre className="csv-preview-code">{`transaction_id,sender_id,receiver_id,amount,timestamp
TXN_0001,ACC_001,ACC_002,1500.00,2024-01-15 09:00:00
TXN_0002,ACC_002,ACC_003,1450.00,2024-01-15 10:30:00
TXN_0003,ACC_003,ACC_001,1400.00,2024-01-15 12:00:00
TXN_0004,ACC_004,ACC_005,800.00,2024-01-15 09:15:00
TXN_0005,ACC_006,ACC_005,750.00,2024-01-15 09:45:00
TXN_0006,ACC_007,ACC_005,820.00,2024-01-15 10:00:00
...`}</pre>
              <div className="csv-info-chips">
                <span className="info-chip info-chip-red">🔴 Cycle: ACC_001→002→003→001</span>
                <span className="info-chip info-chip-orange">🟠 Fan-in: ACC_004,006,007→005</span>
                <span className="info-chip info-chip-yellow">🟡 Payroll trap (legit)</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── UPLOAD ENGINE ─── */}
      <section id="upload-section" className="section section-alt">
        <div className="section-inner">
          <div className="section-chip">Engine</div>
          <h2 className="section-title">Financial Forensics Engine</h2>
          <p className="section-sub">Upload your transaction CSV and watch the fraud network emerge</p>

          {/* Drag-and-drop upload zone */}
          <div
            className={`upload-zone ${dragOver ? 'drag-active' : ''} ${loading ? 'uploading' : ''}`}
            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              id="csv-upload"
              type="file"
              accept=".csv"
              onChange={handleFileUpload}
              style={{ display: 'none' }}
            />
            {loading ? (
              <div className="upload-loading">
                <div className="spinner" />
                <span>Analyzing transactions…</span>
              </div>
            ) : (
              <>
                <div className="upload-icon">📂</div>
                <div className="upload-text">
                  <strong>Drop your CSV here</strong>
                  <span>or click to browse</span>
                </div>
                {fileName && <div className="upload-filename">✅ {fileName}</div>}
              </>
            )}
          </div>

          <div className="upload-row-actions">
            <a className="btn-secondary btn-sm" href="/sample_transactions.csv" download>
              ⬇ Download Sample CSV
            </a>
            {jsonReport && (
              <button className="btn-green btn-sm" onClick={handleDownloadJSON}>
                ⬇ Download JSON Report
              </button>
            )}
          </div>

          {/* Error */}
          {error && (
            <div className="alert alert-error">⚠ {error}</div>
          )}

          {/* Stats bar */}
          {jsonReport && (
            <div className="stats-bar">
              {[
                { label: 'Accounts Analyzed',  value: jsonReport.summary.total_accounts_analyzed,     color: '#4A90D9' },
                { label: 'Suspicious Accounts', value: jsonReport.summary.suspicious_accounts_flagged, color: '#e67e22' },
                { label: 'Fraud Rings',          value: jsonReport.summary.fraud_rings_detected,         color: '#E74C3C' },
                { label: 'Processing Time',      value: `${jsonReport.summary.processing_time_seconds}s`, color: '#2ecc71' },
              ].map(({ label, value, color }) => (
                <div key={label} className="stat-card" style={{ borderLeftColor: color }}>
                  <div className="stat-card-label">{label}</div>
                  <div className="stat-card-value" style={{ color }}>{value}</div>
                </div>
              ))}
            </div>
          )}

          {/* Fraud Ring Table */}
          {jsonReport?.fraud_rings?.length > 0 && (
            <div className="ring-table-wrap">
              <h3 className="ring-table-title">🔴 Fraud Ring Summary</h3>
              <div className="ring-table-scroll">
                <table className="ring-table">
                  <thead>
                    <tr>
                      {['Ring ID','Pattern Type','Member Count','Risk Score','Member Accounts'].map(h => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {jsonReport.fraud_rings.map((ring: any, i: number) => (
                      <tr key={ring.ring_id} className={i % 2 === 0 ? 'row-even' : 'row-odd'}>
                        <td className="ring-id">{ring.ring_id}</td>
                        <td>{ring.pattern_type}</td>
                        <td>{ring.member_accounts.length}</td>
                        <td>
                          <span className={`risk-badge ${ring.risk_score > 75 ? 'risk-high' : ring.risk_score > 40 ? 'risk-med' : 'risk-low'}`}>
                            {ring.risk_score}
                          </span>
                        </td>
                        <td className="members-cell">{ring.member_accounts.join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Graph */}
          {graphData ? (
            <div className="graph-wrap">
              <h3 className="graph-title">🕸 Transaction Network Graph</h3>
              <GraphViewer data={graphData} />
            </div>
          ) : (
            !loading && (
              <div className="graph-placeholder">
                <div className="placeholder-icon">🕸</div>
                <p>Upload a CSV to render the fraud network graph</p>
                <span>Nodes = accounts · Edges = transactions · Red = suspicious</span>
              </div>
            )
          )}
        </div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <span className="nav-icon">🔍</span>
            <strong>MoneyMull</strong> — Financial Forensics Engine
          </div>
          <div className="footer-links">
            <span>Built for RIFT Hackathon 2026</span>
            <span>·</span>
            <span>#MoneyMulingDetection</span>
            <span>·</span>
            <span>#FinancialCrime</span>
          </div>
        </div>
      </footer>

    </div>
  )
}

export default App
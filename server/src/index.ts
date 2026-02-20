import express from 'express'
import cors from 'cors'
import multer from 'multer'
import { parseCSV } from './csvParser'
import { buildGraph } from './graph'
import { detectCycles } from './algorithms/cycleDetection'
import { detectSmurfing } from './algorithms/smurfing'
import { detectShellNetworks } from './algorithms/shellNetwork'
import { calculateSuspicionScores } from './scoring'
import { buildJSONReport } from './exporters/jsonExporter'
import { buildGraphML } from './exporters/graphmlExporter'

// ── Setup ─────────────────────────────────────────────────────────────────────

const app    = express()
const upload = multer({ storage: multer.memoryStorage() })

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(express.json())

// ── Health check ──────────────────────────────────────────────────────────────

app.get('/', (_req, res) => {
  res.json({ status: 'ok', message: 'RIFT Fraud Detection API running' })
})

// ── Main endpoint — CSV upload + full analysis ────────────────────────────────

app.post('/api/analyze', upload.single('file'), async (req, res) => {
  const startTime = Date.now()

  try {
    // 1. Validate file uploaded
    if (!req.file) {
      res.status(400).json({ error: 'No CSV file uploaded.' })
      return
    }

    if (!req.file.originalname.endsWith('.csv')) {
      res.status(400).json({ error: 'File must be a .csv file.' })
      return
    }

    // 2. Parse CSV
    const transactions = await parseCSV(req.file.buffer)
    if (transactions.length === 0) {
      res.status(400).json({ error: 'No valid transactions found in CSV.' })
      return
    }

    // 3. Build graph
    const graph = buildGraph(transactions)

    // 4. Run all detection algorithms
    const cycles       = detectCycles(graph)
    const smurfing     = detectSmurfing(graph, cycles.length)
    const shellNetworks = detectShellNetworks(
      graph,
      cycles.length + smurfing.length
    )

    // 5. Calculate suspicion scores
    const suspiciousAccounts = calculateSuspicionScores(
      graph,
      cycles,
      smurfing,
      shellNetworks
    )

    // 6. Build outputs
    const processingTimeMs = Date.now() - startTime
    const jsonReport       = buildJSONReport(
      graph,
      cycles,
      smurfing,
      shellNetworks,
      suspiciousAccounts,
      processingTimeMs
    )
    const graphML = buildGraphML(graph, suspiciousAccounts)

    // 7. Send response
    res.json({
      success: true,
      report:  jsonReport,
      graphml: graphML,
    })

  } catch (err) {
    console.error('Analysis error:', err)
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error'
    })
  }
})

// ── Start server ──────────────────────────────────────────────────────────────

const PORT = process.env.PORT ?? 3001
app.listen(PORT, () => {
  console.log(`RIFT server running on http://localhost:${PORT}`)
})

export default app
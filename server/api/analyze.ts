import type { VercelRequest, VercelResponse } from '@vercel/node'
import formidable from 'formidable'
import fs from 'fs'
import { parseCSV } from '../src/csvParser'
import { buildGraph } from '../src/graph'
import { detectCycles } from '../src/algorithms/cycleDetection'
import { detectSmurfing } from '../src/algorithms/smurfing'
import { detectShellNetworks } from '../src/algorithms/shellNetwork'
import { calculateSuspicionScores } from '../src/scoring'
import { buildJSONReport } from '../src/exporters/jsonExporter'
import { buildGraphML } from '../src/exporters/graphmlExporter'

export const config = {
  api: {
    bodyParser: false,
  },
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    res.status(200).end()
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const startTime = Date.now()

  try {
    // Parse multipart form data
    const form = formidable({ maxFileSize: 50 * 1024 * 1024 })

    const [, files] = await form.parse(req)

    const fileArray = files.file
    if (!fileArray || fileArray.length === 0) {
      res.status(400).json({ error: 'No CSV file uploaded.' })
      return
    }

    const file = fileArray[0]

    if (!file.originalFilename?.endsWith('.csv')) {
      res.status(400).json({ error: 'File must be a .csv file.' })
      return
    }

    // Read file buffer
    const buffer = fs.readFileSync(file.filepath)

    // Parse CSV
    const transactions = await parseCSV(buffer)
    if (transactions.length === 0) {
      res.status(400).json({ error: 'No valid transactions found in CSV.' })
      return
    }

    // Build graph
    const graph = buildGraph(transactions)

    // Run detection algorithms
    const cycles        = detectCycles(graph)
    const smurfing      = detectSmurfing(graph, cycles.length)
    const shellNetworks = detectShellNetworks(graph, cycles.length + smurfing.length)

    // Calculate scores
    const suspiciousAccounts = calculateSuspicionScores(
      graph, cycles, smurfing, shellNetworks
    )

    // Build outputs
    const processingTimeMs = Date.now() - startTime
    const jsonReport       = buildJSONReport(
      graph, cycles, smurfing, shellNetworks,
      suspiciousAccounts, processingTimeMs
    )
    const graphML = buildGraphML(graph, suspiciousAccounts)

    res.status(200).json({ success: true, report: jsonReport, graphml: graphML })

  } catch (err) {
    console.error('Analysis error:', err)
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Internal server error'
    })
  }
}
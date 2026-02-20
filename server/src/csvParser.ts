import { parse } from 'csv-parse'
import type { Transaction } from './graph'

// ── Parse CSV buffer into transactions ───────────────────────────────────────

export function parseCSV(buffer: Buffer): Promise<Transaction[]> {
  return new Promise((resolve, reject) => {
    const transactions: Transaction[] = []

    parse(buffer, {
      columns: true,          // use first row as headers
      skip_empty_lines: true,
      trim: true,
    })
    .on('data', (row: any) => {
      // Validate required fields
      if (
        !row.transaction_id ||
        !row.sender_id      ||
        !row.receiver_id    ||
        !row.amount         ||
        !row.timestamp
      ) return // skip malformed rows

      const amount = parseFloat(row.amount)
      if (isNaN(amount)) return // skip invalid amounts

      const timestamp = new Date(row.timestamp)
      if (isNaN(timestamp.getTime())) return // skip invalid dates

      transactions.push({
        transaction_id: row.transaction_id.trim(),
        sender_id:      row.sender_id.trim(),
        receiver_id:    row.receiver_id.trim(),
        amount,
        timestamp,
      })
    })
    .on('end', () => resolve(transactions))
  .on('error', (err: Error) => reject(new Error(`CSV parse error: ${err.message}`)))    
  })
}
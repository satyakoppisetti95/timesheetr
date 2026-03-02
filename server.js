import express from 'express'
import path from 'path'
import { fileURLToPath } from 'url'
import { buildTimesheetHtml, generatePdf } from './lib/pdf.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 3000

// Allow frontend on another origin (e.g. Vite dev on 5173) to call the API
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.sendStatus(200)
  next()
})
app.use(express.json({ limit: '1mb' }))

// Serve built frontend (run `npm run build` first) or static assets
const frontendDist = path.join(__dirname, 'frontend', 'dist')
app.use(express.static(frontendDist))

// SPA fallback: serve index.html for non-file routes
app.get('*', (req, res, next) => {
  if (path.extname(req.path)) return next()
  res.sendFile(path.join(frontendDist, 'index.html'))
})

app.post('/api/pdf', async (req, res) => {
  const data = req.body
  if (!data || !Array.isArray(data.rows)) {
    return res.status(400).json({ error: 'Invalid body: expected { employeeName, payPeriodStart, payPeriodEnd, rows, totalHours }' })
  }

  const html = buildTimesheetHtml(data)
  try {
    const pdfBuffer = await generatePdf(html)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', 'attachment; filename="timesheet.pdf"')
    res.setHeader('Content-Length', pdfBuffer.length)
    res.end(pdfBuffer, 'binary')
  } catch (err) {
    console.error('PDF generation failed:', err)
    res.status(500).json({ error: 'PDF generation failed', message: err.message })
  }
})

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`)
  console.log('Build frontend with: npm run build')
})

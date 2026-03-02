import puppeteer from 'puppeteer'

export function escapeHtml(str) {
  if (str == null) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Build timesheet HTML.
 * If data.description is set, the Task Description column is a single cell (rowspan 7).
 * Otherwise each row has its own taskDescription (legacy).
 */
export function buildTimesheetHtml(data) {
  const {
    company = 'Company',
    employeeName,
    payPeriodStart,
    payPeriodEnd,
    rows = [],
    totalHours = 0,
    description: singleDescription
  } = data

  const titleText = `${company} - Time sheet`

  const useSingleDescription = singleDescription != null && singleDescription !== ''

  const descriptionAsList = (text) => {
    const lines = String(text).split(/\n/).filter(Boolean)
    if (lines.length === 0) return escapeHtml(text)
    const items = lines.map((line) => `<li>${escapeHtml(line.trim())}</li>`).join('')
    return `<ol>${items}</ol>`
  }

  const rowsHtml = rows
    .map((row, index) => {
      const descCell =
        useSingleDescription && index === 0
          ? `<td class="task-cell task-cell-single" rowspan="7">${descriptionAsList(singleDescription)}</td>`
          : useSingleDescription
            ? ''
            : `<td class="task-cell">${escapeHtml(row.taskDescription || '').replace(/\n/g, '<br>')}</td>`
      return `
    <tr>
      <td>${escapeHtml(row.day)}</td>
      <td>${escapeHtml(row.date)}</td>
      <td>${escapeHtml(row.projectName)}</td>
      ${descCell}
      <td>${escapeHtml(row.hours)}</td>
    </tr>`
    })
    .join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleText)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; font-size: 14px; }
    .timesheet { max-width: 210mm; margin: 0 auto; background: #fff; }
    .header { background: #4a90d9; color: #fff; padding: 24px 28px; }
    .header-top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
    .header h1 { margin: 0; font-size: 1.65rem; font-weight: 700; color: #fff; letter-spacing: -0.02em; }
    .header-right { text-align: right; }
    .weekly-label { display: block; font-size: 0.9rem; color: #fff; margin: 0 0 4px 0; font-weight: 500; }
    .header-bottom { display: flex; justify-content: space-between; align-items: center; gap: 24px; flex-wrap: wrap; background: #fff; padding: 12px 28px; margin: 0 -28px -24px -28px; color: #333; }
    .header .name { font-size: 0.95rem; color: #333; }
    .pay-period { font-size: 0.85rem; color: #333; }
    .pay-period div { margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #b0c4de; padding: 10px 12px; text-align: left; vertical-align: top; }
    th { background: #4a90d9; color: #fff; font-weight: 600; }
    tbody tr:nth-child(even) { background: #fafbfc; }
    .task-cell { white-space: pre-wrap; word-break: break-word; }
    .task-cell ol { margin: 0 0 0 1.2em; padding: 0; }
    .task-cell li { margin: 0.2em 0; }
    .task-cell-single { vertical-align: top; }
    tfoot tr { background: #4a90d9; color: #fff; font-weight: 600; }
    tfoot .total-label { text-align: right; }
    tfoot .total-hours { font-size: 1.1rem; text-align: right; }
  </style>
</head>
<body>
  <div class="timesheet">
    <header class="header">
      <div class="header-top">
        <h1>${escapeHtml(titleText)}</h1>
        <span class="weekly-label">Weekly Time Sheet</span>
      </div>
      <div class="header-bottom">
        <span class="name">${escapeHtml(employeeName)}</span>
        <div class="pay-period">
          <div>Pay period start date: ${escapeHtml(payPeriodStart)}</div>
          <div>Pay period end date: ${escapeHtml(payPeriodEnd)}</div>
        </div>
      </div>
    </header>
    <table>
      <thead>
        <tr>
          <th>Day</th>
          <th>Date</th>
          <th>Project Name</th>
          <th>Task Description & Details</th>
          <th>Hours</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr>
          <td colspan="4" class="total-label">Total</td>
          <td class="total-hours">${escapeHtml(String(totalHours))}</td>
        </tr>
      </tfoot>
    </table>
  </div>
</body>
</html>`
}

export async function generatePdf(html) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  })
  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'networkidle0' })
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' }
    })
    return Buffer.from(pdfBuffer)
  } finally {
    await browser.close()
  }
}

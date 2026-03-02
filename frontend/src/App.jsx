import { useState, useMemo } from 'react'
import './App.css'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function formatDate(d) {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

function getWeekDates(startDate) {
  const start = new Date(startDate)
  start.setHours(0, 0, 0, 0)
  return DAYS.map((_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return { day: DAYS[i], date: d }
  })
}

const defaultStart = new Date(2026, 1, 8) // Feb 8, 2026

function toISODate(d) {
  return d.toISOString().slice(0, 10)
}

function App() {
  const [companyName, setCompanyName] = useState('')
  const [employeeName, setEmployeeName] = useState('Satya')
  const [payPeriodStartISO, setPayPeriodStartISO] = useState(toISODate(defaultStart))
  const [payPeriodEndISO, setPayPeriodEndISO] = useState(toISODate(new Date(2026, 1, 15)))
  const payPeriodStart = formatDate(new Date(payPeriodStartISO))
  const payPeriodEnd = formatDate(new Date(payPeriodEndISO))
  const [weekDescription, setWeekDescription] = useState('')

  const [rows, setRows] = useState(() =>
    getWeekDates(defaultStart).map(({ day, date }) => ({
      day,
      date: formatDate(date),
      projectName: 'Station Index',
      hours: ''
    }))
  )

  const totalHours = useMemo(() => {
    return rows.reduce((sum, r) => sum + (parseFloat(r.hours) || 0), 0)
  }, [rows])

  const updateRow = (index, field, value) => {
    setRows(prev => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)))
  }

  const handlePayPeriodStartChange = (e) => {
    const val = e.target.value
    setPayPeriodStartISO(val)
    const d = new Date(val)
    if (!isNaN(d.getTime())) {
      const weekDates = getWeekDates(d)
      setRows(prev => prev.map((row, i) => ({
        ...row,
        day: weekDates[i].day,
        date: formatDate(weekDates[i].date)
      })))
      setPayPeriodEndISO(toISODate(weekDates[6].date))
    }
  }

  const handlePayPeriodEndChange = (e) => {
    setPayPeriodEndISO(e.target.value)
  }

  const getPayload = () => ({
    company: companyName || 'Company',
    employeeName,
    payPeriodStart,
    payPeriodEnd,
    rows: rows.map(({ day, date, projectName, hours }) => ({ day, date, projectName, taskDescription: '', hours })),
    totalHours,
    description: weekDescription
  })

  const handleDownloadPdf = async () => {
    try {
      const res = await fetch('/api/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(getPayload())
      })
      if (!res.ok) throw new Error('PDF generation failed')
      const arrayBuffer = await res.arrayBuffer()
      const blob = new Blob([arrayBuffer], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `timesheet-${payPeriodStartISO}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error(err)
      alert('Download failed. Is the server running on the same origin or configured for CORS?')
    }
  }

  return (
    <div className="timesheet-wrapper">
      <div className="timesheet a4" id="timesheet-print">
        <header className="timesheet-header">
          <div className="header-top">
            <h1 className="title">{companyName ? `${companyName} - Time sheet` : 'Time sheet'}</h1>
            <span className="weekly-label">Weekly Time Sheet</span>
          </div>
          <div className="header-bottom">
            <label className="name-label">
              <span className="name-meta">Company:</span>
              <input
                type="text"
                className="name-input"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Company name"
              />
            </label>
            <label className="name-label">
              <input
                type="text"
                className="name-input"
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
                placeholder="Your name"
              />
            </label>
            <div className="pay-period">
              <label>Pay period start date: <input type="date" className="date-input" value={payPeriodStartISO} onChange={handlePayPeriodStartChange} /></label>
              <label>Pay period end date: <input type="date" className="date-input" value={payPeriodEndISO} onChange={handlePayPeriodEndChange} /></label>
            </div>
          </div>
        </header>

        <table className="timesheet-table">
          <thead>
            <tr>
              <th>Day</th>
              <th>Date</th>
              <th>Project Name</th>
              <th>Task Description & Details</th>
              <th>Hours</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td>{row.day}</td>
                <td>{row.date}</td>
                <td><input type="text" value={row.projectName} onChange={(e) => updateRow(i, 'projectName', e.target.value)} className="cell-input" /></td>
                {i === 0 ? (
                  <td rowSpan={7} className="task-desc-cell">
                    <textarea
                      value={weekDescription}
                      onChange={(e) => setWeekDescription(e.target.value)}
                      className="cell-input task-desc"
                      placeholder="Task description for the week (single cell for all days)"
                      rows={12}
                    />
                  </td>
                ) : null}
                <td><input type="number" min="0" step="0.5" value={row.hours} onChange={(e) => updateRow(i, 'hours', e.target.value)} className="cell-input hours-input" /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4} className="total-label">Total</td>
              <td className="total-hours">{totalHours}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="actions">
        <button type="button" className="btn-download" onClick={handleDownloadPdf}>Download PDF</button>
      </div>
    </div>
  )
}

export default App

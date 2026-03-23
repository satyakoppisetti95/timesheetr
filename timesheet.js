#!/usr/bin/env node

import { execFileSync } from 'child_process'
import path from 'path'
import fs from 'fs'
import dotenv from 'dotenv'
import OpenAI from 'openai'
import { buildTimesheetHtml, generatePdf } from './lib/pdf.js'

dotenv.config({ quiet: true })

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function parseArgs() {
  const args = process.argv.slice(2)
  const out = { repo: null, name: null, company: null, start: null, hours: 20, outputPath: process.cwd(), summarize: false }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--repo' && args[i + 1]) {
      out.repo = args[++i]
    } else if (args[i] === '--name' && args[i + 1]) {
      out.name = args[++i]
    } else if (args[i] === '--company' && args[i + 1]) {
      out.company = args[++i]
    } else if (args[i] === '--start' && args[i + 1]) {
      out.start = args[++i]
    } else if (args[i] === '--hours' && args[i + 1]) {
      out.hours = parseFloat(args[++i])
    } else if (args[i] === '--output-path' && args[i + 1]) {
      out.outputPath = args[++i]
    } else if (args[i] === '--summarize') {
      out.summarize = true
    }
  }
  return out
}

/** Get Sunday 00:00 of the week that contains the given date. */
function getSundayOfWeek(dateInput) {
  const d = new Date(dateInput)
  if (isNaN(d.getTime())) throw new Error(`Invalid date: ${dateInput}`)
  const day = d.getDay()
  const sunday = new Date(d)
  sunday.setDate(d.getDate() - day)
  sunday.setHours(0, 0, 0, 0)
  return sunday
}

function formatDate(d) {
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

function toISODate(d) {
  return d.toISOString().slice(0, 10)
}

function getWeekDates(sunday) {
  return DAYS.map((_, i) => {
    const d = new Date(sunday)
    d.setDate(sunday.getDate() + i)
    return { day: DAYS[i], date: d }
  })
}

function getGitLogs(repoPath, startDate, endDate) {
  const startStr = toISODate(startDate)
  const endStr = toISODate(endDate)
  return execFileSync('git', [
    '-C', repoPath,
    'log',
    `--since=${startStr}`,
    `--until=${endStr}`,
    '--pretty=format:%s',
    '--date=short'
  ], { encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 })
}

async function summarizeDescriptionWithOpenAI(rawDescription) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    console.warn('Warning: --summarize requested but OPENAI_API_KEY is not set. Using raw git log lines.')
    return rawDescription
  }
  if (!rawDescription || rawDescription === '(No commits in this period)') {
    return rawDescription
  }

  const lines = rawDescription.split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines.length === 0) return rawDescription

  // Safety guard to avoid large prompts/costs from huge histories.
  const maxLines = 200
  const trimmed = lines.slice(0, maxLines)
  if (lines.length > maxLines) {
    console.warn(`Warning: limiting summarization input to first ${maxLines} commits.`)
  }

  try {
    const client = new OpenAI({ apiKey })
    const prompt = [
      'Summarize these git commit subjects into concise timesheet task points.',
      'Rules:',
      '- Output plain text only',
      '- One point per line',
      '- No numbering and no bullet characters',
      '- Keep concrete engineering actions',
      '',
      'Commit subjects:',
      ...trimmed
    ].join('\n')

    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      input: prompt
    })

    const text = (response.output_text || '').trim()
    if (!text) {
      console.warn('Warning: summarize returned empty output. Using raw git log lines.')
      return rawDescription
    }
    return text
  } catch (err) {
    console.warn(`Warning: summarize failed (${err.message}). Using raw git log lines.`)
    return rawDescription
  }
}

async function main() {
  const { repo, name, company, start, hours, outputPath, summarize } = parseArgs()

  if (!repo || !name || !company) {
    console.error('Usage: node timesheet.js --repo <path> --name <name> --company <company> [--start <date>] [--hours <number>] [--output-path <dir>] [--summarize]')
    console.error('  --repo        Path to git repo (required)')
    console.error('  --name        Name for timesheet (required)')
    console.error('  --company     Company name for timesheet title (required)')
    console.error('  --start       Start date (default: Sunday of current week); week always starts Sunday')
    console.error('  --hours       Total hours (default: 20), split equally Mon–Fri')
    console.error('  --output-path Directory for PDF (default: current directory)')
    console.error('  --summarize   Use OpenAI to condense commit lines into compact task points')
    process.exit(1)
  }

  const startDateInput = start || toISODate(new Date())
  const sunday = getSundayOfWeek(startDateInput)
  const weekDates = getWeekDates(sunday)
  const saturday = weekDates[6].date
  const payPeriodStart = formatDate(sunday)
  const payPeriodEnd = formatDate(saturday)

  const hoursPerWeekday = Number.isFinite(hours) && hours >= 0 ? hours : 20
  const hoursPerDay = hoursPerWeekday / 5
  const hourByDay = [0, hoursPerDay, hoursPerDay, hoursPerDay, hoursPerDay, hoursPerDay, 0]
  const totalHours = hourByDay.reduce((a, b) => a + b, 0)

  const repoResolved = path.isAbsolute(repo) ? repo : path.resolve(process.cwd(), repo)
  if (!fs.existsSync(repoResolved)) {
    console.error('Repo path does not exist:', repoResolved)
    process.exit(1)
  }

  const endDateForGit = new Date(saturday)
  endDateForGit.setDate(saturday.getDate() + 1)
  let description = ''
  try {
    description = getGitLogs(repoResolved, sunday, endDateForGit).trim() || '(No commits in this period)'
  } catch (e) {
    console.error('Git log failed:', e.message)
    process.exit(1)
  }
  if (summarize) {
    description = await summarizeDescriptionWithOpenAI(description)
  }

  const projectName = path.basename(repoResolved)
  const rows = weekDates.map(({ day, date }, i) => ({
    day,
    date: formatDate(date),
    projectName,
    taskDescription: '',
    hours: String(hourByDay[i] || '')
  }))

  const data = {
    company,
    employeeName: name,
    payPeriodStart,
    payPeriodEnd,
    rows,
    totalHours,
    description
  }

  const html = buildTimesheetHtml(data)
  const pdfBuffer = await generatePdf(html)

  const outputDir = path.resolve(process.cwd(), outputPath)
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }
  const safeName = name.replace(/\s+/g, '-').replace(/[^\w\-.]/g, '')
  const filename = `timesheet-${safeName || 'timesheet'}-${toISODate(sunday)}.pdf`
  const outFile = path.join(outputDir, filename)
  fs.writeFileSync(outFile, pdfBuffer)
  console.log('Wrote', outFile)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

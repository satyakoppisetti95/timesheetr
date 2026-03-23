# Timesheetr

Generate a weekly timesheet PDF from any git repository. The CLI runs `git log` for the chosen week and uses the commit messages as the task description, with hours split across Monday–Friday. Output is a single A4 PDF ready to submit or print.

## Quick start

```bash
git clone <this-repo>
cd timesheetr
npm install
```

Generate a timesheet for the **current week** (default 20 hours, Mon–Fri):

```bash
node timesheet.js --repo /path/to/your/project --name "Your Name" --company "Your Company"
# PDF written to ./timesheet-Your-Name-YYYY-MM-DD.pdf
```

To enable AI summarization:

```bash
cp .env.example .env
# add OPENAI_API_KEY=...
```

Or use the npm script:

```bash
npm run timesheet -- --repo ../my-app --name "Jane Doe" --company "Acme Corp"
```

## CLI reference

| Option | Required | Description |
|--------|----------|-------------|
| `--repo` | Yes | Path to the git repo. Used for `git log` (date range) and as the project name on the sheet. |
| `--name` | Yes | Your name on the timesheet. |
| `--company` | Yes | Company name; appears as the title (e.g. "Acme Corp - Time sheet"). |
| `--start` | No | Any date in the week; the week is always **Sunday–Saturday**. Default: today (current week). |
| `--hours` | No | Total hours for the week. Split equally across Mon–Fri; Sat/Sun are 0. Default: 20. |
| `--output-path` | No | Directory for the PDF. Default: current directory. |
| `--summarize` | No | Use OpenAI to summarize commit subjects into compact timesheet points. |

### Examples

**Specific week (e.g. week of Feb 8, 2026):**

```bash
node timesheet.js --repo ~/code/my-project --name "Your Name" --company "Your Company" --start 2026-02-08
```

**Same command with AI summarization:**

```bash
node timesheet.js --repo ~/code/my-project --name "Your Name" --company "Your Company" --start 2026-02-08 --summarize
```

**25 hours that week, save to a folder:**

```bash
node timesheet.js --repo . --name "Your Name" --company "Your Company" --start 2026-02-08 --hours 25 --output-path ./timesheets
```

**From inside the project you’re reporting on:**

```bash
cd ~/projects/my-app
node /path/to/timesheetr/timesheet.js --repo . --name "Your Name" --company "Your Company"
```

### How it works

1. **Week:** `--start` is normalized to the **Sunday** of that week; the sheet covers Sun–Sat.
2. **Description:** `git log --since=<sunday> --until=<saturday+1> --pretty=format:%s` is run in `--repo`; each commit subject becomes one numbered line in the “Task Description & Details” column.
3. **Hours:** Total `--hours` is divided evenly across Monday–Friday (e.g. 20 → 4 per day). Saturday and Sunday are 0.
4. **Output:** One A4 PDF per run, filename like `timesheet-<name>-<sunday-YYYY-MM-DD>.pdf`.

### AI summarize safety rules

- If `--summarize` is passed but `OPENAI_API_KEY` is missing, the script prints a warning and falls back to raw git commit lines.
- If OpenAI request fails or returns empty content, the script prints a warning and falls back to raw git commit lines.
- Summarization input is capped to the first 200 commit lines for safety/cost control.

---

## Optional: web UI

A small React app and Express server let you edit a timesheet in the browser and download a PDF (same layout). Useful for weeks with no commits or when you want to tweak text by hand.

**One-off run (serve built app + PDF API):**

```bash
npm run build
npm start
# Open http://localhost:3000
```

**Development (live frontend + API):**

```bash
# Terminal 1
npm start

# Terminal 2
npm run dev:frontend
# Open http://localhost:5173
```

The app sends the form data to `POST /api/pdf`; the server uses the same PDF pipeline as the CLI.

---

## Project layout

| Path | Purpose |
|------|---------|
| `timesheet.js` | CLI entrypoint: args, git log, build payload, call `lib/pdf.js`, write PDF. |
| `lib/pdf.js` | HTML template and Puppeteer-based A4 PDF generation (shared by CLI and server). |
| `server.js` | Express: serves `frontend/dist` and `POST /api/pdf` for the web app. |
| `frontend/` | Vite + React UI for manual timesheet editing and PDF download. |

API: `POST /api/pdf` with JSON body `{ company, employeeName, payPeriodStart, payPeriodEnd, rows[], totalHours, description? }` returns a PDF file (A4).

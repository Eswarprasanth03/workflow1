// Tiny one-shot Markdown -> styled HTML converter.
// Edge --headless --print-to-pdf finishes the job.

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')
const mdPath   = resolve(repoRoot, 'PHASE2_REPORT.md')
const htmlPath = resolve(repoRoot, 'PHASE2_REPORT.html')

const md = readFileSync(mdPath, 'utf8')

marked.setOptions({
  gfm: true,
  breaks: false,
  headerIds: true
})

const body = marked.parse(md)

const css = `
  :root {
    --fg: #0f172a;
    --muted: #475569;
    --border: #e2e8f0;
    --accent: #4f46e5;
    --code-bg: #f1f5f9;
    --pre-bg: #0f172a;
    --pre-fg: #e2e8f0;
  }
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  html, body {
    font-family: 'Segoe UI', 'Inter', system-ui, -apple-system, sans-serif;
    color: var(--fg);
    font-size: 11pt;
    line-height: 1.55;
    margin: 0;
    padding: 0;
  }
  main { max-width: 100%; padding: 0; }
  h1, h2, h3, h4 { color: var(--fg); page-break-after: avoid; }
  h1 { font-size: 24pt; margin: 0 0 4pt; border-bottom: 2px solid var(--accent); padding-bottom: 6pt; }
  h2 { font-size: 16pt; margin: 28pt 0 10pt; border-bottom: 1px solid var(--border); padding-bottom: 4pt; }
  h3 { font-size: 13pt; margin: 20pt 0 8pt; color: #1e293b; }
  h4 { font-size: 11pt; margin: 14pt 0 6pt; }
  p  { margin: 0 0 8pt; }
  blockquote {
    margin: 10pt 0;
    padding: 8pt 12pt;
    border-left: 3px solid var(--accent);
    background: #eef2ff;
    color: #312e81;
    font-size: 10pt;
  }
  blockquote p { margin: 0 0 4pt; }
  ul, ol { margin: 0 0 10pt; padding-left: 22pt; }
  li { margin: 0 0 3pt; }
  hr { border: 0; border-top: 1px solid var(--border); margin: 18pt 0; }
  a  { color: var(--accent); text-decoration: none; }
  table {
    width: 100%; border-collapse: collapse; margin: 8pt 0 14pt;
    font-size: 9.5pt; page-break-inside: auto;
  }
  thead { background: #eef2ff; }
  th, td {
    border: 1px solid var(--border);
    padding: 5pt 7pt;
    text-align: left;
    vertical-align: top;
    word-break: break-word;
  }
  tr { page-break-inside: avoid; }
  code {
    background: var(--code-bg);
    padding: 1pt 4pt;
    border-radius: 3pt;
    font-family: 'JetBrains Mono', 'Consolas', monospace;
    font-size: 9.5pt;
  }
  pre {
    background: var(--pre-bg);
    color: var(--pre-fg);
    padding: 10pt 12pt;
    border-radius: 6pt;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    font-size: 9pt;
    line-height: 1.45;
    page-break-inside: avoid;
  }
  pre code { background: transparent; color: inherit; padding: 0; font-size: inherit; }
  .footer {
    margin-top: 26pt;
    padding-top: 8pt;
    border-top: 1px solid var(--border);
    font-size: 8.5pt;
    color: var(--muted);
    text-align: center;
  }
`

const today = new Date().toISOString().slice(0, 10)

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>FlowSphere - Phase 2 Build Report</title>
<style>${css}</style>
</head>
<body>
<main>
${body}
<div class="footer">Generated ${today} - FlowSphere Phase 2 deliverable - C:\\WorkFlow</div>
</main>
</body>
</html>
`

writeFileSync(htmlPath, html, 'utf8')
console.log('Wrote', htmlPath)

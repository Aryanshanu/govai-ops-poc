// Server-rendered PDF via Puppeteer. Hardened (Blue P3):
// - v() now HTML-escapes user input (was raw String() before)
// - Puppeteer instance has all outbound requests blocked to kill SSRF /
//   off-domain script fetches if attacker-controlled HTML ever survives.

const { getAllState } = require('./db');

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Was: function v(s) { return ... String(s); }  — unescaped, allowed HTML/JS injection.
function v(s) {
  if (s == null || s === '') return '—';
  return escHtml(s);
}

function sc(n) { return n >= 9 ? 'c9' : n >= 6 ? 'c6' : n >= 4 ? 'c4' : 'c1'; }

// Kept for code that already calls esc() in headings — same behavior.
const esc = escHtml;

async function buildHtml() {
  const state = await getAllState();
  const inv = state.inventory.data || {};
  const risk = state.risk.data || {};
  const mit = state.mitigation.data || {};
  const met = state.metrics.data || {};
  const ven = state.vendor.data || {};

  const sys = inv['inv-name'] || risk['risk-system'] || 'AI System';
  const dims = ['tech','comp','biz','eth'];
  const scores = dims.map(d => {
    const l = parseInt(risk['r-' + d + '-l']) || 1;
    const i = parseInt(risk['r-' + d + '-i']) || 1;
    return l * i;
  });
  const total = scores.reduce((a,b) => a + b, 0);
  const maxScore = scores.reduce((a,b) => Math.max(a,b), 0);
  const levelLabel =
    maxScore >= 9 ? 'Critical Risk' :
    maxScore >= 6 ? 'High Risk' :
    maxScore >= 4 ? 'Medium Risk' : 'Low Risk';

  const styles = [
    "body{font-family:Georgia,'Times New Roman',serif;max-width:820px;margin:40px auto;color:#0F172A;line-height:1.6;padding:0 24px}",
    "h1{color:#1B4FD8;border-bottom:2px solid #1B4FD8;padding-bottom:8px;font-size:1.8rem;margin-bottom:8px}",
    "h2{color:#1340B0;margin-top:28px;font-size:1.2rem}",
    ".meta{font-size:13px;color:#64748B;margin-bottom:20px}",
    "table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}",
    "th{background:#1B4FD8;color:#fff;padding:9px 12px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.5px}",
    "td{padding:9px 12px;border-bottom:1px solid #E2E8F0;vertical-align:top}",
    "tr:nth-child(even) td{background:#F8FAFC}",
    ".score{font-size:16px;font-weight:bold}",
    ".c9{color:#DC2626}.c6{color:#D97706}.c4{color:#0891B2}.c1{color:#059669}",
    ".summary-box{background:linear-gradient(135deg,#1B4FD8,#1340B0);color:#fff;padding:16px 20px;border-radius:8px;margin:12px 0;display:flex;gap:20px;align-items:center}",
    ".summary-num{font-size:36px;font-weight:700;line-height:1}",
    ".summary-meta{font-size:13px;opacity:.92}",
    ".footer{margin-top:40px;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;color:#94A3B8;text-align:center}",
    "@page{margin:18mm}",
  ].join('');

  const parts = [];
  parts.push('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>AI Governance Report — ' + esc(sys) + '</title><style>' + styles + '</style></head><body>');
  parts.push('<h1>AI Governance Report</h1>');
  parts.push('<p class="meta"><strong>System:</strong> ' + esc(sys) +
    ' &nbsp;|&nbsp; <strong>Generated:</strong> ' + esc(new Date().toLocaleString()) +
    ' &nbsp;|&nbsp; <strong>Prepared by:</strong> ' + esc(met['met-preparer'] || 'Governance Team') + '</p>');

  parts.push('<h2>1. AI System Inventory</h2><table>');
  const invRows = [
    ['System Name', inv['inv-name']],
    ['Function', inv['inv-function']],
    ['Owner', inv['inv-owner']],
    ['Status', inv['inv-status']],
    ['Acquisition Type', inv['inv-source']],
    ['Vendor', inv['inv-vendor']],
    ['Input Data', inv['inv-inputs']],
    ['Outputs', inv['inv-outputs']],
    ['Decision Impact', inv['inv-decisions']],
    ['Training Data', inv['inv-training']],
    ['Risk Indicators', (inv.invChecks || []).join(', ')],
  ];
  parts.push('<tr><th>Field</th><th>Value</th></tr>');
  invRows.forEach(([k, val]) => parts.push('<tr><td>' + esc(k) + '</td><td>' + v(val) + '</td></tr>'));
  parts.push('</table>');

  parts.push('<h2>2. Risk Assessment</h2>');
  parts.push('<div class="summary-box"><div class="summary-num">' + total + '</div>' +
    '<div class="summary-meta"><strong>' + esc(levelLabel) + '</strong><br>' +
    'Max dimension score: ' + maxScore + ' · Sum across 4 dimensions: ' + total + '</div></div>');
  parts.push('<table><tr><th>Dimension</th><th>Description</th><th>L</th><th>I</th><th>Score</th></tr>');
  [['Technical','tech'],['Compliance','comp'],['Business','biz'],['Ethical','eth']].forEach(([label,k], idx) => {
    parts.push('<tr><td>' + esc(label) + '</td><td>' + v(risk['r-' + k + '-desc']) +
      '</td><td>' + v(risk['r-' + k + '-l']) + '</td><td>' + v(risk['r-' + k + '-i']) +
      '</td><td class="score ' + sc(scores[idx]) + '">' + scores[idx] + '</td></tr>');
  });
  parts.push('</table>');
  parts.push('<p><strong>Deployment Recommendation:</strong> ' + v(risk.recommendation) + '</p>');
  if (risk['risk-notes']) parts.push('<p><strong>Notes:</strong> ' + esc(risk['risk-notes']) + '</p>');

  parts.push('<h2>3. Mitigation Plan</h2>');
  parts.push('<p><strong>Risk:</strong> ' + v(mit['mit-risk']) +
    ' &nbsp;|&nbsp; <strong>Score:</strong> ' + v(mit['mit-score']) +
    ' &nbsp;|&nbsp; <strong>Priority:</strong> ' + v(mit['mit-priority']) + '</p>');
  parts.push('<table><tr><th>Control</th><th>Description</th><th>Owner</th><th>Due</th><th>Status</th></tr>');
  parts.push('<tr><td>Technical</td><td>' + v(mit['mit-tech']) + '</td><td>' + v(mit['mit-tech-owner']) + '</td><td>' + v(mit['mit-tech-due']) + '</td><td>' + v(mit['mit-tech-status']) + '</td></tr>');
  parts.push('<tr><td>Process</td><td>' + v(mit['mit-proc']) + '</td><td>' + v(mit['mit-proc-owner']) + '</td><td>' + v(mit['mit-proc-due']) + '</td><td>' + v(mit['mit-proc-status']) + '</td></tr>');
  parts.push('<tr><td>Monitoring</td><td>' + v(mit['mit-mon']) + '</td><td colspan="2">Metrics: ' + v(mit['mit-metrics']) + '</td><td>Review: ' + v(mit['mit-freq']) + '</td></tr>');
  parts.push('</table>');

  parts.push('<h2>4. Governance Metrics — ' + v(met['met-quarter']) + '</h2>');
  parts.push('<p>' + v(met['met-summary']) + '</p>');
  parts.push('<table><tr><th>Metric</th><th>This Quarter</th><th>Last Quarter</th></tr>');
  parts.push('<tr><td>High-Risk Issues Prevented</td><td>' + v(met['met-p-cur']) + '</td><td>' + v(met['met-p-last']) + '</td></tr>');
  parts.push('<tr><td>AI-Related Incidents</td><td>' + v(met['met-i-cur']) + '</td><td>' + v(met['met-i-last']) + '</td></tr>');
  parts.push('<tr><td>Compliance Audit Pass Rate</td><td>' + v(met['met-c-cur']) + '</td><td>' + v(met['met-c-last']) + '</td></tr>');
  parts.push('<tr><td>Cost Avoidance</td><td>' + v(met['met-cost-cur']) + '</td><td>' + v(met['met-cost-last']) + '</td></tr>');
  parts.push('</table>');

  parts.push('<h2>5. Vendor Evaluation — ' + v(ven['vend-name']) + '</h2>');
  parts.push('<p><strong>Product:</strong> ' + v(ven['vend-product']) +
    ' &nbsp;|&nbsp; <strong>Evaluator:</strong> ' + v(ven['vend-evaluator']) +
    ' &nbsp;|&nbsp; <strong>Recommendation:</strong> ' + v(ven['vend-rec']) + '</p>');
  if (ven['vend-notes']) parts.push('<p>' + esc(ven['vend-notes']) + '</p>');

  parts.push('<div class="footer">GovAI Ops Platform &nbsp;|&nbsp; AI Governance Report &nbsp;|&nbsp; Confidential &nbsp;|&nbsp; ' + new Date().toISOString() + '</div>');
  parts.push('</body></html>');
  return parts.join('');
}

async function renderPdf() {
  let puppeteer;
  try {
    puppeteer = require('puppeteer');
  } catch (e) {
    const err = new Error('Puppeteer is not installed. Run: npm install puppeteer');
    err.status = 500; throw err;
  }
  const html = await buildHtml();
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-features=AudioServiceOutOfProcess'],
  });
  try {
    const page = await browser.newPage();

    // BLUE P3 — block ALL outbound requests from the PDF render. If any
    // attacker-controlled HTML survives the v() escape, it cannot fetch off-domain
    // resources, cannot SSRF the LAN, cannot exfiltrate.
    await page.setRequestInterception(true);
    page.on('request', req => {
      const url = req.url();
      // Allow only the initial about:blank and inline data: that page.setContent uses.
      if (url === 'about:blank' || url.startsWith('data:')) return req.continue();
      return req.abort();
    });

    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const pdf = await page.pdf({
      format: 'A4', printBackground: true,
      margin: { top: '18mm', bottom: '18mm', left: '14mm', right: '14mm' },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

module.exports = { renderPdf, buildHtml };

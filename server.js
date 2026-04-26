// server.js — Telecom Churn Dashboard Server
// Serves the dashboard at http://localhost:3000
// Also handles CSV upload predictions at POST /api/predict

const express = require('express');
const cors    = require('cors');
const multer  = require('multer');
const { parse } = require('csv-parse/sync');
const path    = require('path');
const fs      = require('fs');

const app  = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// ── Serve the dashboard HTML ─────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── CSV Upload & Prediction API ──────────────────────────────
const upload = multer({ storage: multer.memoryStorage() });

function predictRisk(row) {
  let score = 0;
  if (row.Contract === 'Month-to-month')       score += 0.30;
  if (row.InternetService === 'Fiber optic')   score += 0.20;
  if (row.PaymentMethod === 'Electronic check') score += 0.15;
  const tenure  = parseFloat(row.tenure || 50);
  if (tenure <= 12)      score += 0.25;
  else if (tenure <= 24) score += 0.10;
  const charges = parseFloat(row.MonthlyCharges || 0);
  if (charges > 80)      score += 0.10;
  if (parseInt(row.SeniorCitizen || 0) === 1)  score += 0.05;
  const prob = Math.min(score, 0.99);
  const risk = prob >= 0.6 ? 'High' : prob >= 0.3 ? 'Medium' : 'Low';
  return { probability: Math.round(prob * 1000) / 10, risk };
}

app.post('/api/predict', upload.single('file'), (req, res) => {
  try {
    const content = req.file.buffer.toString('utf-8');
    const records = parse(content, { columns: true, skip_empty_lines: true, trim: true });
    const results = records.map((row, i) => {
      const { probability, risk } = predictRisk(row);
      return {
        index:           i + 1,
        tenure:          row.tenure || '?',
        Contract:        row.Contract || '?',
        InternetService: row.InternetService || '?',
        MonthlyCharges:  parseFloat(row.MonthlyCharges || 0).toFixed(2),
        PaymentMethod:   row.PaymentMethod || '?',
        gender:          row.gender || '?',
        SeniorCitizen:   row.SeniorCitizen || '0',
        churnProbability: probability,
        riskLevel:       risk,
      };
    });
    const summary = {
      total:  results.length,
      high:   results.filter(r => r.riskLevel === 'High').length,
      medium: results.filter(r => r.riskLevel === 'Medium').length,
      low:    results.filter(r => r.riskLevel === 'Low').length,
    };
    res.json({ summary, predictions: results });
  } catch (err) {
    res.status(400).json({ error: 'Failed to parse CSV: ' + err.message });
  }
});

// ── Start ────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\n========================================');
  console.log('  Telecom Churn Dashboard');
  console.log(`  http://localhost:${PORT}`);
  console.log('========================================\n');
  console.log('  Open your browser and go to:');
  console.log(`  http://localhost:${PORT}`);
  console.log('\n  Press Ctrl+C to stop\n');
});

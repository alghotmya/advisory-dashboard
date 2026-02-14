#!/usr/bin/env node
/**
 * Export canonical Excel workbook sheets to JSON for DynamoDB seeding.
 * Usage: node export-excel-to-json.mjs [path-to-xlsx]
 * Default path: ../seed-data/EP_Canonical_Definitions_For_Cursor_v2_with_Legend.xlsx or env EXCEL_PATH
 */
import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultPath = process.env.EXCEL_PATH || path.join(__dirname, '../../seed-data/EP_Canonical_Definitions_For_Cursor_v2_with_Legend.xlsx');
const excelPath = process.argv[2] || defaultPath;
const outDir = path.join(__dirname, '../seed-data');

const sheetsToExport = [
  'PortfolioOwners',
  'Clusters_and_ITS',
  'LoBs_Canonical',
  'EP_Intake_Categories_1to9',
  'EP_Capability_Library',
  'Document_Types',
  'EP_State_Mapping'
];

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

let wb;
try {
  wb = XLSX.readFile(excelPath);
} catch (e) {
  console.error('Failed to read Excel:', excelPath, e.message);
  process.exit(1);
}

for (const name of sheetsToExport) {
  if (!wb.SheetNames.includes(name)) {
    console.warn('Sheet not found:', name);
    continue;
  }
  const ws = wb.Sheets[name];
  const data = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const outPath = path.join(outDir, `${name}.json`);
  fs.writeFileSync(outPath, JSON.stringify(data, null, 2), 'utf8');
  console.log('Wrote', outPath, '(' + data.length + ' rows)');
}

console.log('Done. Seed data in', outDir);

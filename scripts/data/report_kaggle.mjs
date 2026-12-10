import fs from 'node:fs';
import path from 'node:path';

const MANIFEST_PATH = path.resolve('data/manifest.json');
const REPORT_PATH = path.resolve('docs/KAGGLE_REPORT.md');

function main() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error('data/manifest.json not found. Run npm run data:fetch first.');
  }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const datasets = Array.isArray(manifest.datasets) ? manifest.datasets : [];

  const lines = [
    '# VanaMitra Kaggle Dataset Report',
    '',
    `Generated from \`data/manifest.json\` (updatedAt: \`${manifest.updatedAt || 'unknown'}\`).`,
    '',
    '| ID | Kaggle Ref | Title | License | Size (bytes) | Status | SHA-256 (prefix) |',
    '|---|---|---|---|---|---|---|',
  ];

  for (const ds of datasets) {
    lines.push(
      `| \`${ds.id}\` | ${ds.ref ? `\`${ds.ref}\`` : '—'} | ${ds.title || '—'} | ${ds.license || '—'} | ${ds.bytes ?? ds.totalBytes ?? '—'} | \`${ds.status}\` | ${ds.sha256 ? `\`${ds.sha256.slice(0, 12)}...\`` : '—'} |`
    );
  }

  lines.push('');
  lines.push('## License & Honesty Policy');
  lines.push('- Only open-license datasets (`CC0`, `CC BY`, `CC BY-SA`, `MIT`, `DbCL`, `ODbL`, `Apache`, `GPL`) are downloaded.');
  lines.push('- Raw archives under `data/raw/kaggle/` are gitignored; `data/manifest.json` is the single source of truth.');
  lines.push('- Large image archives (>100 MB) are recorded as `METADATA_ONLY_LARGE_ARCHIVE` unless explicitly trained in `scripts/ml/`.');
  lines.push('');

  fs.writeFileSync(REPORT_PATH, lines.join('\n'), 'utf8');
  console.log(`Wrote ${REPORT_PATH}`);
}

main();


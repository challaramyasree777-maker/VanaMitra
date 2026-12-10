import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const TOKEN = process.env.KAGGLE_API_TOKEN || '';
const RAW_DIR = path.resolve('data/raw/kaggle');
const MANIFEST_PATH = path.resolve('data/manifest.json');

const ALLOWED_LICENSES = [
  'CC0',
  'CC BY',
  'CC BY-SA',
  'MIT',
  'DbCL',
  'ODbL',
  'Apache',
  'GPL',
];

const TARGET_QUERIES = [
  { id: 'crop_yield_india', query: 'crop yield indian states', purpose: 'Historical crop yield & rainfall/fertilizer calibration' },
  { id: 'soil_crop_rec', query: 'crop recommendation dataset', purpose: 'Soil N/P/K/pH & rainfall suitability ranges' },
  { id: 'mandi_prices_india', query: 'agriculture commodity prices india', purpose: 'Historical Indian mandi commodity price baselines' },
  { id: 'crop_disease_leaves', query: 'plant village disease', purpose: 'Crop leaf disease taxonomy & image classification benchmark' },
];

function isLicenseAllowed(licenseName) {
  if (!licenseName) return false;
  const upper = licenseName.toUpperCase();
  return ALLOWED_LICENSES.some((l) => upper.includes(l.toUpperCase()));
}

async function kaggleJson(url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  if (!res.ok) {
    throw new Error(`Kaggle API ${res.status} on ${url}`);
  }
  return res.json();
}

async function downloadDatasetZip(ref, outZipPath) {
  const [owner, slug] = ref.split('/');
  const url = `https://www.kaggle.com/api/v1/datasets/download/${encodeURIComponent(owner)}/${encodeURIComponent(slug)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}` },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`Download failed (${res.status}) for ${ref}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  fs.writeFileSync(outZipPath, buf);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return { bytes: buf.length, sha256 };
}

async function main() {
  let existingManifest = { version: 1, updatedAt: new Date().toISOString(), datasets: [], models: [] };
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      existingManifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    } catch {
      // keep default
    }
  }

  if (!TOKEN) {
    console.warn('KAGGLE_API_TOKEN not set; keeping existing manifest without live download.');
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(existingManifest, null, 2) + '\n', 'utf8');
    return;
  }

  fs.mkdirSync(RAW_DIR, { recursive: true });
  const datasets = [];

  for (const target of TARGET_QUERIES) {
    try {
      const list = await kaggleJson(
        `https://www.kaggle.com/api/v1/datasets/list?search=${encodeURIComponent(target.query)}&pageSize=10`
      );
      const candidate = (Array.isArray(list) ? list : []).find(
        (d) =>
          isLicenseAllowed(d.licenseName) &&
          typeof d.totalBytes === 'number' &&
          d.totalBytes > 0 &&
          d.totalBytes <= 50 * 1024 * 1024
      ) || (Array.isArray(list) ? list.find((d) => isLicenseAllowed(d.licenseName)) : null);

      if (!candidate) {
        datasets.push({
          id: target.id,
          purpose: target.purpose,
          status: 'NO_OPEN_LICENSE_SMALL_MATCH',
          fetchedAt: new Date().toISOString(),
        });
        continue;
      }

      // Skip >100MB image archives during automated fetch; record metadata honestly
      const tooLargeForRepo = typeof candidate.totalBytes === 'number' && candidate.totalBytes > 100 * 1024 * 1024;
      if (tooLargeForRepo) {
        datasets.push({
          id: target.id,
          ref: candidate.ref,
          title: candidate.title,
          license: candidate.licenseName,
          totalBytes: candidate.totalBytes,
          purpose: target.purpose,
          status: 'METADATA_ONLY_LARGE_ARCHIVE',
          fetchedAt: new Date().toISOString(),
        });
        continue;
      }

      const zipName = `${candidate.ref.replace('/', '__')}.zip`;
      const zipPath = path.join(RAW_DIR, zipName);
      const dl = await downloadDatasetZip(candidate.ref, zipPath);
      datasets.push({
        id: target.id,
        ref: candidate.ref,
        title: candidate.title,
        license: candidate.licenseName,
        purpose: target.purpose,
        localArchive: path.relative(process.cwd(), zipPath).replace(/\\/g, '/'),
        bytes: dl.bytes,
        sha256: dl.sha256,
        status: 'DOWNLOADED',
        fetchedAt: new Date().toISOString(),
      });
      console.log(`Downloaded ${candidate.ref} (${dl.bytes} bytes, ${candidate.licenseName})`);
    } catch (err) {
      datasets.push({
        id: target.id,
        purpose: target.purpose,
        status: 'FETCH_ERROR',
        error: err instanceof Error ? err.message : String(err),
        fetchedAt: new Date().toISOString(),
      });
    }
  }

  const nextManifest = {
    ...existingManifest,
    updatedAt: new Date().toISOString(),
    datasets,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2) + '\n', 'utf8');
  console.log(`Updated ${MANIFEST_PATH} with ${datasets.length} dataset entries.`);
}

void main();


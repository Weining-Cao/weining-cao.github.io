import { readFile, writeFile } from 'node:fs/promises';

const scholarUrl = 'https://scholar.google.com/citations?user=g9oDZ_AAAAAJ&hl=en';
const metricsPath = new URL('../metrics.json', import.meta.url);
const dryRun = process.argv.includes('--dry-run');
const force = process.argv.includes('--force');

// Google Scholar intermittently blocks GitHub Actions runners with HTTP 403.
// Keep the previous citation value and let the workflow continue instead of
// failing the scheduled run (the GitHub stars step must still get a chance).
let googleScholarCitations = null;
try {
  const response = await fetch(scholarUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; WeiningCaoHomepageMetrics/1.0)',
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9'
    }
  });

  if (!response.ok) {
    throw new Error(`Google Scholar responded with HTTP ${response.status}`);
  }

  const profile = await response.text();
  if (!profile.includes('Weining Cao')) {
    throw new Error('Google Scholar returned an unexpected profile');
  }

  const citationMatch = profile.match(/Cited by\s+([\d,]+)/);
  if (!citationMatch) {
    throw new Error('Could not find the citation count in the Google Scholar profile');
  }

  googleScholarCitations = Number(citationMatch[1].replaceAll(',', ''));
  if (!Number.isSafeInteger(googleScholarCitations) || googleScholarCitations < 0) {
    throw new Error('Google Scholar returned an invalid citation count');
  }
} catch (error) {
  console.warn(`Skipping Google Scholar update: ${error.message}`);
  process.exit(0);
}

let existingMetrics = {};
try {
  existingMetrics = JSON.parse(await readFile(metricsPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') {
    throw error;
  }
}

if (dryRun) {
  console.log(`Google Scholar citations: ${googleScholarCitations}`);
} else if (
  !force &&
  existingMetrics.googleScholarCitations === googleScholarCitations &&
  existingMetrics.source === scholarUrl
) {
  console.log(`Google Scholar citations unchanged (${googleScholarCitations})`);
} else {
  const updatedMetrics = {
    ...existingMetrics,
    googleScholarCitations,
    updatedAt: new Date().toISOString(),
    source: scholarUrl
  };
  await writeFile(metricsPath, `${JSON.stringify(updatedMetrics, null, 2)}\n`);
  console.log(`Updated Google Scholar citations to ${googleScholarCitations}`);
}

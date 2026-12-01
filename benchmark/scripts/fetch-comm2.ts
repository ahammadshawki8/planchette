import { fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const SOURCE_URL = 'http://aactext.org/comm2/comm2/comm2.txt';
const OUTPUT_PATH = fileURLToPath(new URL('../data/external/comm2.txt', import.meta.url));

async function fetchComm2(): Promise<void> {
  if (existsSync(OUTPUT_PATH)) {
    console.log(`${OUTPUT_PATH} already exists. Skipping download.`);
    return;
  }

  console.log(`Downloading COMM2 corpus from ${SOURCE_URL}...`);
  const response = await fetch(SOURCE_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch COMM2: ${response.status} ${response.statusText}`);
  }

  const text = await response.text();
  const dir = dirname(OUTPUT_PATH);
  mkdirSync(dir, { recursive: true });
  writeFileSync(OUTPUT_PATH, text, 'utf8');
  console.log(`Downloaded ${text.split('\n').length} lines to ${OUTPUT_PATH}`);
}

fetchComm2().catch((err: unknown) => {
  console.error('Error fetching COMM2:', err);
  process.exit(1);
});

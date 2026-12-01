// Assembles apps/possession/crew-dist: a self-contained Kiro Crew app (built UI bundle, built
// backend, agent, skill, manifest) with no workspace dependencies, so `kirocrew app install`
// can copy it as is. Run: npm run pack:crew -w @planchette/possession
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'crew-dist');
const need = ['ui/dist/index.mjs', 'backend/dist/server.js']; // app.json ui.entry is relative to ui/
for (const f of need) {
  if (!existsSync(join(root, f))) throw new Error(`${f} is missing: run npm run build first`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const dir of ['ui/dist', 'backend/dist', 'agents', 'skills']) {
  cpSync(join(root, dir), join(out, dir), { recursive: true });
}
cpSync(join(root, 'app.json'), join(out, 'app.json'));
if (existsSync(join(root, 'README.md'))) cpSync(join(root, 'README.md'), join(out, 'README.md'));

// The backend uses Node built-ins only; no install or build step is needed inside Crew.
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8'));
writeFileSync(
  join(out, 'package.json'),
  JSON.stringify(
    { name: 'possession', version: pkg.version, private: true, type: 'module', scripts: {} },
    null,
    2,
  ) + '\n',
);
console.log(`Crew app assembled in ${out}`);

// Runs the first experiment exactly as it was written, and compares the output with the recorded one.
//   node experiments/run-original.mjs
// compare.mjs expects to sit beside package.json, so a temporary copy is placed there and removed again.
import { copyFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = f => fileURLToPath(new URL(f, import.meta.url)), copy = here('../.compare-copy.mjs');
copyFileSync(here('original/compare.mjs'), copy);
try {
  const out = execFileSync(process.execPath, [copy], { cwd: here('..'), encoding: 'utf8' }), flat = s => s.replace(/\s/g, ''), same = flat(out) === flat(readFileSync(here('original/run.txt'), 'utf8'));
  console.log(out + (same ? 'Same as the recorded output.' : 'DIFFERENT from the recorded output.')); process.exitCode = same ? 0 : 1;
} finally { rmSync(copy); }

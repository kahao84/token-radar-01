// Token Radar radar-4 — entry point.
//
// Usage: node main.ts [snapshot.json] [out-dir]
// Defaults: ../token-radar-01-kit/input/snapshot.json and ./out
// Reads the DefiLlama snapshot, builds the 200-row board with the fitted
// radar-4 model (pre-token / live-token split, three visible pricing
// factors, square-root soft clamp), copies the dashboard into out/, and
// writes dossier.json with the kit's buildDossier helper (dossier is
// always written last).

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBoard } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
// The grader runs `node main.ts` with no arguments, the snapshot at
// $MAKEFUN_INPUT_DIR/snapshot.json and a writable $MAKEFUN_OUTPUT_DIR;
// local runs keep the positional arguments and the old defaults.
const inputDir = process.env.MAKEFUN_INPUT_DIR;
const snapshotPath = resolve(
  process.argv[2] ??
  (inputDir ? join(inputDir, 'snapshot.json') : join(repoDir, '..', 'token-radar-01-kit', 'input', 'snapshot.json'))
);
const outDir = resolve(process.argv[3] ?? process.env.MAKEFUN_OUTPUT_DIR ?? join(repoDir, 'out'));

const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
const result = buildBoard(snapshot);
const { rows, validation, fits, points, kpis, meta } = result;

mkdirSync(join(outDir, 'dashboard'), { recursive: true });

// 1. board.json — the 200-row board, sorted by implied value desc.
writeFileSync(join(outDir, 'board.json'), JSON.stringify(rows, null, 2) + '\n');

// 2. data.js — everything the dashboard needs, as one global.
const payload = { meta, kpis, rows, validation, fits, points };
writeFileSync(join(outDir, 'data.js'), 'window.RADAR = ' + JSON.stringify(payload) + ';\n');

// 3. dashboard files, copied from the repo's dashboard/ source.
for (const f of ['index.html', 'app.css', 'app.js']) {
  writeFileSync(join(outDir, 'dashboard', f), readFileSync(join(repoDir, 'dashboard', f)));
}

// 3b. screenshots, copied from the repo's screenshots/ into the output
// (buildDossier reads them from out/screenshots/; the grader's /output
// starts empty, so a run that does not copy them fails there).
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
for (const f of readdirSync(join(repoDir, 'screenshots'))) {
  if (!/\.(png|jpe?g)$/i.test(f)) continue;
  writeFileSync(join(outDir, 'screenshots', f), readFileSync(join(repoDir, 'screenshots', f)));
}

// 4. dossier.json — built last, from the finished out/ directory.
const dossier = buildDossier(outDir, {
  text_max_bytes: 65536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

// Summary for the build log.
const fmt = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
console.log(`radar-4 build OK — ${rows.length} rows (${kpis.preTokenN} pre-token, ${kpis.liveTokenN} live), ${meta.protocols} protocols, control group ${meta.controlN} launched`);
console.log(`#1 pre-token ${kpis.topPreTokenName} — implied ${fmt(kpis.topPreTokenImpliedUsd)}; #1 live ${kpis.topLiveName} — implied ${fmt(kpis.topLiveImpliedUsd)}`);
console.log(`median fitted multiple ${kpis.medianMultiple.toFixed(4)}x; soft cap binds on ${kpis.softCappedN} rows (raw up to ${kpis.maxFittedMultiple.toFixed(4)}x), soft floor on ${kpis.softFlooredN}; global R2 ${kpis.globalR2.toFixed(4)}; ${meta.categoriesFitted} category curves`);
console.log(`out-of-sample: median APE ${validation.overall.medianApePct.toFixed(2)}%, within ±25% ${validation.overall.within25Pct.toFixed(2)}% (n=${validation.overall.n})`);
for (const f of validation.folds) {
  console.log(`  fold ${f.fold}: n=${f.n} median APE ${f.medianApePct.toFixed(2)}% within ±25% ${f.within25Pct.toFixed(2)}%`);
}
console.log(`watchlist ${kpis.watchlistCovered}/${kpis.watchlistTotal} covered; dossier ${(dossier.length / 1024).toFixed(0)} KiB`);

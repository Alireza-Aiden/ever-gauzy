#!/usr/bin/env node
/**
 * Check Persian translation coverage for every UI plugin.
 *
 * Run from the repository root:
 *   node tools/scripts/plugin-i18n-parity-check.mjs
 *   node tools/scripts/plugin-i18n-parity-check.mjs --report-only
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareCatalogues, isComplete } from './i18n-parity-check.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PLUGINS = join(ROOT, 'packages', 'plugins');
const reportOnly = process.argv.includes('--report-only');
const names = readdirSync(PLUGINS, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name)
	.sort();

let failed = false;
let checked = 0;

for (const name of names) {
	const directory = join(PLUGINS, name, 'src', 'i18n');
	const sourcePath = join(directory, 'en.json');
	if (!existsSync(sourcePath)) continue;

	const targetPath = join(directory, 'fa.json');
	if (!existsSync(targetPath)) {
		console.log(`MISSING FILE | ${name} | fa.json`);
		failed = true;
		continue;
	}

	try {
		const source = JSON.parse(readFileSync(sourcePath, 'utf8'));
		const target = JSON.parse(readFileSync(targetPath, 'utf8'));
		const result = compareCatalogues(source, target);
		checked++;
		console.log(
			`${isComplete(result) ? 'PASS' : 'INCOMPLETE'} | ${name} | ${result.total - result.missing.length}/${result.total} keys | missing=${result.missing.length} | placeholders=${result.placeholderMismatches.length} | identical=${result.identical.length}`
		);
		for (const key of result.missing) console.log(`  MISSING ${key}`);
		for (const item of result.placeholderMismatches) {
			console.log(`  PLACEHOLDER ${item.key}: expected [${item.expected.join(' ')}], found [${item.actual.join(' ')}]`);
		}
		if (!isComplete(result)) failed = true;
	} catch (error) {
		console.log(`INVALID JSON | ${name} | ${error.message}`);
		failed = true;
	}
}

console.log(`\nPersian plugin catalogues checked: ${checked}`);
if (failed && !reportOnly) {
	console.error('Persian plugin translations are incomplete.');
	process.exitCode = 1;
}

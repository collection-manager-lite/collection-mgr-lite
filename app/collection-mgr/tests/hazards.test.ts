/**
 * Hazard flags (object handling, the Team 13 December 2026): the hazard icon, the CSV import
 * columns, the label setting default and the eHive mapping. The JSON import side is in
 * json-import.test.ts; the seeded Hazard types list and the public view are checked in
 * hazards.db.test.ts.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { settingDefaults } from '../../packages/db/src/settings.ts';
import { hazardIconSvg, HAZARD_YELLOW } from '../src/lib/hazard-icon.ts';
import { importFields } from '../src/lib/import-fields.ts';
import { convertEhiveRows, DEFAULT_EHIVE_OPTIONS, recogniseColumn, suggestTarget, validTarget } from '../src/lib/ehive.ts';
import { readObjectsFile } from '../src/lib/server/import-json.ts';
import { parseCsvRows } from '../src/lib/csv.ts';

describe('hazard icon', () => {
	it('draws a yellow triangle with a black border and exclamation mark, named for screen readers', () => {
		const svg = hazardIconSvg();
		expect(svg).toContain(`fill="${HAZARD_YELLOW}"`);
		expect(svg).toContain('stroke="#000"');
		expect(svg.match(/fill="#000"/g)).toHaveLength(2);
		expect(svg).toContain('role="img" aria-label="Hazardous object"');
	});

	it('hides itself from screen readers when the text beside it already says so, and escapes labels', () => {
		expect(hazardIconSvg('')).toContain('aria-hidden="true"');
		expect(hazardIconSvg('Asbestos "and" <lead>')).toContain('aria-label="Asbestos &quot;and&quot; &lt;lead>"');
	});
});

describe('hazards in CSV import and labels', () => {
	const fields = importFields({ length: 'mm', weight: 'g' }, []);

	it('has a hazards column matched to the Hazard types pick list, and a handling note column', () => {
		expect(fields.find((f) => f.key === 'hazards')).toMatchObject({ header: 'hazards', kind: 'multi', list: 'hazard' });
		expect(fields.find((f) => f.key === 'hazard_note')).toMatchObject({ header: 'hazard_note', kind: 'text' });
	});

	it('prints the hazard icon on labels by default', () => {
		expect(settingDefaults.labels.showHazardIcon).toBe(true);
	});

	it('seeds the standard museum hazards with handling notes, only when the list is empty', () => {
		const seed = readFileSync(new URL('../../packages/db/sql/seed-hazard-types.sql', import.meta.url), 'utf8');
		for (const h of ['Asbestos', 'Lead', 'Arsenic or pesticide residue', 'Mercury', 'Radioactive (ionising)', 'Firearm, ammunition or ordnance', 'Cellulose nitrate film', 'Corrosive'])
			expect(seed).toContain(`('${h}', '`);
		expect(seed).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM "lookup" WHERE "list" = 'hazard'\)/);
		// Rule 5: no em dashes anywhere, including seeded text.
		expect(seed).not.toContain('—');
	});
});

describe('hazards in the eHive importer', () => {
	it("maps eHive's Handling details to handling notes and a Hazards column to hazard types", () => {
		expect(recogniseColumn('Handling details')?.target).toBe('hazardNote');
		expect(recogniseColumn('Hazards')?.target).toBe('hazards');
		expect(validTarget('hazards')).toBe(true);
	});

	it('converts them into the JSON import fields', () => {
		const csv = `Object number,Name/title,Current location,Hazards,Handling details\nBFM.1.1,Mantel clock,Store,Radioactive (ionising)|Fragile or unstable,Radium dial. Gloves on.`;
		const [head, ...body] = parseCsvRows(csv);
		const rows = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
		const columns = Object.fromEntries(head.map((h) => [h, suggestTarget(h, rows.map((r) => r[h]))]));
		const result = convertEhiveRows(rows, columns, { Store: 'STORE' }, DEFAULT_EHIVE_OPTIONS, { userFieldTypes: new Map(), ehiveIdCode: null });
		const obj = result.rows[0].object;
		expect(obj).toMatchObject({ hazards: ['Radioactive (ionising)', 'Fragile or unstable'], hazardNote: 'Radium dial. Gloves on.' });
		expect(() => readObjectsFile(JSON.stringify({ format: 'collection-mgr-lite.objects', version: 1, objects: [obj] }))).not.toThrow();
	});
});

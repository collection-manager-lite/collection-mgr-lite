import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { checkHelp } from '../scripts/check-help.ts';
import { parseHelp } from '../src/lib/help-parse.ts';

describe('in-app help', () => {
	it('every page has a help topic and no topic is orphaned', () => {
		expect(checkHelp(join(import.meta.dirname, '..'))).toEqual([]);
	});

	it('parses front matter', () => {
		const t = parseHelp('x', '---\ntitle: Hello\nstandalone: true\norder: 3\n---\nBody text');
		expect(t).toMatchObject({ id: 'x', title: 'Hello', standalone: true, order: 3, body: 'Body text' });
	});
});

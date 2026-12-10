import { describe, expect, it } from 'vitest';
import { checkUserFieldInput, UserFieldRuleError, type UserFieldInput } from '../src/lib/server/user-fields.ts';
import { displayUserFieldValue, fieldsInSection, mergeUserFieldValues, parseUserFieldValue, userFieldChanges, userFieldsFromForm, visibleUserFields, type UserFieldDef } from '../src/lib/user-fields.ts';

const def = (over: Partial<UserFieldDef> = {}): UserFieldDef => ({
	id: 1,
	code: 'UF-0001',
	recordType: 'object',
	section: 'more',
	name: 'Former owner',
	description: null,
	dataType: 'text',
	choices: [],
	required: false,
	showOnWebsite: false,
	showInApi: false,
	restricted: false,
	sortOrder: 10,
	active: true,
	legacyKey: null,
	...over
});

describe('user field values', () => {
	it('checks and normalises each data type', () => {
		expect(parseUserFieldValue(def(), '  Smith  ')).toEqual({ value: 'Smith' });
		expect(parseUserFieldValue(def({ dataType: 'number' }), '1,250.5')).toEqual({ value: 1250.5 });
		expect(parseUserFieldValue(def({ dataType: 'number' }), 'lots')).toHaveProperty('error');
		expect(parseUserFieldValue(def({ dataType: 'date' }), '2026-02-29')).toHaveProperty('error');
		expect(parseUserFieldValue(def({ dataType: 'date' }), '2024-02-29')).toEqual({ value: '2024-02-29' });
		expect(parseUserFieldValue(def({ dataType: 'choice', choices: ['Good', 'Poor'] }), 'good')).toEqual({ value: 'Good' });
		expect(parseUserFieldValue(def({ dataType: 'choice', choices: ['Good'] }), 'Fine')).toHaveProperty('error');
		expect(parseUserFieldValue(def({ dataType: 'longtext' }), 'a\r\nb ')).toEqual({ value: 'a\nb' });
		expect(parseUserFieldValue(def(), '')).toEqual({ value: null });
	});

	it('stores only a tick for Yes/No, and reads no tick as No', () => {
		const yn = def({ dataType: 'boolean' });
		expect(parseUserFieldValue(yn, 'Yes')).toEqual({ value: true });
		expect(parseUserFieldValue(yn, 'no')).toEqual({ value: null });
		expect(parseUserFieldValue(yn, false)).toEqual({ value: null });
		expect(parseUserFieldValue(yn, 'maybe')).toHaveProperty('error');
		expect(displayUserFieldValue(yn, undefined, (d) => d)).toBe('No');
	});

	it('only accepts http and https web links', () => {
		const link = def({ dataType: 'link' });
		expect(parseUserFieldValue(link, 'https://example.org/a')).toEqual({ value: 'https://example.org/a' });
		expect(parseUserFieldValue(link, 'javascript:alert(1)')).toHaveProperty('error');
		expect(parseUserFieldValue(link, 'example.org')).toHaveProperty('error');
	});

	it('merges changes over stored values and records one change per field', () => {
		const before = { 'UF-0002': 'x', 'UF-0001': 'a' };
		const after = mergeUserFieldValues(before, { 'UF-0001': null, 'UF-0003': 5 });
		expect(after).toEqual({ 'UF-0002': 'x', 'UF-0003': 5 });
		expect(Object.keys(after)).toEqual(['UF-0002', 'UF-0003']);
		expect(userFieldChanges(before, after)).toEqual({ 'userFields.UF-0001': { before: 'a', after: null }, 'userFields.UF-0003': { before: null, after: 5 } });
	});
});

describe('user fields on forms', () => {
	it('reads only the fields shown, and enforces Required', () => {
		const form = new FormData();
		form.set('uf:UF-0001', 'Smith');
		form.set('uf:UF-0002', '');
		const r = userFieldsFromForm(form, [def(), def({ code: 'UF-0002', name: 'Donor ref', required: true }), def({ code: 'UF-0003', dataType: 'boolean', required: true })]);
		expect(r.values).toEqual({ 'UF-0001': 'Smith', 'UF-0002': null, 'UF-0003': null });
		expect(r.errors).toEqual(['Donor ref is required.']);
	});

	it('hides restricted fields from Users and orders fields within a section', () => {
		const list = [def({ code: 'UF-0002', sortOrder: 20 }), def({ code: 'UF-0001', restricted: true, sortOrder: 10 }), def({ code: 'UF-0003', active: false })];
		expect(visibleUserFields(list, false).map((f) => f.code)).toEqual(['UF-0002']);
		expect(fieldsInSection(visibleUserFields(list, true), 'object', 'more').map((f) => f.code)).toEqual(['UF-0001', 'UF-0002']);
	});
});

describe('the field form rules', () => {
	const input = (over: Partial<UserFieldInput> = {}): UserFieldInput => ({
		recordType: 'object',
		section: 'more',
		name: 'Former owner',
		description: '',
		dataType: 'text',
		choices: [],
		required: false,
		showOnWebsite: true,
		showInApi: true,
		restricted: false,
		...over
	});

	it('keeps restricted fields off the website and API, and tick boxes not required', () => {
		expect(checkUserFieldInput(input({ restricted: true }), [])).toMatchObject({ showOnWebsite: false, showInApi: false, restricted: true });
		expect(checkUserFieldInput(input({ dataType: 'boolean', required: true }), [])).toMatchObject({ required: false });
	});

	it('needs choices for a pick list and a section of the record', () => {
		expect(() => checkUserFieldInput(input({ dataType: 'choice', choices: ['', ' '] }), [])).toThrow(UserFieldRuleError);
		expect(checkUserFieldInput(input({ dataType: 'choice', choices: ['Good', 'good', 'Poor'] }), []).choices).toEqual(['Good', 'Poor']);
		expect(() => checkUserFieldInput(input({ recordType: 'collection', section: 'size' }), [])).toThrow('page section');
	});

	it('refuses a name already used by another active field on the same record type', () => {
		const others = [{ code: 'UF-0001', name: 'former owner', recordType: 'object' as const, active: true }];
		expect(() => checkUserFieldInput(input(), others)).toThrow('already called');
		expect(checkUserFieldInput(input(), others, 'UF-0001').name).toBe('Former owner');
		expect(checkUserFieldInput(input({ recordType: 'collection', section: 'details' }), others).name).toBe('Former owner');
	});
});

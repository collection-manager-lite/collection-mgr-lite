/** Data many record pages need: pick lists, locations, groups, rights and display settings. */
import { allGroups, allRights } from './catalogue';
import { flatten } from './location-tree';
import { locationTree } from './locations';
import { getLookups, type LookupList } from './lookups';
import { getSetting, getSettings } from './settings';

export interface LocationOption {
	id: number;
	code: string;
	name: string;
	path: string;
	depth: number;
	isPublicDisplay: boolean;
	/** The system On loan location: only loans move objects there, so Move leaves it out. */
	onLoan: boolean;
}

/** Locations for pickers in tree order, without the system On loan location. */
export async function locationOptions(): Promise<LocationOption[]> {
	const { onLoanLocationId } = await getSetting('loans');
	return flatten(await locationTree(false)).map((n) => ({
		id: n.id,
		code: n.code,
		name: n.name,
		path: n.path,
		depth: n.depth,
		isPublicDisplay: n.isPublicDisplay,
		onLoan: n.id === onLoanLocationId
	}));
}

/** Regional, records, custom field and numbering settings that pages need to show values. */
export async function displaySettings() {
	const s = await getSettings('regional', 'records', 'customFields', 'numbering');
	return {
		dateFormat: s.regional.dateFormat,
		timeZone: s.regional.timeZone,
		units: s.regional.units,
		currency: s.regional.currency,
		waitingDays: s.records.waitingDays,
		intakeLocationId: s.records.intakeLocationId,
		pageSize: s.records.pageSize,
		customFields: s.customFields
	};
}

/** Pick lists, locations, groups, rights and display settings for an object form, loaded together. */
export async function formContext(lists: LookupList[] = ['object_type', 'material', 'condition', 'restricted_reason', 'entry_reason', 'acquisition_method']) {
	const [lookups, locations, groups, rights, display] = await Promise.all([
		getLookups(lists),
		locationOptions(),
		allGroups(false),
		allRights(false),
		displaySettings()
	]);
	return {
		lookups,
		locations,
		groups: groups.map((g) => ({ id: g.id, name: g.name })),
		rights: rights.map((r) => ({ id: r.id, label: r.label, licenceCode: r.licenceCode })),
		display
	};
}

/** Read helpers for form actions. */
export function str(form: FormData, key: string): string {
	return String(form.get(key) ?? '').trim();
}
/** A trimmed form field, or null when empty. */
export function optStr(form: FormData, key: string): string | null {
	const v = str(form, key);
	return v ? v : null;
}
/** A whole number form field, or null when empty or not a number. */
export function optInt(form: FormData, key: string): number | null {
	const v = str(form, key);
	if (!v) return null;
	const n = Number(v);
	return Number.isInteger(n) ? n : null;
}
/** A number form field (commas allowed), or null when empty or not a number. */
export function optNum(form: FormData, key: string): number | null {
	const v = str(form, key).replace(/,/g, '');
	if (!v) return null;
	const n = Number(v);
	return Number.isFinite(n) ? n : null;
}
/** A YYYY-MM-DD form field, or null when empty or not a date. */
export function optDate(form: FormData, key: string): string | null {
	const v = str(form, key);
	return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
/** The ids from a form field (repeated or comma separated), as numbers. */
export function ids(form: FormData, key = 'ids'): number[] {
	return form
		.getAll(key)
		.flatMap((v) => String(v).split(','))
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);
}

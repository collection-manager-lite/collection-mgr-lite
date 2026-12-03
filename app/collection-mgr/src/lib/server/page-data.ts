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
export function optStr(form: FormData, key: string): string | null {
	const v = str(form, key);
	return v ? v : null;
}
export function optInt(form: FormData, key: string): number | null {
	const v = str(form, key);
	if (!v) return null;
	const n = Number(v);
	return Number.isInteger(n) ? n : null;
}
export function optNum(form: FormData, key: string): number | null {
	const v = str(form, key).replace(/,/g, '');
	if (!v) return null;
	const n = Number(v);
	return Number.isFinite(n) ? n : null;
}
export function optDate(form: FormData, key: string): string | null {
	const v = str(form, key);
	return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
export function ids(form: FormData, key = 'ids'): number[] {
	return form
		.getAll(key)
		.flatMap((v) => String(v).split(','))
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);
}

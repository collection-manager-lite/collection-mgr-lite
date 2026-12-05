/** Row selection for lists with bulk actions. */

/** Reactive set of selected row ids for lists with bulk actions. */
export class Selection {
	ids = $state<number[]>([]);

	has(id: number) {
		return this.ids.includes(id);
	}
	toggle(id: number, on: boolean) {
		this.ids = on ? [...new Set([...this.ids, id])] : this.ids.filter((x) => x !== id);
	}
	allOn(rowIds: number[]) {
		return rowIds.length > 0 && rowIds.every((id) => this.ids.includes(id));
	}
	someOn(rowIds: number[]) {
		return rowIds.some((id) => this.ids.includes(id)) && !this.allOn(rowIds);
	}
	setAll(rowIds: number[], on: boolean) {
		this.ids = on ? [...new Set([...this.ids, ...rowIds])] : this.ids.filter((x) => !rowIds.includes(x));
	}
	clear() {
		this.ids = [];
	}
	get count() {
		return this.ids.length;
	}
}

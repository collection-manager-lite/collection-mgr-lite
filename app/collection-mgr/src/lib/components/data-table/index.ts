/**
 * DataTable: the one table component every staff list uses (sort by heading, per column
 * filters, remembered views, browser or server paging). See docs/development.md, UI components.
 */

export { default as DataTable, compareValues } from './data-table.svelte';
export type { CellValue, DataColumn, ServerPage } from './types.ts';

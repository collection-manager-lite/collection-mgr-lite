/** Parse a help topic file: simple `key: value` front matter, then Markdown. */

export interface HelpTopic {
	id: string;
	title: string;
	summary: string;
	section: string;
	spectrum: string;
	standalone: boolean;
	order: number;
	body: string;
}

/** Split a help file into its front matter (title, section, order, standalone) and Markdown body. */
export function parseHelp(id: string, raw: string): HelpTopic {
	const meta: Record<string, string> = {};
	let body = raw;
	const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
	if (m) {
		for (const line of m[1].split(/\r?\n/)) {
			const i = line.indexOf(':');
			if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
		}
		body = raw.slice(m[0].length);
	}
	return {
		id,
		title: meta.title || id,
		summary: meta.summary || '',
		section: meta.section || 'Using the app',
		spectrum: meta.spectrum || '',
		standalone: meta.standalone === 'true',
		order: Number(meta.order || 100),
		body
	};
}

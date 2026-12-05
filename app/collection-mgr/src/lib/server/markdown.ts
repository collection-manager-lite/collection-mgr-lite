/**
 * Safe Markdown rendering for public output (stories in the open API).
 */

import { Marked } from 'marked';

/**
 * Markdown to HTML for public output (stories in the open API). Raw HTML in
 * the text is shown as text, never run, and links may only be web, mail or
 * site links. Matches the website's own rendering.
 */
const md = new Marked({ gfm: true, breaks: true });
md.use({
	renderer: {
		html({ text }) {
			return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		}
	}
});

/** Markdown to HTML with raw HTML escaped and only web, mail and site links kept; anything else becomes `#`. */
export function publicMarkdown(text: string | null | undefined): string {
	if (!text) return '';
	const html = md.parse(text, { async: false }) as string;
	return html.replace(/href="(?!https?:|mailto:|\/|#)[^"]*"/gi, 'href="#"');
}

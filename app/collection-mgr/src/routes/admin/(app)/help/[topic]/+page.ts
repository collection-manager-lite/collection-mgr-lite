/**
 * Help centre page for one topic, read from the bundled Markdown help files.
 */

import { getHelp } from '#lib/help.ts';
import { error } from '@sveltejs/kit';

export function load({ params }) {
	const topic = getHelp(params.topic);
	if (!topic) error(404, 'Help topic not found');
	return { topicId: topic.id };
}

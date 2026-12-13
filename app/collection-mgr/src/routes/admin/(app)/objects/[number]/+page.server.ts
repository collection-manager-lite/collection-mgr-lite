/**
 * The object record page and its tabs (Summary, Media, Stories, Attachments, Valuations,
 * Locations, History).
 *
 * Load reads the object, its parts, media, stories, attachments, valuations, moves, loan and
 * change history. The actions are grouped by tab: entry decisions, moves and visibility, media,
 * stories, attachments, valuations, exit, delete and restore, accession number changes (Admin
 * only) and stocktake Mark as found. Each action calls one server module function and turns its
 * rule error into a form message.
 */

import { markFound, stocktakeInfoFor, StocktakeRuleError } from '#lib/server/stocktake.ts';
import { addValuation, CatalogueRuleError, setValuationActive, valuationsFor, VALUATION_TYPES } from '#lib/server/catalogue.ts';
import {
	ACCEPT,
	MediaRuleError,
	mediaForObject,
	moveMedia,
	queueDerivatives,
	setMediaActive,
	setPrimary,
	updateMedia,
	uploadMedia
} from '#lib/server/media.ts';
import {
	changeAccessionNumber,
	clearDecision,
	decide,
	deleteObject,
	getObjectByNumber,
	moveObjects,
	objectChangeLog,
	ObjectRuleError,
	recentMoves,
	restoreObject,
	setVisibility,
	startReview
} from '#lib/server/objects.ts';
import { cancelExit, completeExit, reverseExit, startExit } from '#lib/server/exits.ts';
import { currentLoanFor, loansForObject } from '#lib/server/loans.ts';
import { addStory, moveStory, setStoryActive, storiesForObject, storyUserFieldsFromForm, StoryRuleError, updateStory, type StoryInput } from '#lib/server/stories.ts';
import {
	ATTACHMENT_ACCEPT,
	AttachmentRuleError,
	attachmentsForObject,
	queuePreview,
	setAttachmentActive,
	updateAttachment,
	uploadAttachments
} from '#lib/server/attachments.ts';
import { formContext, ids, optDate, optInt, optNum, optStr, str } from '#lib/server/page-data.ts';
import { db, schema } from '#lib/server/db.ts';
import { todayIn } from '#lib/format.ts';
import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { objectWebUrl } from '#lib/qr.ts';
import { publicNumbers, websiteLinkContext } from '#lib/server/web-links.ts';
import { userFieldsFor } from '#lib/server/user-fields.ts';

const TABS = ['summary', 'media', 'stories', 'attachments', 'location', 'history', 'valuations', 'parts'] as const;

export async function load({ params, url, locals }) {
	const rec = await getObjectByNumber(params.number);
	if (!rec) error(404, `There is no object numbered ${params.number}.`);
	const t = url.searchParams.get('tab');
	const tab = (TABS as readonly string[]).includes(t ?? '') ? (t as (typeof TABS)[number]) : 'summary';
	const id = rec.object.id;
	const retired = url.searchParams.get('retired') === '1';
	const [ctx, media, moves, valuations, changes, stories, attachments, links, onSite, loan, loans, stocktake, userFields, storyFields] = await Promise.all([
		formContext(['object_type', 'material', 'condition', 'restricted_reason', 'entry_reason', 'acquisition_method', 'exit_reason', 'hazard']),
		mediaForObject(id, retired && tab === 'media'),
		recentMoves({ objectId: id, limit: 100 }),
		valuationsFor(id),
		tab === 'history' ? objectChangeLog(id) : Promise.resolve([]),
		storiesForObject(id, retired && tab === 'stories'),
		attachmentsForObject(id, retired && tab === 'attachments'),
		websiteLinkContext(url.origin),
		publicNumbers([rec.object.objectNumber]),
		currentLoanFor(id),
		loansForObject(id),
		stocktakeInfoFor(id),
		userFieldsFor('object', locals.user?.role, true),
		userFieldsFor('story', locals.user?.role, true)
	]);
	return {
		...rec,
		...ctx,
		userFields,
		storyFields,
		tab,
		web: { url: objectWebUrl(links.base, rec.object.objectNumber), websiteOn: links.websiteOn, passesRule: onSite.has(rec.object.objectNumber) },
		media,
		loan,
		loans,
		stocktake,
		moves,
		valuations,
		changes,
		stories,
		attachments,
		accept: ACCEPT,
		attachmentAccept: ATTACHMENT_ACCEPT,
		valuationTypes: VALUATION_TYPES,
		today: todayIn(ctx.display.timeZone),
		showRetired: retired
	};
}

async function objectId(event: RequestEvent<{ number: string }>) {
	const [row] = await db().select({ id: schema.object.id }).from(schema.object).where(eq(schema.object.objectNumber, event.params.number));
	if (!row) error(404, 'Object not found.');
	return row.id;
}

async function run(fn: () => Promise<string | void>) {
	try {
		const ok = await fn();
		return { ok: ok || 'Saved.' };
	} catch (err) {
		if (
			err instanceof ObjectRuleError ||
			err instanceof MediaRuleError ||
			err instanceof CatalogueRuleError ||
			err instanceof StoryRuleError ||
			err instanceof AttachmentRuleError ||
			err instanceof StocktakeRuleError
		)
			return fail(400, { error: err.message });
		throw err;
	}
}

function adminOnly(event: RequestEvent) {
	if (event.locals.user?.role !== 'admin') error(403, 'Only an Admin can do this.');
}

/** Media actions are checked to belong to this object. */
async function mediaOf(event: RequestEvent<{ number: string }>, form: FormData) {
	const oid = await objectId(event);
	const mid = optInt(form, 'mediaId');
	const [row] = mid ? await db().select({ objectId: schema.media.objectId }).from(schema.media).where(eq(schema.media.id, mid)) : [];
	if (!row || row.objectId !== oid) error(404, 'Media not found.');
	return mid!;
}

/** Story and attachment actions are checked to belong to this object. */
async function childOf(event: RequestEvent<{ number: string }>, form: FormData, kind: 'story' | 'attachment') {
	const oid = await objectId(event);
	const field = kind === 'story' ? 'storyId' : 'attachmentId';
	const cid = optInt(form, field);
	const table = kind === 'story' ? schema.story : schema.attachment;
	const [row] = cid ? await db().select({ objectId: table.objectId }).from(table).where(eq(table.id, cid)) : [];
	if (!row || row.objectId !== oid) error(404, kind === 'story' ? 'Story not found.' : 'Attachment not found.');
	return cid!;
}

function visibilityOf(form: FormData) {
	const v = str(form, 'visibility');
	return v === 'public' || v === 'restricted' ? v : 'private';
}

function storyInput(form: FormData): StoryInput {
	return {
		title: str(form, 'title'),
		body: typeof form.get('body') === 'string' ? (form.get('body') as string) : '',
		storyteller: optStr(form, 'storyteller'),
		sourceNote: optStr(form, 'sourceNote'),
		featuredMediaId: optInt(form, 'featuredMediaId'),
		visibility: visibilityOf(form),
		restrictedReasonId: optInt(form, 'restrictedReasonId')
	};
}

export const actions = {
	markFound: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		return run(async () => {
			await markFound(id, optInt(form, 'locationId'), optStr(form, 'note'), e.locals.user!.id);
			return 'Marked as found. It is no longer Missing.';
		});
	},
	storySave: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		const sid = optInt(form, 'storyId') ? await childOf(e, form, 'story') : null;
		return run(async () => {
			const input = { ...storyInput(form), userFields: await storyUserFieldsFromForm(form, e.locals.user?.role) };
			if (sid) {
				await updateStory(sid, input, e.locals.user!.id);
				return 'Story saved.';
			}
			await addStory(id, input, e.locals.user!.id);
			return 'Story added.';
		});
	},
	storyMove: async (e) => {
		const form = await e.request.formData();
		const sid = await childOf(e, form, 'story');
		return run(async () => (await moveStory(sid, form.get('direction') === 'up' ? 'up' : 'down', e.locals.user!.id), 'Order changed.'));
	},
	storyRetire: async (e) => {
		const form = await e.request.formData();
		const sid = await childOf(e, form, 'story');
		return run(async () => (await setStoryActive(sid, false, e.locals.user!.id), 'Story retired. Turn on Show retired to see or restore it.'));
	},
	storyRestore: async (e) => {
		const form = await e.request.formData();
		const sid = await childOf(e, form, 'story');
		return run(async () => (await setStoryActive(sid, true, e.locals.user!.id), 'Story restored.'));
	},
	attachmentUpload: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		const files = form.getAll('files').filter((f): f is File => f instanceof File);
		return run(async () => {
			const created = await uploadAttachments(id, files, e.locals.user!.id);
			return `${created.length} document${created.length === 1 ? '' : 's'} attached.`;
		});
	},
	attachmentUpdate: async (e) => {
		const form = await e.request.formData();
		const aid = await childOf(e, form, 'attachment');
		return run(() =>
			updateAttachment(
				aid,
				{ title: str(form, 'title'), description: optStr(form, 'description'), visibility: visibilityOf(form), restrictedReasonId: optInt(form, 'restrictedReasonId') },
				e.locals.user!.id
			)
		);
	},
	attachmentRetire: async (e) => {
		const form = await e.request.formData();
		const aid = await childOf(e, form, 'attachment');
		return run(async () => (await setAttachmentActive(aid, false, e.locals.user!.id), 'Document retired. Turn on Show retired to see or restore it.'));
	},
	attachmentRestore: async (e) => {
		const form = await e.request.formData();
		const aid = await childOf(e, form, 'attachment');
		return run(async () => (await setAttachmentActive(aid, true, e.locals.user!.id), 'Document restored.'));
	},
	attachmentPreview: async (e) => {
		const form = await e.request.formData();
		const aid = await childOf(e, form, 'attachment');
		return run(async () => (await queuePreview(aid), 'Making the preview again.'));
	},
	startExit: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		return run(async () => {
			await startExit(
				[id],
				{
					reasonId: optInt(form, 'reasonId'),
					partyName: optStr(form, 'partyName'),
					exitDate: optDate(form, 'exitDate'),
					authorisedBy: optStr(form, 'authorisedBy'),
					note: optStr(form, 'note')
				},
				e.locals.user!.id
			);
			return 'Exit started. Press Complete exit once the object has left.';
		});
	},
	completeExit: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		return run(async () => (await completeExit([id], optDate(form, 'exitDate'), e.locals.user!.id), 'Exit completed. The record is kept, read only.'));
	},
	cancelExit: async (e) => {
		const id = await objectId(e);
		return run(async () => (await cancelExit(id, e.locals.user!.id), 'Exit cancelled.'));
	},
	reverseExit: async (e) => {
		adminOnly(e);
		const form = await e.request.formData();
		const id = await objectId(e);
		return run(async () => (await reverseExit(id, str(form, 'reason'), e.locals.user!.id), 'Exit reversed. The object is back in the collection.'));
	},
	review: async (e) => {
		const id = await objectId(e);
		return run(async () => ((await startReview([id], e.locals.user!.id)) ? 'Moved to Under review.' : 'Nothing changed.'));
	},
	approve: async (e) => {
		const id = await objectId(e);
		const form = await e.request.formData();
		return run(async () => (await decide([id], 'approved', optStr(form, 'note'), e.locals.user!.id), 'Approved. It now waits in Accessioning.'));
	},
	decline: async (e) => {
		const id = await objectId(e);
		const form = await e.request.formData();
		return run(async () => (await decide([id], 'declined', optStr(form, 'note'), e.locals.user!.id), 'Declined. Return it to its owner.'));
	},
	undoDecision: async (e) => {
		const id = await objectId(e);
		return run(async () => (await clearDecision(id, e.locals.user!.id), 'Decision undone.'));
	},
	move: async (e) => {
		const form = await e.request.formData();
		const to = optInt(form, 'locationId');
		if (!to) return fail(400, { error: 'Choose where to move it.' });
		const id = await objectId(e);
		return run(async () => {
			const n = await moveObjects(ids(form).length ? ids(form) : [id], to, optStr(form, 'reason'), form.get('includeParts') === 'on', e.locals.user!.id);
			return n ? `Moved ${n === 1 ? '' : `${n} objects`}`.trim() + '.' : 'It is already there.';
		});
	},
	visibility: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		const v = str(form, 'visibility');
		const vis = v === 'public' || v === 'restricted' ? v : 'private';
		return run(async () => (await setVisibility([id], vis, optInt(form, 'restrictedReasonId'), e.locals.user!.id), 'Visibility saved.'));
	},
	upload: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		const files = form.getAll('files').filter((f): f is File => f instanceof File);
		return run(async () => {
			const created = await uploadMedia(id, files, e.locals.user!.id);
			return `${created.length} file${created.length === 1 ? '' : 's'} added. Image sizes are being made in the background.`;
		});
	},
	mediaUpdate: async (e) => {
		const form = await e.request.formData();
		const mid = await mediaOf(e, form);
		const v = str(form, 'visibility');
		return run(() =>
			updateMedia(
				mid,
				{
					caption: optStr(form, 'caption'),
					altText: optStr(form, 'altText'),
					visibility: v === 'public' || v === 'restricted' ? v : 'private',
					restrictedReasonId: optInt(form, 'restrictedReasonId'),
					rightsId: optInt(form, 'rightsId')
				},
				e.locals.user!.id
			)
		);
	},
	mediaPrimary: async (e) => {
		const form = await e.request.formData();
		const mid = await mediaOf(e, form);
		return run(async () => (await setPrimary(mid, e.locals.user!.id), 'Primary image set.'));
	},
	mediaMove: async (e) => {
		const form = await e.request.formData();
		const mid = await mediaOf(e, form);
		return run(async () => (await moveMedia(mid, form.get('direction') === 'up' ? 'up' : 'down', e.locals.user!.id), 'Order changed.'));
	},
	mediaRetire: async (e) => {
		const form = await e.request.formData();
		const mid = await mediaOf(e, form);
		return run(async () => (await setMediaActive(mid, false, e.locals.user!.id), 'File retired. Turn on Show retired to see or restore it.'));
	},
	mediaRestore: async (e) => {
		const form = await e.request.formData();
		const mid = await mediaOf(e, form);
		return run(async () => (await setMediaActive(mid, true, e.locals.user!.id), 'File restored.'));
	},
	mediaRegenerate: async (e) => {
		const form = await e.request.formData();
		const mid = await mediaOf(e, form);
		return run(async () => (await queueDerivatives(mid), 'Making the sizes again.'));
	},
	valuationAdd: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		const t = str(form, 'type');
		const type = (['insurance', 'market', 'replacement', 'other'] as const).find((x) => x === t) ?? 'insurance';
		return run(async () => {
			await addValuation(
				id,
				{
					amount: optNum(form, 'amount') ?? NaN,
					currency: str(form, 'currency').toUpperCase(),
					valuedOn: optDate(form, 'valuedOn') ?? '',
					type,
					valuer: optStr(form, 'valuer'),
					notes: optStr(form, 'notes')
				},
				e.locals.user!.id
			);
			return 'Valuation added.';
		});
	},
	valuationRetire: async (e) => {
		const form = await e.request.formData();
		const id = await objectId(e);
		const vid = optInt(form, 'valuationId');
		const [row] = vid ? await db().select({ o: schema.valuation.objectId }).from(schema.valuation).where(eq(schema.valuation.id, vid)) : [];
		if (!row || row.o !== id) error(404, 'Valuation not found.');
		const active = form.get('active') === '1';
		return run(async () => (await setValuationActive(vid!, active, e.locals.user!.id), active ? 'Valuation restored.' : 'Valuation retired.'));
	},
	delete: async (e) => {
		adminOnly(e);
		const form = await e.request.formData();
		const id = await objectId(e);
		return run(async () => (await deleteObject(id, str(form, 'reason'), e.locals.user!.id), 'Object deleted. An Admin can restore it.'));
	},
	restore: async (e) => {
		adminOnly(e);
		const id = await objectId(e);
		return run(async () => (await restoreObject(id, e.locals.user!.id), 'Object restored.'));
	},
	accessionNumber: async (e) => {
		adminOnly(e);
		const form = await e.request.formData();
		const id = await objectId(e);
		return run(async () => (await changeAccessionNumber(id, str(form, 'accessionNumber'), str(form, 'reason'), e.locals.user!.id), 'Accession number changed.'));
	}
};

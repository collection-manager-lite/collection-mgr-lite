/**
 * User profiles: profile picture, job role and bio.
 *
 * Pictures are files on the media volume (avatars/<user>-<hash>.webp), never in
 * the database. sharp turns the upload the right way up, crops it to a square
 * of Settings, Media sizes, Profile pictures, and drops all metadata (GPS and
 * camera details). The user row keeps only the path.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { BIO_MAX, isOwnAvatarPath, JOB_ROLE_MAX } from '#lib/avatar.ts';
import { audit, diff } from './audit';
import { db, schema } from './db';
import { mediaPath } from './media';
import { getSetting } from './settings';
import { getUser, UserRuleError } from './users';

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif', 'image/tiff'];

export type ProfilePatch = {
	firstName?: string;
	lastName?: string;
	jobRole?: string;
	bio?: string;
	/** A new picture, or null to remove the current one; leave out to keep it. */
	avatar?: File | null;
};

function clean(text: string | undefined, max: number, label: string) {
	if (text === undefined) return undefined;
	const t = text.replace(/\r\n/g, '\n').trim();
	if (t.length > max) throw new UserRuleError(`${label} can be up to ${max} characters (this one has ${t.length}).`);
	return t || null;
}

/** Make the square profile picture and write it to the media volume. Returns its path. */
async function saveAvatar(userId: string, file: File): Promise<string> {
	const { avatar } = await getSetting('mediaSizes');
	if (file.type && !AVATAR_TYPES.includes(file.type)) throw new UserRuleError('Choose a photo or picture file, such as JPEG, PNG or WebP.');
	if (file.size > avatar.maxUploadMb * 1024 * 1024) throw new UserRuleError(`The picture must be smaller than ${avatar.maxUploadMb} MB.`);
	let data: Buffer;
	try {
		data = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 268_402_689 })
			.rotate()
			.resize({ width: avatar.size, height: avatar.size, fit: 'cover', position: 'attention' })
			.webp({ quality: 82 })
			.toBuffer();
	} catch {
		throw new UserRuleError('That file could not be read as a picture. Try a JPEG or PNG.');
	}
	const hash = createHash('sha256').update(data).digest('hex').slice(0, 12);
	const safeId = userId.replace(/[^A-Za-z0-9_-]/g, '');
	const rel = join('avatars', `${safeId}-${hash}.webp`);
	await mkdir(mediaPath('avatars'), { recursive: true });
	await writeFile(mediaPath(rel) + '.part', data);
	await rename(mediaPath(rel) + '.part', mediaPath(rel));
	return rel;
}

/** Save profile fields for one person. Callers check who may edit whom. */
export async function updateProfile(targetId: string, patch: ProfilePatch, actorId: string) {
	const target = await getUser(targetId);
	if (!target) throw new UserRuleError('User not found.');

	const firstName = patch.firstName === undefined ? target.firstName : patch.firstName.trim();
	const lastName = patch.lastName === undefined ? target.lastName : patch.lastName.trim();
	if (!firstName || !lastName) throw new UserRuleError('First and last name are both needed.');
	const jobRole = patch.jobRole === undefined ? target.jobRole : clean(patch.jobRole, JOB_ROLE_MAX, 'Job role');
	const bio = patch.bio === undefined ? target.bio : clean(patch.bio, BIO_MAX, 'Bio');

	let image = target.image;
	if (patch.avatar instanceof File) image = await saveAvatar(target.id, patch.avatar);
	else if (patch.avatar === null) image = null;

	const before = { firstName: target.firstName, lastName: target.lastName, jobRole: target.jobRole, bio: target.bio, picture: target.image ? 'set' : null };
	const after = { firstName, lastName, jobRole, bio, picture: image ? 'set' : null };
	const changes = diff(before, after);
	if (image !== target.image && target.image && image) changes.picture = { before: 'set', after: 'replaced' };
	if (!Object.keys(changes).length) return target;

	await db()
		.update(schema.user)
		.set({ firstName, lastName, name: `${firstName} ${lastName}`, jobRole, bio, image, updatedAt: new Date() })
		.where(eq(schema.user.id, targetId));
	await audit({ userId: actorId, table: 'user', recordId: targetId, action: 'update', changes, note: 'Profile' });
	// A replaced or removed picture is a personal photo, not a collection record, so its file goes.
	if (target.image && target.image !== image && isOwnAvatarPath(target.id, target.image)) await rm(mediaPath(target.image), { force: true }).catch(() => {});
	return { ...target, firstName, lastName, jobRole, bio, image };
}

/** Read a person's profile picture file for the avatar route. */
export async function readAvatar(userId: string, rel: string) {
	if (!isOwnAvatarPath(userId, rel)) throw new Error('Bad path');
	return readFile(mediaPath(rel));
}

/** Read the profile fields from a submitted form (Profile page and Admin, Users). */
export function profileFromForm(form: FormData, opts: { names: boolean }): ProfilePatch {
	const patch: ProfilePatch = {
		jobRole: String(form.get('jobRole') ?? ''),
		bio: String(form.get('bio') ?? '')
	};
	if (opts.names) {
		patch.firstName = String(form.get('firstName') ?? '');
		patch.lastName = String(form.get('lastName') ?? '');
	}
	const file = form.get('avatar');
	if (file instanceof File && file.size > 0) patch.avatar = file;
	else if (form.get('removeAvatar') === 'on') patch.avatar = null;
	return patch;
}

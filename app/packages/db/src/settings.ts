/**
 * Settings registry: every Admin configurable default lives here.
 *
 * Rule (from the design plan): nothing a user might want to change is hard
 * coded. Code reads settings through getSettings(); the values below are only
 * starting values used until an Admin saves the group in Settings.
 *
 * Each group is stored as one JSON row in the `setting` table. Saved values
 * are merged over these defaults, so adding a new field later needs no
 * migration.
 */

export type Visibility = 'public' | 'private' | 'restricted';

export interface BrandingSettings {
	orgName: string;
	/** App name shown in the browser tab, after each page's name. */
	appName: string;
	/** Short text shown in the logo square when no logo is uploaded. */
	initials: string;
	headerColour: string;
	accentColour: string;
	/** Use the same header colour on the public website. */
	websiteUsesHeaderColour: boolean;
	websiteHeaderColour: string;
	footerText: string;
	/** Paths under /data/media/branding, set when a logo is uploaded. */
	logoLight: string | null;
	logoDark: string | null;
}

export interface RegionalSettings {
	units: 'metric' | 'imperial';
	dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'D MMM YYYY';
	timeZone: string;
	/** First day of the week in date pickers: 0 Sunday, 1 Monday, 6 Saturday. */
	weekStart: 0 | 1 | 6;
	currency: string;
	uploadLimitMb: number;
}

export interface NumberingSettings {
	objectPrefix: string;
	objectDigits: number;
	/** Receipt numbers for Object entry, for example R-000042. */
	receiptPrefix: string;
	receiptDigits: number;
	accessionFormat: 'year.acquisition.item';
	/** Loan numbers, for example LO-000001 (loans out) and LI-000001 (loans in). */
	loanOutPrefix: string;
	loanInPrefix: string;
	loanDigits: number;
	/** Stocktake numbers, for example ST-000001. */
	stocktakePrefix: string;
	stocktakeDigits: number;
}

export interface FeatureSettings {
	publicWebsite: boolean;
	autoPublish: 'off' | 'nightly' | 'after-changes';
	autoPublishDelayMinutes: number;
	/** Hour of the day (0 to 23, in the Regional time zone) for nightly auto publish. */
	autoPublishHour: number;
	openApi: boolean;
	/** The staff roster (Roster, Messages, roster emails and calendar links). Off at install. */
	staffRoster: boolean;
	/** In-app messages to the roster managers' inbox. Off at install; works with the roster on or off. */
	messages: boolean;
	builtSiteDownload: boolean;
	emailReminders: boolean;
	/** Day of the week for the reminder email (0 Sunday to 6 Saturday, Regional time zone). */
	reminderDay: number;
	/** Hour of the day (0 to 23) for the reminder email. */
	reminderHour: number;
}

export interface EmailSettings {
	host: string;
	port: number;
	security: 'starttls' | 'ssl' | 'none';
	username: string;
	/** AES-GCM encrypted; never sent to the browser. */
	passwordEncrypted: string | null;
	fromName: string;
	fromAddress: string;
	lastTestAt: string | null;
	lastTestOk: boolean | null;
	lastTestError: string | null;
}

export interface MediaSizeSettings {
	thumb: { longEdge: number; format: 'webp' | 'jpeg' | 'avif' };
	medium: { longEdge: number; format: 'webp' | 'jpeg' | 'avif' };
	large: { longEdge: number; format: 'webp' | 'jpeg' | 'avif' };
	stripGps: boolean;
	allowPublicOriginal: boolean;
	/** How many images are made into sizes at the same time (1 to 8). More is faster on servers with more processors. */
	workers: number;
	/** Profile pictures: cropped to a square of this many pixels, and the largest upload accepted. */
	avatar: { size: number; maxUploadMb: number };
}

export interface RecordDefaults {
	defaultVisibility: Visibility;
	/** Days before an entry in Object entry is flagged as waiting too long. */
	waitingDays: number;
	/** Location new objects go to. Set by the first migration ("Intake"). */
	intakeLocationId: number | null;
	/** Years after which an object's latest valuation is flagged as out of date. */
	valuationYears: number;
	/** Rows per page in tables until a person picks their own. One of 10, 25, 50 or 100. */
	pageSize: number;
	/** Seconds the dashboard counts and open API totals are reused before being counted again (0 = every time). */
	countCacheSeconds: number;
}

export interface CustomField {
	/** Empty label means the field is hidden everywhere. */
	label: string;
	showOnWebsite: boolean;
	hint: string;
}

export interface CustomFieldSettings {
	text1: CustomField;
	text2: CustomField;
	text3: CustomField;
	date1: CustomField;
	date2: CustomField;
}

export interface LicensingSettings {
	/** Rights statement given to new media. */
	defaultMediaRightsId: number | null;
	/** Licence for object descriptions on the website. */
	objectTextRightsId: number | null;
	/**
	 * Where people can get the source code of the version this site runs. The
	 * AGPL asks anyone who runs a modified version as a service to offer its
	 * source, so a changed install should point this at its own copy.
	 */
	sourceCodeUrl: string;
}

/** Public website content and layout, written into the Astro config at each build. */
export interface WebsiteSettings {
	/** Full public address of the website, used for share links and search engines. */
	siteUrl: string;
	/** Short line under the organisation name on the home page. */
	tagline: string;
	/** Welcome text on the home page (Markdown). */
	introText: string;
	aboutTitle: string;
	/** About page text (Markdown). */
	aboutText: string;
	/** How many objects with images the home page features. */
	featuredCount: number;
	/** How many objects each page of the website's Objects list and collection pages shows. */
	objectsPerPage: number;
	gridDensity: 'comfortable' | 'compact' | 'table';
	imagePosition: 'left' | 'top';
	/** Show "On display at" for objects in public display locations. */
	showDisplayLocation: boolean;
}

/** Which website build is live. Kept by the app, not edited by people. */
export interface SiteState {
	currentBuildId: number | null;
	previousBuildId: number | null;
	lastPublishedAt: string | null;
}

/** Open API limits and keys (the API itself is switched on in Features). */
export interface ApiSettings {
	/** When on, every request needs a key made in Settings, Open API. */
	requireKey: boolean;
	/** Requests per minute from one address without a key. */
	perMinute: number;
	/** Requests per minute for each key. */
	keyPerMinute: number;
}

/** Nightly database backups into the backups folder (/data/backups). */
export interface BackupSettings {
	nightly: boolean;
	/** Hour of the day (0 to 23, in the Regional time zone) for the nightly backup. */
	hour: number;
	/** Nightly backups older than this many days are removed. */
	keepDays: number;
}

/** A label sheet's layout, in millimetres from the top left corner of the page. */
export interface LabelSheetSpec {
	name: string;
	page: 'A4' | 'Letter';
	across: number;
	down: number;
	width: number;
	height: number;
	top: number;
	left: number;
	/** Distance from the left edge of one label to the left edge of the next. */
	hPitch: number;
	/** Distance from the top of one label to the top of the next. */
	vPitch: number;
}

/** Barcode labels printed for objects. */
export interface LabelSettings {
	/** Sheet chosen when the label page opens (an id from the label sheet list, or "custom"). */
	defaultSheet: string;
	/** Sheets staff can pick from. */
	enabledSheets: string[];
	/** One sheet an Admin can describe, for brands or sizes not in the list. Blank name means not used. */
	custom: LabelSheetSpec;
	showTitle: boolean;
	showAccessionNumber: boolean;
	/** QR code linking to the object's page on the public website, beside the barcode. */
	showQrCode: boolean;
	/** Moves everything on the page right (x) and down (y), in mm, for printers that print slightly off. */
	nudgeX: number;
	nudgeY: number;
}

/** Loans in and out (Settings, Loans). */
export interface LoanSettings {
	/** The system On loan location loaned out objects move to. Set by migration 0008. */
	onLoanLocationId: number | null;
	/** A loan is flagged Due soon this many days before its due back date. */
	dueSoonDays: number;
	/** List loans due soon or overdue in the weekly reminder email. */
	includeInReminder: boolean;
	/** Starting credit line for a new loan in. {lender} becomes the lender's name. */
	creditLineTemplate: string;
	/** Heading of the printed loan agreement. */
	agreementTitle: string;
	/** Standard terms printed on every loan agreement (Markdown). */
	agreementTerms: string;
}

/** Stocktake (Settings, Stocktake). */
export interface StocktakeSettings {
	/** Starting value of "Include sub-locations" when a stocktake is started. */
	includeSublocations: boolean;
	/** Recording an assembly also records its parts that are on the list. */
	partsWithWhole: boolean;
	/** Mark expected objects that were not found as Missing when the stocktake finishes. */
	markMissing: boolean;
	/** A condition picked during the stocktake updates the object's condition when it finishes. */
	updateCondition: boolean;
	/** How often open stocktake pages fetch everyone's progress, in seconds. */
	refreshSeconds: number;
	/** Beep and vibrate on the phone scan page after each scan. */
	beep: boolean;
	vibrate: boolean;
	/** Phones delete their copy of a stocktake (list and sent scans) this many days after it closes. */
	phoneKeepDays: number;
	/** The scan page warns when scans have waited on the phone longer than this many hours. */
	waitingWarnHours: number;
	/** The scan page warns when the phone's clock differs from the server's by more than this many minutes. */
	clockWarnMinutes: number;
}

/** Staff roster (Settings, Roster). */
export interface RosterSettings {
	/** Repeating entries are created this many weeks ahead. */
	weeksAhead: number;
	/** Week and Day views show these hours (0 to 24) unless an entry falls outside them. */
	dayStartHour: number;
	dayEndHour: number;
	/** Starting email notice choice for people who have not picked one in Profile. */
	defaultNotify: 'off' | 'immediate' | 'daily' | 'weekly';
	/** Starting choice for the day before reminder. */
	defaultReminder: boolean;
	/** Hour (0 to 23, Regional time zone) for daily and weekly summaries. */
	digestHour: number;
	/** Day (0 Sunday to 6 Saturday) for weekly summaries. */
	digestDay: number;
	/** Hour (0 to 23) the day before reminders go out. */
	reminderHour: number;
	/** People can make a private calendar feed link for Google, Apple or Outlook calendars. */
	calendarFeeds: boolean;
}

/** Sign in limits (Settings, Sign in security). Security review M1, the Team, 5 December 2026. */
export interface SecuritySettings {
	/** Codes one email address can ask for in each window. */
	codesPerEmail: number;
	/** Codes one device address can ask for in each window, across all email addresses. */
	codesPerAddress: number;
	/** Length of the window, in minutes. */
	windowMinutes: number;
	/** Wrong codes in a row before the email address is locked. */
	wrongCodesBeforeLock: number;
	/** How long a lock lasts, in minutes. */
	lockMinutes: number;
	/** Wrong setup codes before the setup wizard pauses for a minute. */
	setupCodeAttempts: number;
}

export interface SystemSettings {
	setupComplete: boolean;
	setupCompletedAt: string | null;
}

export interface SettingsMap {
	branding: BrandingSettings;
	regional: RegionalSettings;
	numbering: NumberingSettings;
	features: FeatureSettings;
	email: EmailSettings;
	mediaSizes: MediaSizeSettings;
	records: RecordDefaults;
	customFields: CustomFieldSettings;
	licensing: LicensingSettings;
	system: SystemSettings;
	website: WebsiteSettings;
	site: SiteState;
	backups: BackupSettings;
	api: ApiSettings;
	labels: LabelSettings;
	loans: LoanSettings;
	stocktake: StocktakeSettings;
	roster: RosterSettings;
	security: SecuritySettings;
}

export type SettingsKey = keyof SettingsMap;

export const settingDefaults: SettingsMap = {
	branding: {
		orgName: 'My Collection',
		appName: 'Collection Mgr - Lite',
		initials: 'MC',
		headerColour: '#1E4D5C',
		accentColour: '#1D6A85',
		websiteUsesHeaderColour: true,
		websiteHeaderColour: '#1E4D5C',
		footerText: '',
		logoLight: null,
		logoDark: null
	},
	regional: {
		units: 'metric',
		dateFormat: 'YYYY-MM-DD',
		timeZone: 'Australia/Sydney',
		weekStart: 1,
		currency: 'AUD',
		uploadLimitMb: 100
	},
	numbering: {
		objectPrefix: 'OBJ-',
		objectDigits: 6,
		receiptPrefix: 'R-',
		receiptDigits: 6,
		accessionFormat: 'year.acquisition.item',
		loanOutPrefix: 'LO-',
		loanInPrefix: 'LI-',
		loanDigits: 6,
		stocktakePrefix: 'ST-',
		stocktakeDigits: 6
	},
	features: {
		publicWebsite: false,
		autoPublish: 'off',
		autoPublishDelayMinutes: 30,
		autoPublishHour: 2,
		openApi: false,
		staffRoster: false,
		messages: false,
		builtSiteDownload: false,
		emailReminders: true,
		reminderDay: 1,
		reminderHour: 8
	},
	email: {
		host: '',
		port: 587,
		security: 'starttls',
		username: '',
		passwordEncrypted: null,
		fromName: '',
		fromAddress: '',
		lastTestAt: null,
		lastTestOk: null,
		lastTestError: null
	},
	mediaSizes: {
		thumb: { longEdge: 200, format: 'webp' },
		medium: { longEdge: 800, format: 'webp' },
		large: { longEdge: 2000, format: 'webp' },
		stripGps: true,
		allowPublicOriginal: false,
		workers: 1,
		avatar: { size: 256, maxUploadMb: 10 }
	},
	records: {
		defaultVisibility: 'private',
		waitingDays: 30,
		intakeLocationId: null,
		valuationYears: 5,
		pageSize: 25,
		countCacheSeconds: 60
	},
	customFields: {
		text1: { label: '', showOnWebsite: false, hint: '' },
		text2: { label: '', showOnWebsite: false, hint: '' },
		text3: { label: '', showOnWebsite: false, hint: '' },
		date1: { label: '', showOnWebsite: false, hint: '' },
		date2: { label: '', showOnWebsite: false, hint: '' }
	},
	licensing: {
		defaultMediaRightsId: null,
		objectTextRightsId: null,
		sourceCodeUrl: 'https://github.com/kevinJread/collection-mgr-lite'
	},
	system: {
		setupComplete: false,
		setupCompletedAt: null
	},
	website: {
		siteUrl: '',
		tagline: '',
		introText: 'Explore objects from our collection.',
		aboutTitle: 'About',
		aboutText: '',
		featuredCount: 8,
		objectsPerPage: 48,
		gridDensity: 'comfortable',
		imagePosition: 'left',
		showDisplayLocation: true
	},
	site: {
		currentBuildId: null,
		previousBuildId: null,
		lastPublishedAt: null
	},
	backups: {
		nightly: true,
		hour: 1,
		keepDays: 14
	},
	api: {
		requireKey: false,
		perMinute: 60,
		keyPerMinute: 600
	},
	labels: {
		defaultSheet: 'L7160',
		enabledSheets: ['L7160', 'L7159', 'L7161', 'L7163', 'L7651', 'L7656', '5160', '5163'],
		custom: { name: '', page: 'A4', across: 3, down: 7, width: 63.5, height: 38.1, top: 15.15, left: 7.25, hPitch: 66, vPitch: 38.1 },
		showTitle: true,
		showAccessionNumber: true,
		showQrCode: true,
		nudgeX: 0,
		nudgeY: 0
	},
	loans: {
		onLoanLocationId: null,
		dueSoonDays: 30,
		includeInReminder: true,
		creditLineTemplate: 'Lent by {lender}',
		agreementTitle: 'Loan agreement',
		agreementTerms: [
			'1. The borrower will care for the objects with at least the same care it gives its own collection, and will not clean, repair, alter or reframe them without written permission from the lender.',
			'2. The objects stay at the venue named above for the whole loan and are not lent on to anyone else.',
			'3. The borrower will tell the lender straight away about any damage or loss, and keep the objects insured for the value shown, from the day they leave the lender until the day they are back.',
			'4. Objects may be photographed for condition, record and publicity purposes only, unless the lender agrees otherwise in writing.',
			'5. The borrower will credit the lender in labels and publications using the credit line given.',
			'6. Either party may end the loan early by writing to the other. The objects are returned on or before the due back date.'
		].join('\n')
	},
	stocktake: {
		includeSublocations: true,
		partsWithWhole: true,
		markMissing: true,
		updateCondition: true,
		refreshSeconds: 15,
		beep: true,
		vibrate: true,
		phoneKeepDays: 30,
		waitingWarnHours: 24,
		clockWarnMinutes: 2
	},
	roster: {
		weeksAhead: 12,
		dayStartHour: 7,
		dayEndHour: 19,
		defaultNotify: 'off',
		defaultReminder: false,
		digestHour: 7,
		digestDay: 1,
		reminderHour: 17,
		calendarFeeds: true
	},
	security: {
		codesPerEmail: 5,
		codesPerAddress: 20,
		windowMinutes: 15,
		wrongCodesBeforeLock: 10,
		lockMinutes: 60,
		setupCodeAttempts: 5
	}
};

export const settingKeys = Object.keys(settingDefaults) as SettingsKey[];

/** Merge a stored value over the defaults for its group (one level deep, plus nested objects). */
export function mergeSetting<K extends SettingsKey>(key: K, stored: unknown): SettingsMap[K] {
	const base = settingDefaults[key];
	if (!stored || typeof stored !== 'object') return structuredClone(base);
	const out = structuredClone(base) as unknown as Record<string, unknown>;
	for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
		if (!(k in out)) continue; // drop unknown keys from old versions
		const def = out[k];
		if (def && typeof def === 'object' && !Array.isArray(def) && v && typeof v === 'object') {
			out[k] = { ...(def as object), ...(v as object) };
		} else {
			out[k] = v;
		}
	}
	return out as unknown as SettingsMap[K];
}

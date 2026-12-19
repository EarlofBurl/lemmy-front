/**
 * saveUserSettings tests: Lemmy SaveUserSettings form -> alpha
 * PUT /user/save_user_settings body mapping, intentional omissions
 * (show_read_posts, Lemmy-only fields), nullable fields, default sort
 * normalization, adapter SuccessResponse, capabilities exactness, and the
 * AlphaPerson.banner / mapMyUser email_unread mappings.
 *
 * Contract sources: alpha 1.9 OpenAPI spec (UserSaveSettingsRequest /
 * UserSaveSettingsResponse) and the official endpoint source
 * (/tmp/pyfedi-alpha-user.py, put_user_save_user_settings). No live calls.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SaveUserSettings } from 'lemmy-js-client';
import { buildAlphaSaveUserSettingsBody, mapPerson, normalizeDefaultSortType, PiefedClient } from './client';
import { buildSupportedMethods, createPiefedLemmyHttp } from './lemmy-adapter';
import { ALPHA_DEFAULT_SORTS, PIEFED_SUPPORTED_METHODS } from './capabilities';

const alphaPerson = {
	id: 42,
	user_name: 'alice',
	title: 'Alice A.',
	avatar: 'https://piefed.social/pictrs/avatar.png',
	banned: false,
	bot: false,
	deleted: false,
	published: '2026-01-01T00:00:00Z',
	actor_id: 'https://piefed.social/u/alice',
	local: true,
	instance_id: 1
};

/** every SortType lemmy-js-client 0.19.6 accepts */
const LEMMY_SORTS = [
	'Active',
	'Hot',
	'New',
	'Old',
	'TopDay',
	'TopWeek',
	'TopMonth',
	'TopYear',
	'TopAll',
	'MostComments',
	'NewComments',
	'TopHour',
	'TopSixHour',
	'TopTwelveHour',
	'TopThreeMonths',
	'TopSixMonths',
	'TopNineMonths',
	'Controversial',
	'Scaled'
];

function mockJson(body: unknown, status = 200) {
	const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('buildAlphaSaveUserSettingsBody field mapping', () => {
	it('maps only the supported fields with their alpha names', () => {
		const fullForm: SaveUserSettings = {
			show_nsfw: true,
			blur_nsfw: true,
			auto_expand: true,
			theme: 'dark',
			default_sort_type: 'TopDay',
			default_listing_type: 'All',
			interface_language: 'de',
			avatar: 'https://img.example/a.png',
			banner: 'https://img.example/b.png',
			display_name: 'Alice',
			email: 'alice@example.com',
			bio: 'hello',
			matrix_user_id: '@alice:example.com',
			show_avatars: true,
			send_notifications_to_email: true,
			bot_account: false,
			show_bot_accounts: false,
			show_read_posts: false,
			discussion_languages: [1, 2],
			open_links_in_new_tab: true,
			infinite_scroll_enabled: true,
			post_listing_mode: 'Card',
			enable_keyboard_navigation: true,
			enable_animated_images: true,
			collapse_bot_comments: false,
			show_scores: true,
			show_upvotes: true,
			show_downvotes: true,
			show_upvote_percentage: false
		};
		// exact body: proves banner->cover, bot_account->bot,
		// show_bot_accounts->bot_visibility, send_notifications_to_email->email_unread
		// and that nothing else is emitted
		expect(buildAlphaSaveUserSettingsBody(fullForm)).toEqual({
			display_name: 'Alice',
			bio: 'hello',
			matrix_user_id: '@alice:example.com',
			avatar: 'https://img.example/a.png',
			cover: 'https://img.example/b.png',
			bot: false,
			bot_visibility: 'Hide',
			email_unread: true,
			show_nsfw: true,
			nsfw_visibility: 'Blur',
			default_sort_type: 'Top'
		});
	});

	it('maps empty display_name/matrix_user_id/avatar/banner strings to null (removal)', () => {
		const body = buildAlphaSaveUserSettingsBody({
			display_name: '',
			matrix_user_id: '',
			avatar: '',
			banner: ''
		});
		expect(body.display_name).toBeNull();
		expect(body.matrix_user_id).toBeNull();
		expect(body.avatar).toBeNull();
		expect(body.cover).toBeNull();
	});

	it('keeps an empty bio as an empty string (it clears the bio)', () => {
		const body = buildAlphaSaveUserSettingsBody({ bio: '' });
		expect('bio' in body).toBe(true);
		expect(body.bio).toBe('');
	});

	it('omits undefined fields entirely', () => {
		expect(Object.keys(buildAlphaSaveUserSettingsBody({}))).toHaveLength(0);
		const body = buildAlphaSaveUserSettingsBody({ bio: 'x' });
		expect('display_name' in body).toBe(false);
		expect('matrix_user_id' in body).toBe(false);
		expect('avatar' in body).toBe(false);
		expect('cover' in body).toBe(false);
		expect('bot' in body).toBe(false);
		expect('default_sort_type' in body).toBe(false);
	});

	it('maps show_bot_accounts to bot_visibility Show/Hide and bot_account to bot', () => {
		expect(buildAlphaSaveUserSettingsBody({ show_bot_accounts: true }).bot_visibility).toBe('Show');
		expect(buildAlphaSaveUserSettingsBody({ show_bot_accounts: false }).bot_visibility).toBe('Hide');
		expect(buildAlphaSaveUserSettingsBody({ bot_account: true }).bot).toBe(true);
		expect(buildAlphaSaveUserSettingsBody({ bot_account: false }).bot).toBe(false);
	});

	it('maps send_notifications_to_email to email_unread', () => {
		expect(buildAlphaSaveUserSettingsBody({ send_notifications_to_email: true }).email_unread).toBe(true);
		expect(buildAlphaSaveUserSettingsBody({ send_notifications_to_email: false }).email_unread).toBe(false);
	});

	it('never lets nsfw_visibility override an explicit show_nsfw=false', () => {
		// alpha: nsfw_visibility overrides show_nsfw server-side, so with
		// show_nsfw=false the visibility must be omitted (server fallback hides)
		const hide = buildAlphaSaveUserSettingsBody({ show_nsfw: false, blur_nsfw: false });
		expect(hide.show_nsfw).toBe(false);
		expect('nsfw_visibility' in hide).toBe(false);
		const hideBlur = buildAlphaSaveUserSettingsBody({ show_nsfw: false, blur_nsfw: true });
		expect('nsfw_visibility' in hideBlur).toBe(false);
		expect(buildAlphaSaveUserSettingsBody({ show_nsfw: true, blur_nsfw: true }).nsfw_visibility).toBe('Blur');
		expect(buildAlphaSaveUserSettingsBody({ show_nsfw: true, blur_nsfw: false }).nsfw_visibility).toBe('Show');
		expect(buildAlphaSaveUserSettingsBody({ blur_nsfw: true }).nsfw_visibility).toBe('Blur');
		expect(buildAlphaSaveUserSettingsBody({ show_nsfw: true }).show_nsfw).toBe(true);
	});
});

describe('show_read_posts and unsupported-field omission', () => {
	it('omits show_read_posts even when the Lemmy form contains it', () => {
		// the app implements hide-read as a local feed-only filter; the alpha
		// flag would hide read posts globally on the server
		expect('show_read_posts' in buildAlphaSaveUserSettingsBody({ show_read_posts: true })).toBe(false);
		expect('show_read_posts' in buildAlphaSaveUserSettingsBody({ show_read_posts: false })).toBe(false);
	});

	it('omits Lemmy-only fields: email, default_listing_type, discussion_languages, show_avatars, show_scores', () => {
		const body = buildAlphaSaveUserSettingsBody({
			email: 'alice@example.com',
			default_listing_type: 'Subscribed',
			discussion_languages: [1, 2, 3],
			show_avatars: false,
			show_scores: false,
			theme: 'dark',
			interface_language: 'de',
			auto_expand: true
		});
		expect(Object.keys(body)).toHaveLength(0);
		expect('email' in body).toBe(false);
		expect('default_listing_type' in body).toBe(false);
		expect('discussion_languages' in body).toBe(false);
		expect('show_avatars' in body).toBe(false);
		expect('show_scores' in body).toBe(false);
	});
});

describe('default sort normalization', () => {
	it('passes alpha-supported values through (Scaled is supported here)', () => {
		for (const sort of ALPHA_DEFAULT_SORTS) {
			expect(normalizeDefaultSortType(sort)).toBe(sort);
		}
	});

	it('collapses unsupported Top* to Top and other unsupported values to Hot', () => {
		expect(normalizeDefaultSortType('TopDay')).toBe('Top');
		expect(normalizeDefaultSortType('TopWeek')).toBe('Top');
		expect(normalizeDefaultSortType('TopAll')).toBe('Top');
		expect(normalizeDefaultSortType('TopNineMonths')).toBe('Top');
		expect(normalizeDefaultSortType('MostComments')).toBe('Hot');
		expect(normalizeDefaultSortType('NewComments')).toBe('Hot');
		expect(normalizeDefaultSortType('Controversial')).toBe('Hot');
		expect(normalizeDefaultSortType(undefined)).toBeUndefined();
		expect(normalizeDefaultSortType('')).toBeUndefined();
	});

	it('normalizes every Lemmy SortType into ALPHA_DEFAULT_SORTS', () => {
		for (const sort of LEMMY_SORTS) {
			const normalized = normalizeDefaultSortType(sort);
			expect(normalized, sort).toBeDefined();
			expect(ALPHA_DEFAULT_SORTS, sort).toContain(normalized);
		}
	});

	it('emits the normalized sort in the body and omits it when unset', () => {
		expect(buildAlphaSaveUserSettingsBody({ default_sort_type: 'TopMonth' }).default_sort_type).toBe('Top');
		expect(buildAlphaSaveUserSettingsBody({ default_sort_type: 'Scaled' }).default_sort_type).toBe('Scaled');
		expect('default_sort_type' in buildAlphaSaveUserSettingsBody({})).toBe(false);
	});
});

describe('saveUserSettings route/verb/body', () => {
	it('client PUTs the mapped body to /user/save_user_settings', async () => {
		const fetchMock = mockJson({ my_user: { local_user_view: {} } });
		const client = new PiefedClient('https://piefed.example');
		const res = await client.saveUserSettings({
			display_name: 'Alice',
			banner: 'https://img.example/b.png',
			show_read_posts: false,
			default_sort_type: 'TopWeek'
		});
		expect(res.my_user).toBeDefined();
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/user/save_user_settings');
		expect(init.method).toBe('PUT');
		const sent = JSON.parse(init.body);
		expect(sent.display_name).toBe('Alice');
		expect(sent.cover).toBe('https://img.example/b.png');
		expect(sent.default_sort_type).toBe('Top');
		expect('show_read_posts' in sent).toBe(false);
		expect('banner' in sent).toBe(false); // sent as cover, not banner
	});

	it('adapter resolves with the Lemmy SuccessResponse and omits unsupported fields on the wire', async () => {
		const fetchMock = mockJson({ my_user: {} });
		const client = createPiefedLemmyHttp('https://piefed.example');
		const res = await client.saveUserSettings({
			bio: 'hi',
			show_read_posts: false,
			email: 'alice@example.com',
			show_scores: false,
			discussion_languages: [1]
		});
		expect(res).toEqual({ success: true });
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('https://piefed.example/api/alpha/user/save_user_settings');
		expect(init.method).toBe('PUT');
		const sent = JSON.parse(init.body);
		expect(sent).toEqual({ bio: 'hi' });
		expect('show_read_posts' in sent).toBe(false);
		expect('email' in sent).toBe(false);
		expect('show_scores' in sent).toBe(false);
		expect('discussion_languages' in sent).toBe(false);
	});
});

describe('capabilities exactness', () => {
	it('lists saveUserSettings and matches the runtime supported keys exactly', () => {
		expect(PIEFED_SUPPORTED_METHODS).toContain('saveUserSettings');
		const supported = buildSupportedMethods(new PiefedClient('https://piefed.example'));
		expect(Object.keys(supported).sort()).toEqual([...PIEFED_SUPPORTED_METHODS].sort());
		expect(typeof supported.saveUserSettings).toBe('function');
	});
});

describe('AlphaPerson.banner mapping', () => {
	it('mapPerson maps alpha banner to Lemmy Person.banner', () => {
		const withBanner = mapPerson({ ...alphaPerson, banner: 'https://img.example/banner.png' });
		expect(withBanner.banner).toBe('https://img.example/banner.png');
		expect(mapPerson(alphaPerson).banner).toBeUndefined();
	});
});

describe('mapMyUser email_unread mapping', () => {
	function siteResponseWithLocalUser(localUser: Record<string, unknown>) {
		return {
			admins: [],
			site: { actor_id: 'https://piefed.example', name: 'Test Site' },
			version: '1.9',
			my_user: {
				local_user_view: {
					local_user: { id: 1, person_id: 42, ...localUser },
					person: alphaPerson,
					counts: { post_count: 1, comment_count: 2 }
				},
				follows: [],
				moderates: [],
				community_blocks: [],
				instance_blocks: [],
				person_blocks: [],
				discussion_languages: []
			}
		};
	}

	async function saveNotificationsFlag(localUser: Record<string, unknown>) {
		mockJson(siteResponseWithLocalUser(localUser));
		const client = createPiefedLemmyHttp('https://piefed.example');
		const site = await client.getSite();
		return site.my_user?.local_user_view.local_user.send_notifications_to_email;
	}

	it('reads send_notifications_to_email from alpha email_unread', async () => {
		expect(await saveNotificationsFlag({ email_unread: true })).toBe(true);
		expect(await saveNotificationsFlag({ email_unread: false })).toBe(false);
	});

	it('prefers email_unread over the legacy field', async () => {
		expect(await saveNotificationsFlag({ email_unread: false, send_notifications_to_email: true })).toBe(false);
	});

	it('falls back to the legacy field when email_unread is absent', async () => {
		expect(await saveNotificationsFlag({ send_notifications_to_email: true })).toBe(true);
	});

	it('defaults to false when neither field is present', async () => {
		expect(await saveNotificationsFlag({})).toBe(false);
	});
});

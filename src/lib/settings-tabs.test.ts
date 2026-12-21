import { describe, expect, it } from 'vitest';
import { getSettingsTabs, isServerSettingsPath } from './settings-tabs';

const instance = 'lemmy.example';
const localTabs = [
	{ title: 'General', href: `/${instance}/settings` },
	{ title: 'Feed & Posts', href: `/${instance}/settings/feed` },
	{ title: 'Reading', href: `/${instance}/settings/reading` },
	{ title: 'Appearance', href: `/${instance}/settings/appearance` },
	{ title: 'Notifications', href: `/${instance}/settings/notifications` },
	{ title: 'Shortcuts', href: `/${instance}/settings/shortcuts` }
];

describe('getSettingsTabs', () => {
	it('includes every local settings route for logged-out profiles', () => {
		expect(getSettingsTabs(instance, { loggedIn: false, canSaveSettings: false })).toEqual(localTabs);
	});

	it('adds Account and Blocks in order for logged-in profiles that can save account settings', () => {
		expect(getSettingsTabs(instance, { loggedIn: true, canSaveSettings: true })).toEqual([
			...localTabs,
			{ title: 'Account', href: `/${instance}/settings/lemmy` },
			{ title: 'Blocks', href: `/${instance}/settings/blocks` }
		]);
	});

	it('keeps Blocks but hides Account when account saving is unsupported', () => {
		expect(getSettingsTabs(instance, { loggedIn: true, canSaveSettings: false })).toEqual([
			...localTabs,
			{ title: 'Blocks', href: `/${instance}/settings/blocks` }
		]);
	});

	it('does not show account-only tabs to logged-out profiles even when saving is supported', () => {
		expect(getSettingsTabs(instance, { loggedIn: false, canSaveSettings: true })).toEqual(localTabs);
	});

	it('returns independent tab configuration objects', () => {
		const first = getSettingsTabs(instance, { loggedIn: true, canSaveSettings: true });
		first.pop();
		first[0].title = 'Changed';

		expect(getSettingsTabs(instance, { loggedIn: true, canSaveSettings: true })).toEqual([
			...localTabs,
			{ title: 'Account', href: `/${instance}/settings/lemmy` },
			{ title: 'Blocks', href: `/${instance}/settings/blocks` }
		]);
	});
});

describe('isServerSettingsPath', () => {
	it('marks Account and Blocks as server-backed, including trailing slashes', () => {
		expect(isServerSettingsPath(`/${instance}/settings/lemmy`)).toBe(true);
		expect(isServerSettingsPath(`/${instance}/settings/lemmy/`)).toBe(true);
		expect(isServerSettingsPath(`/${instance}/settings/blocks`)).toBe(true);
		expect(isServerSettingsPath(`/${instance}/settings/blocks/`)).toBe(true);
	});

	it('marks every local tab and unrelated routes as local', () => {
		for (const tab of localTabs) {
			expect(isServerSettingsPath(tab.href)).toBe(false);
		}
		expect(isServerSettingsPath(`/${instance}/settings/lemmy/extra`)).toBe(false);
		expect(isServerSettingsPath(`/${instance}/u/${instance}`)).toBe(false);
	});
});

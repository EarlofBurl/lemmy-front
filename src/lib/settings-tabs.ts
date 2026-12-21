export interface SettingsTab {
	title: string;
	href: string;
}

export interface SettingsTabVisibility {
	loggedIn: boolean;
	canSaveSettings: boolean;
}

/** Account and block changes are server-backed; all other tabs are local. */
export function isServerSettingsPath(path: string): boolean {
	return /\/settings\/(lemmy|blocks)\/?$/.test(path);
}

const localSettingsTabs = [
	{ title: 'General', path: '' },
	{ title: 'Feed & Posts', path: '/feed' },
	{ title: 'Reading', path: '/reading' },
	{ title: 'Appearance', path: '/appearance' },
	{ title: 'Notifications', path: '/notifications' },
	{ title: 'Shortcuts', path: '/shortcuts' }
] as const;

/** Build the settings navigation without reading any stores or browser state. */
export function getSettingsTabs(instance: string, visibility: SettingsTabVisibility): SettingsTab[] {
	const root = `/${instance}/settings`;
	const tabs: SettingsTab[] = localSettingsTabs.map(({ title, path }) => ({ title, href: `${root}${path}` }));

	if (visibility.loggedIn) {
		if (visibility.canSaveSettings) {
			tabs.push({ title: 'Account', href: `${root}/lemmy` });
		}
		tabs.push({ title: 'Blocks', href: `${root}/blocks` });
	}

	return tabs;
}

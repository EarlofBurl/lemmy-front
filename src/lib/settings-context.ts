import type { CommentSortType } from 'lemmy-js-client';
import { getContext, setContext } from 'svelte';
import { writable, type Writable } from 'svelte/store';
import { defaultHotkeyMap, type HotkeyMap } from './hotkeys';

export type NSFWImageHandling = 'HIDE' | 'SHOW' | 'BLUR';

export const NSFWHandlingOptions: { value: NSFWImageHandling; label: string; description: string }[] = [
	{
		value: 'HIDE',
		label: 'Hide',
		description: "NSFW thumbnails won't load unless clicked, and by default hides NSFW post contents."
	},
	{
		value: 'BLUR',
		label: 'Blur',
		description: 'Blur NSFW thumbnails and images unless hovered, and by default hides NSFW post contents.'
	},
	{ value: 'SHOW', label: 'Show', description: 'Always show NSFW images' }
];

export function resolveNsfwImageHandling(basis: NSFWImageHandling, quickBlur: boolean): NSFWImageHandling {
	return quickBlur && basis !== 'BLUR' ? 'BLUR' : basis;
}

export function nextNsfwQuickBlur(current: boolean, basis: NSFWImageHandling): boolean {
	return basis === 'BLUR' ? false : !current;
}

export type FeedLayout = 'AUTO' | 'OVERLAY' | 'COLUMNS' | 'REDIRECT';

export const FeedLayoutOptions: { value: FeedLayout; label: string; description: string }[] = [
	{
		value: 'AUTO',
		label: 'Auto',
		description: 'Your feed layout is automatically chosen based on your screen size.'
	},
	{
		value: 'OVERLAY',
		label: 'Overlay',
		description: 'You can view posts in an overlay that shows over the feed. Good for narrow screens.'
	},
	{
		value: 'COLUMNS',
		label: 'Columns',
		description: 'View the feed and a post side by side. Lets you multitask.'
	},
	{
		value: 'REDIRECT',
		label: 'Redirect',
		description: 'Opening a post brings you directly to that post instead of showing it alongside the feed.'
	}
];

export type PostPreviewLayout = 'LIST' | 'COMPACT' | 'CARD';

export const PostPreviewLayoutOptions: {
	value: PostPreviewLayout;
	label: string;
	description: string;
	icon: string;
}[] = [
	{
		value: 'LIST',
		label: 'List',
		description: 'Small thumbnails with all the posts in a list',
		icon: 'list'
	},
	{
		value: 'COMPACT',
		label: 'Compact',
		description: 'Like the list style, but more dense.',
		icon: 'compress'
	},
	{
		value: 'CARD',
		label: 'Cards',
		description: 'Large images and post text previews, get the gist without opening the post.',
		icon: 'rectangle-list'
	}
];

/*
 * To create a new setting:
 * 1. add it to the type below
 * 2. add a default to the defaults below it
 * 3. create a new store and pass it to setSettingsContext in the root instance layout
 */
export interface AlexandriteSettings {
	//theme options
	colorScheme: 'light' | 'dark' | null;
	themeHue: number;
	linkHue: number;
	upvoteHue: number;
	downvoteHue: number;
	themeSaturation: number;
	pureTheme: boolean;
	//other options
	nsfwImageHandling: NSFWImageHandling;
	// temporary toolbar image override; never changes the basis above or post-content visibility
	nsfwQuickBlur: boolean;
	sidebarVisible: boolean;
	showRelativeDates: boolean;
	navSidebarDocked: boolean;
	loadImagesAsWebp: boolean;
	feedLayout: FeedLayout;
	commentDefaultSort: CommentSortType;
	postPreviewLayout: PostPreviewLayout;
	postListLayoutContentPreview: boolean;
	postCardLayoutLeftAlignedButtons: boolean;
	postCardLayoutFrostedGlassBackground: boolean;
	// whether to show a confirm page before showing the actual modlog
	showModlogWarning: boolean;
	// same as above, but for communities the user is responsible for
	showModlogWarningModerated: boolean;
	// one keyword or /regex/ per line, matching posts are hidden from feeds
	postFilterKeywords: string;
	// mark posts as read when they have fully scrolled out of the viewport
	markReadOnScroll: boolean;
	// mark posts as read when you open them
	markReadOnOpen: boolean;
	// max width of cards in the card post layout, in rem
	cardWidth: number;
	// app-wide text scale in percent, 100 is the default size
	fontScale: number;
	// OS notifications (desktop) / browser notifications (web) when unread items arrive
	notificationsEnabled: boolean;
	// optional local upvote milestone history and in-app notifications
	upvoteMilestoneNotifications: boolean;
	// user-configurable feed/post navigation and voting keys
	navigationHotkeys: HotkeyMap;
}

const probablyMobile = window.innerWidth < 800;

export const AlexandriteSettingsDefaults: AlexandriteSettings = {
	// null uses the system default
	colorScheme: null,
	themeHue: 280,
	linkHue: 197,
	upvoteHue: 298,
	downvoteHue: 212,
	themeSaturation: 1,
	nsfwImageHandling: 'HIDE',
	nsfwQuickBlur: false,
	sidebarVisible: !probablyMobile,
	showRelativeDates: true,
	pureTheme: false,
	navSidebarDocked: false,
	loadImagesAsWebp: true,
	// todo check if this is a good breakpoint
	feedLayout: 'AUTO',
	postPreviewLayout: probablyMobile ? 'CARD' : 'LIST',
	postListLayoutContentPreview: false,
	postCardLayoutLeftAlignedButtons: true,
	postCardLayoutFrostedGlassBackground: true,
	commentDefaultSort: 'Hot',
	showModlogWarning: true,
	showModlogWarningModerated: true,
	postFilterKeywords: '',
	markReadOnScroll: true,
	markReadOnOpen: true,
	cardWidth: 50,
	fontScale: 100,
	notificationsEnabled: true,
	upvoteMilestoneNotifications: false,
	navigationHotkeys: defaultHotkeyMap()
};

export type AlexandriteSettingsStores = {
	[K in keyof AlexandriteSettings]: Writable<AlexandriteSettings[K]>;
};

export const SETTINGS_CONTEXT_KEY = '__SX_SETTINGS_CONTEXT__';

// default settings, when used outside of a valid context, like on `/(meta)`
const defaultSettingsStore: AlexandriteSettingsStores = Object.entries(AlexandriteSettingsDefaults).reduce(
	(stores, v) => {
		const [key, val] = v;
		stores[key as keyof AlexandriteSettingsStores] = writable(val);
		return stores;
	},
	{} as AlexandriteSettingsStores
);

export const getSettingsContext = () => {
	return getContext<AlexandriteSettingsStores>(SETTINGS_CONTEXT_KEY) ?? defaultSettingsStore;
};

export const setSettingsContext = (ctx: AlexandriteSettingsStores) => {
	return setContext<AlexandriteSettingsStores>(SETTINGS_CONTEXT_KEY, ctx);
};

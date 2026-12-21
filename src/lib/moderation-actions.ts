import type { ExtraAction } from './utils';

interface ModeratorActionOptions {
	removed: boolean;
	banned: boolean;
	madeByModerator: boolean;
	moderatorsUnknown: boolean;
	removeBusy: boolean;
	banBusy: boolean;
	modAddBusy: boolean;
	onRemove: () => unknown;
	onBan: () => unknown;
	onModAdd: () => unknown;
}

/** Shared remove/ban/mod actions for posts and comments. */
export function createModeratorActions(options: ModeratorActionOptions): ExtraAction[] {
	return [
		{
			text: 'Mod - ' + (options.removed ? 'Restore' : 'Remove'),
			icon: options.removed ? 'recycle' : 'trash-can',
			click: options.onRemove,
			busy: options.removeBusy
		},
		{
			text: 'Mod - ' + (options.banned ? 'Unban' : 'Ban'),
			icon: options.banned ? 'check' : 'ban',
			click: options.onBan,
			busy: options.banBusy
		},
		{
			text: `Mod - ${options.madeByModerator ? 'Remove mod' : 'Add mod'}`,
			icon: options.madeByModerator ? 'user-minus' : 'user-plus',
			click: options.onModAdd,
			busy: options.modAddBusy,
			disabled: options.moderatorsUnknown
		}
	];
}

interface ModlogActionOptions {
	instance: string;
	communityId: number;
	communityName: string;
	creatorId: number;
	isCommunityModerator: boolean;
	isAdmin: boolean;
	warningModerated: boolean;
	warningAdmin: boolean;
}

export function createModlogActions(options: ModlogActionOptions): ExtraAction[] {
	if (!options.isCommunityModerator && !options.isAdmin) {
		return [];
	}

	const warn = options.isCommunityModerator ? options.warningModerated : options.warningAdmin;
	const modlogBase = `/${options.instance}/modlog${warn ? '' : '/view'}`;
	const target = `target=${options.creatorId}`;

	return [
		{
			text: `Mod - View user modlog in /c/${options.communityName}`,
			href: `${modlogBase}?community=${options.communityId}&${target}`,
			icon: 'shield-halved'
		},
		{
			text: 'Mod - View user modlog',
			href: `${modlogBase}?${target}`,
			icon: 'shield-halved'
		}
	];
}

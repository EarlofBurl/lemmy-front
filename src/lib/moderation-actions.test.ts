import { describe, expect, it, vi } from 'vitest';
import { createModeratorActions, createModlogActions } from './moderation-actions';

describe('createModeratorActions', () => {
	it('uses the same remove, ban and mod states for every content type', () => {
		const onRemove = vi.fn();
		const onBan = vi.fn();
		const onModAdd = vi.fn();
		const actions = createModeratorActions({
			removed: true,
			banned: false,
			madeByModerator: true,
			moderatorsUnknown: true,
			removeBusy: true,
			banBusy: false,
			modAddBusy: true,
			onRemove,
			onBan,
			onModAdd
		});

		expect(actions).toEqual([
			{ text: 'Mod - Restore', icon: 'recycle', click: onRemove, busy: true },
			{ text: 'Mod - Ban', icon: 'ban', click: onBan, busy: false },
			{
				text: 'Mod - Remove mod',
				icon: 'user-minus',
				click: onModAdd,
				busy: true,
				disabled: true
			}
		]);
	});

	it('uses active-state icons and labels when actions are not pending', () => {
		const actions = createModeratorActions({
			removed: false,
			banned: true,
			madeByModerator: false,
			moderatorsUnknown: false,
			removeBusy: false,
			banBusy: false,
			modAddBusy: false,
			onRemove: vi.fn(),
			onBan: vi.fn(),
			onModAdd: vi.fn()
		});

		expect(actions.map(({ text, icon, disabled }) => ({ text, icon, disabled }))).toEqual([
			{ text: 'Mod - Remove', icon: 'trash-can', disabled: undefined },
			{ text: 'Mod - Unban', icon: 'check', disabled: undefined },
			{ text: 'Mod - Add mod', icon: 'user-plus', disabled: false }
		]);
	});
});

describe('createModlogActions', () => {
	const base = {
		instance: 'lemmy.example',
		communityId: 42,
		communityName: 'science',
		creatorId: 7,
		isCommunityModerator: true,
		isAdmin: false,
		warningModerated: false,
		warningAdmin: true
	};

	it('builds community and global modlog links for the requesting instance', () => {
		expect(createModlogActions(base)).toEqual([
			{
				text: 'Mod - View user modlog in /c/science',
				href: '/lemmy.example/modlog/view?community=42&target=7',
				icon: 'shield-halved'
			},
			{
				text: 'Mod - View user modlog',
				href: '/lemmy.example/modlog/view?target=7',
				icon: 'shield-halved'
			}
		]);
	});

	it('uses the warning route appropriate to the moderator role', () => {
		expect(createModlogActions(base)[0].href).toContain('/modlog/view?');
		expect(createModlogActions({ ...base, warningModerated: true })[0].href).toContain('/modlog?community=');
		expect(createModlogActions({ ...base, isCommunityModerator: false, isAdmin: true })[0].href).toContain(
			'/modlog?community='
		);
	});

	it('returns no actions without a moderation role', () => {
		expect(createModlogActions({ ...base, isCommunityModerator: false, isAdmin: false })).toEqual([]);
	});
});

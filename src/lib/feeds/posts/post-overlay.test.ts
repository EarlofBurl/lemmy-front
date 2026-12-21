import { describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import {
	closeOverlayBeforeNavigation,
	createOverlayMouseBackHandler,
	isMouseBackButton,
	postOverlayOpen,
	resetPostOverlay
} from './post-overlay';

describe('overlay mouse Back handling', () => {
	it('recognizes the physical Back button as button 3', () => {
		expect(isMouseBackButton({ button: 3 })).toBe(true);
		expect(isMouseBackButton({ button: 0 })).toBe(false);
		expect(isMouseBackButton({ button: 2 })).toBe(false);
	});

	it('prevents history navigation before using the normal close path', () => {
		const event = { button: 3, preventDefault: vi.fn() };
		const close = vi.fn();
		const handler = createOverlayMouseBackHandler(close);

		expect(handler(event)).toBe(true);
		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(close).toHaveBeenCalledOnce();
		expect(event.preventDefault.mock.invocationCallOrder[0]).toBeLessThan(close.mock.invocationCallOrder[0]);
	});

	it('closes exactly once when mouseup is followed by auxclick during the outro', () => {
		const mouseup = { button: 3, preventDefault: vi.fn() };
		const auxclick = { button: 3, preventDefault: vi.fn() };
		const close = vi.fn();
		const handler = createOverlayMouseBackHandler(close);

		expect(handler(mouseup)).toBe(true);
		expect(handler(auxclick)).toBe(false);
		expect(mouseup.preventDefault).toHaveBeenCalledOnce();
		expect(auxclick.preventDefault).toHaveBeenCalledOnce();
		expect(close).toHaveBeenCalledOnce();
	});

	it.each([0, 1, 2, 4])('leaves button %i untouched', (button) => {
		const event = { button, preventDefault: vi.fn() };
		const close = vi.fn();
		const handler = createOverlayMouseBackHandler(close);

		expect(handler(event)).toBe(false);
		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(close).not.toHaveBeenCalled();
	});
});

describe('overlay navigation ordering', () => {
	it('records and closes the overlay before the destination starts loading', () => {
		const calls: string[] = [];
		const closed = closeOverlayBeforeNavigation(
			42,
			() => calls.push('diagnostic'),
			() => calls.push('close')
		);
		calls.push('load-destination');

		expect(closed).toBe(true);
		expect(calls).toEqual(['diagnostic', 'close', 'load-destination']);
	});

	it('does nothing when no overlay post is open', () => {
		const record = vi.fn();
		const close = vi.fn();
		expect(closeOverlayBeforeNavigation(null, record, close)).toBe(false);
		expect(record).not.toHaveBeenCalled();
		expect(close).not.toHaveBeenCalled();
	});
});

describe('overlay state reset', () => {
	it('clears the global open flag for feed destroy and profile changes', () => {
		postOverlayOpen.set(true);
		resetPostOverlay();
		expect(get(postOverlayOpen)).toBe(false);
	});
});

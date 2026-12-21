import { describe, expect, it, vi } from 'vitest';
import { createOverlayMouseBackHandler, isMouseBackButton } from './post-overlay';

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

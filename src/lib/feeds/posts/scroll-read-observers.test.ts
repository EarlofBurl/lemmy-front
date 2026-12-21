import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { LemmyHttp } from 'lemmy-js-client';

const mocks = vi.hoisted(() => ({
	profileValue: undefined as unknown,
	profilesValue: [] as unknown,
	root: undefined as unknown
}));

vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/profiles/profiles', () => ({
	profile: {
		subscribe(run: (value: unknown) => void) {
			run(mocks.profileValue);
			return () => undefined;
		}
	},
	profiles: {
		subscribe(run: (value: unknown) => void) {
			run(mocks.profilesValue);
			return () => undefined;
		}
	}
}));
vi.mock('$lib/virtual-feed', () => ({
	getVirtualFeedScrollableElement: () => mocks.root
}));
vi.mock('$lib/feed-query', () => ({ loadFeedData: vi.fn() }));

interface FireEntry {
	target: HTMLElement;
	isIntersecting: boolean;
	boundingClientRect: { top: number; bottom: number };
}

class MockIntersectionObserver {
	static instances: MockIntersectionObserver[] = [];
	readonly callback: IntersectionObserverCallback;
	readonly root: Element | Document | null;
	readonly observed = new Set<Element>();
	readonly observe = vi.fn((el: Element) => {
		this.observed.add(el);
	});
	readonly unobserve = vi.fn((el: Element) => {
		this.observed.delete(el);
	});
	readonly disconnect = vi.fn(() => {
		this.observed.clear();
	});

	constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
		this.callback = callback;
		this.root = options?.root ?? null;
		MockIntersectionObserver.instances.push(this);
	}

	fire(entries: FireEntry[]): void {
		this.callback(entries as unknown as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
	}
}

function fakeElement(options: { connected?: boolean } = {}): HTMLElement {
	return { dataset: {}, isConnected: options.connected ?? true } as unknown as HTMLElement;
}

function fakeRoot(): HTMLElement {
	return { getBoundingClientRect: () => ({ top: 0, bottom: 1000 }) } as unknown as HTMLElement;
}

function mockClient(): LemmyHttp {
	return { markPostAsRead: vi.fn().mockResolvedValue({}) } as unknown as LemmyHttp;
}

type ScrollReadModule = typeof import('./scroll-read');
type ActionParams = Parameters<ScrollReadModule['markReadOnScroll']>[1];
type Action = NonNullable<ReturnType<ScrollReadModule['markReadOnScroll']>>;

function makeParams(postId: number, options: { read?: boolean; enabled?: boolean } = {}): ActionParams {
	return {
		postView: { post: { id: postId }, read: options.read ?? false },
		store: {},
		enabled: options.enabled ?? true
	} as unknown as ActionParams;
}

async function load(): Promise<ScrollReadModule> {
	return await import('./scroll-read');
}

beforeEach(() => {
	vi.resetModules();
	vi.useFakeTimers();
	MockIntersectionObserver.instances = [];
	vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
	mocks.root = fakeRoot();
	const profile = {
		instance: 'lemmy.world',
		username: 'alice',
		loggedIn: true,
		jwt: 'jwt',
		client: mockClient()
	};
	mocks.profileValue = profile;
	mocks.profilesValue = [profile];
});

afterEach(() => {
	vi.clearAllTimers();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('markReadOnScroll observer lifecycle', () => {
	it('shares one observer per root and disconnects + deletes it when the last element is destroyed, across repeated mount/destroy cycles', async () => {
		const { markReadOnScroll } = await load();
		const cycles = 10;
		for (let cycle = 0; cycle < cycles; cycle++) {
			const before = MockIntersectionObserver.instances.length;
			const elA = fakeElement(),
				elB = fakeElement();
			const actionA = markReadOnScroll(elA, makeParams(1)) as Action;
			const actionB = markReadOnScroll(elB, makeParams(2)) as Action;

			// both elements share a single observer for their root
			expect(MockIntersectionObserver.instances.length).toBe(before + 1);
			const observer = MockIntersectionObserver.instances[before];
			expect(observer.observe).toHaveBeenCalledTimes(2);

			actionA.destroy();
			// elB still holds a reference: the observer must stay alive
			expect(observer.unobserve).toHaveBeenCalledWith(elA);
			expect(observer.disconnect).not.toHaveBeenCalled();

			actionB.destroy();
			expect(observer.disconnect).toHaveBeenCalledTimes(1);
		}
		// every cycle created a fresh observer: finished ones were deleted from
		// the registry instead of being retained for the detached root
		expect(MockIntersectionObserver.instances.length).toBe(cycles);
	});

	it('keeps observers of different roots independent', async () => {
		const { markReadOnScroll } = await load();
		const rootA = fakeRoot(),
			rootB = fakeRoot();
		mocks.root = rootA;
		const actionA = markReadOnScroll(fakeElement(), makeParams(1)) as Action;
		mocks.root = rootB;
		const actionB = markReadOnScroll(fakeElement(), makeParams(2)) as Action;

		expect(MockIntersectionObserver.instances.length).toBe(2);
		const [observerA, observerB] = MockIntersectionObserver.instances;
		expect(observerA.root).toBe(rootA);
		expect(observerB.root).toBe(rootB);

		actionA.destroy();
		expect(observerA.disconnect).toHaveBeenCalledTimes(1);
		expect(observerB.disconnect).not.toHaveBeenCalled();

		actionB.destroy();
		expect(observerB.disconnect).toHaveBeenCalledTimes(1);
	});

	it('does not observe already-read or disabled elements, but releases their reference on destroy', async () => {
		const { markReadOnScroll, postReadState } = await load();
		// post 1 was marked read locally, post 2 comes read from the server
		postReadState.set(new Map([['lemmy.world:alice:1', true]]));

		const elLocalRead = fakeElement(),
			elServerRead = fakeElement(),
			elDisabled = fakeElement(),
			elUnread = fakeElement();
		const actionLocalRead = markReadOnScroll(elLocalRead, makeParams(1)) as Action;
		const actionServerRead = markReadOnScroll(elServerRead, makeParams(2, { read: true })) as Action;
		const actionDisabled = markReadOnScroll(elDisabled, makeParams(3, { enabled: false })) as Action;
		const actionUnread = markReadOnScroll(elUnread, makeParams(4)) as Action;

		expect(MockIntersectionObserver.instances.length).toBe(1);
		const observer = MockIntersectionObserver.instances[0];
		expect([...observer.observed]).toEqual([elUnread]);
		// all elements got their post id, even the unobserved ones
		expect(elLocalRead.dataset.postId).toBe('1');
		expect(elDisabled.dataset.postId).toBe('3');

		// every mounted action holds a reference, observed or not
		actionLocalRead.destroy();
		actionServerRead.destroy();
		actionDisabled.destroy();
		expect(observer.disconnect).not.toHaveBeenCalled();
		actionUnread.destroy();
		expect(observer.disconnect).toHaveBeenCalledTimes(1);
	});

	it('update() observes/unobserves as params change without releasing the root reference', async () => {
		const { markReadOnScroll } = await load();
		const el = fakeElement();
		const action = markReadOnScroll(el, makeParams(1, { enabled: false })) as Action;
		expect(MockIntersectionObserver.instances.length).toBe(1);
		const observer = MockIntersectionObserver.instances[0];
		expect(observer.observed.size).toBe(0);

		action.update(makeParams(1, { enabled: true }));
		expect(observer.observed.has(el)).toBe(true);

		action.update(makeParams(1, { enabled: true, read: true }));
		expect(observer.observed.has(el)).toBe(false);
		// still mounted, so the observer must not be torn down
		expect(observer.disconnect).not.toHaveBeenCalled();

		// the virtual feed recycles the element for a different post
		action.update(makeParams(2, { enabled: true }));
		expect(el.dataset.postId).toBe('2');
		expect(observer.observed.has(el)).toBe(true);

		action.destroy();
		expect(observer.disconnect).toHaveBeenCalledTimes(1);
		// one observer for the whole lifecycle, no churn on updates
		expect(MockIntersectionObserver.instances.length).toBe(1);
	});

	it('a repeated destroy does not tear down a re-created observer for the same root', async () => {
		const { markReadOnScroll } = await load();
		const action = markReadOnScroll(fakeElement(), makeParams(1)) as Action;
		const first = MockIntersectionObserver.instances[0];
		action.destroy();
		expect(first.disconnect).toHaveBeenCalledTimes(1);

		// a new mount for the same root gets a fresh observer
		const el2 = fakeElement();
		const action2 = markReadOnScroll(el2, makeParams(2)) as Action;
		expect(MockIntersectionObserver.instances.length).toBe(2);
		const second = MockIntersectionObserver.instances[1];

		// the stale second release of the old action must be a no-op
		action.destroy();
		expect(second.disconnect).not.toHaveBeenCalled();
		expect(second.observed.has(el2)).toBe(true);

		action2.destroy();
		expect(second.disconnect).toHaveBeenCalledTimes(1);
	});

	it('a repeated destroy of one action cannot release another action on the same root', async () => {
		const { markReadOnScroll } = await load();
		const elA = fakeElement(),
			elB = fakeElement();
		const actionA = markReadOnScroll(elA, makeParams(1)) as Action;
		const actionB = markReadOnScroll(elB, makeParams(2)) as Action;
		const observer = MockIntersectionObserver.instances[0];

		actionA.destroy();
		actionA.destroy();
		expect(observer.disconnect).not.toHaveBeenCalled();
		expect(observer.observed.has(elB)).toBe(true);

		actionB.destroy();
		expect(observer.disconnect).toHaveBeenCalledTimes(1);
	});

	it('marks a post read only after it was visible and fully left the viewport', async () => {
		const { markReadOnScroll, isPostRead } = await load();
		const el = fakeElement();
		const action = markReadOnScroll(el, makeParams(42)) as Action;
		const observer = MockIntersectionObserver.instances[0];

		// never visible, already outside: not marked
		observer.fire([{ target: el, isIntersecting: false, boundingClientRect: { top: -50, bottom: -10 } }]);
		expect(isPostRead(42, false)).toBe(false);

		// visible, then gone but still overlapping the root: not marked
		observer.fire([{ target: el, isIntersecting: true, boundingClientRect: { top: 100, bottom: 200 } }]);
		expect(el.dataset.readVisible).toBe('1');
		observer.fire([{ target: el, isIntersecting: false, boundingClientRect: { top: -50, bottom: 500 } }]);
		expect(isPostRead(42, false)).toBe(false);

		// visible again, then fully above the root: marked read + unobserved
		observer.fire([{ target: el, isIntersecting: true, boundingClientRect: { top: 100, bottom: 200 } }]);
		observer.fire([{ target: el, isIntersecting: false, boundingClientRect: { top: -50, bottom: -10 } }]);
		expect(isPostRead(42, false)).toBe(true);
		expect(observer.unobserve).toHaveBeenCalledWith(el);
		expect(el.dataset.readVisible).toBeUndefined();

		action.destroy();
	});

	it('never marks elements that were detached by the virtual feed', async () => {
		const { markReadOnScroll, isPostRead } = await load();
		const el = fakeElement({ connected: false });
		const action = markReadOnScroll(el, makeParams(42)) as Action;
		const observer = MockIntersectionObserver.instances[0];

		observer.fire([{ target: el, isIntersecting: true, boundingClientRect: { top: 100, bottom: 200 } }]);
		observer.fire([{ target: el, isIntersecting: false, boundingClientRect: { top: -50, bottom: -10 } }]);
		expect(isPostRead(42, false)).toBe(false);

		action.destroy();
	});

	it('marks many scrolled-past posts read, unobserves each and tears down once', async () => {
		const { markReadOnScroll, postReadState } = await load();
		const count = 200;
		const actions: Action[] = [],
			els: HTMLElement[] = [];
		for (let i = 0; i < count; i++) {
			const el = fakeElement();
			els.push(el);
			actions.push(markReadOnScroll(el, makeParams(1000 + i)) as Action);
		}
		expect(MockIntersectionObserver.instances.length).toBe(1);
		const observer = MockIntersectionObserver.instances[0];
		expect(observer.observed.size).toBe(count);

		observer.fire(
			els.map((el) => ({ target: el, isIntersecting: true, boundingClientRect: { top: 100, bottom: 200 } }))
		);
		observer.fire(
			els.map((el) => ({ target: el, isIntersecting: false, boundingClientRect: { top: -60, bottom: -20 } }))
		);

		const state = get(postReadState);
		expect(state.size).toBe(count);
		for (let i = 0; i < count; i++) {
			expect(state.get(`lemmy.world:alice:${1000 + i}`)).toBe(true);
		}
		// every marked element was unobserved
		expect(observer.observed.size).toBe(0);
		expect(observer.unobserve).toHaveBeenCalledTimes(count);

		for (const action of actions) {
			action.destroy();
		}
		expect(observer.disconnect).toHaveBeenCalledTimes(1);
		// let the queued api flushes settle so no timers leak into other tests
		await vi.advanceTimersByTimeAsync(2000);
	});
});

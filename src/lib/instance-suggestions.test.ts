import { describe, expect, it } from 'vitest';
import { mapLemmyverseInstances } from './instance-suggestions';

describe('mapLemmyverseInstances', () => {
	it('sorts instances by user count', () => {
		const result = mapLemmyverseInstances([
			{ baseurl: 'https://small.example', name: 'Small', usage: { users: { total: 100 } } },
			{ baseurl: 'https://big.example', name: 'Big', usage: { users: { total: 5000 } } }
		]);

		expect(result.map((i) => i.url)).toEqual(['big.example', 'small.example']);
	});

	it('strips protocol and trailing slashes from the url', () => {
		const result = mapLemmyverseInstances([{ baseurl: 'https://lemmy.world/', name: 'Lemmy.World' }]);

		expect(result[0].url).toBe('lemmy.world');
	});

	it('drops private and suspicious instances', () => {
		const result = mapLemmyverseInstances([
			{ baseurl: 'https://good.example', name: 'Good' },
			{ baseurl: 'https://private.example', name: 'Private', private: true },
			{ baseurl: 'https://sus.example', name: 'Sus', isSuspicious: true }
		]);

		expect(result.map((i) => i.url)).toEqual(['good.example']);
	});

	it('drops entries without a usable host', () => {
		const result = mapLemmyverseInstances([
			{ baseurl: '', name: 'Empty' },
			{ baseurl: 'https://no-dot', name: 'No Dot' },
			{ baseurl: 'https://fine.example', name: 'Fine' }
		]);

		expect(result.map((i) => i.url)).toEqual(['fine.example']);
	});

	it('falls back to counts.users and defaults to 0', () => {
		const result = mapLemmyverseInstances([
			{ baseurl: 'https://counts.example', name: 'Counts', counts: { users: 42 } },
			{ baseurl: 'https://neither.example', name: 'Neither' }
		]);

		expect(result.find((i) => i.url === 'counts.example')?.users).toBe(42);
		expect(result.find((i) => i.url === 'neither.example')?.users).toBe(0);
	});
});

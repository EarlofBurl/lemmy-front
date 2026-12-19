import { describe, expect, it } from 'vitest';
import { mapLemmyverseInstances, mapPiefedChooserInstances, mergeInstanceSuggestions } from './instance-suggestions';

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

	it('preserves non-default ports and normalizes default ports', () => {
		const result = mapLemmyverseInstances([
			{ baseurl: 'https://Example.com:8443/', name: 'Custom port' },
			{ baseurl: 'https://default.example:443/', name: 'Default port' }
		]);

		expect(result.find((instance) => instance.name === 'Custom port')?.url).toBe('example.com:8443');
		expect(result.find((instance) => instance.name === 'Default port')?.url).toBe('default.example');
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

describe('PieFed instance suggestions', () => {
	it('maps chooser domains, names and monthly active users', () => {
		const result = mapPiefedChooserInstances([
			{ domain: 'nord.pub', name: 'Nord.pub', mau: 93 },
			{ domain: 'https://PieFed.World/', name: 'PieFed.World', mau: 396 }
		]);

		expect(result).toHaveLength(2);
		expect(result[0]).toMatchObject({
			url: 'piefed.world',
			name: 'PieFed.World',
			users: 396,
			userCountType: 'monthly',
			software: 'piefed'
		});
		expect(result[1].url).toBe('nord.pub');
	});

	it('drops invalid domains and defaults missing MAU to zero', () => {
		const result = mapPiefedChooserInstances([
			{ domain: '', name: 'Empty', mau: 100 },
			{ domain: 'no-dot', name: 'No dot', mau: 100 },
			{ domain: 'piefed.social', name: 'PieFed' }
		]);

		expect(result).toHaveLength(1);
		expect(result[0]).toMatchObject({ url: 'piefed.social', users: 0, software: 'piefed' });
	});

	it('deduplicates shared hosts in favor of the explicit PieFed entry', () => {
		const lemmy = mapLemmyverseInstances([
			{ baseurl: 'https://feddit.online', name: 'Feddit (old listing)', usage: { users: { total: 9000 } } },
			{ baseurl: 'https://lemmy.world', name: 'Lemmy.World', usage: { users: { total: 50000 } } }
		]);
		const piefed = mapPiefedChooserInstances([{ domain: 'feddit.online', name: 'Feddit.online', mau: 261 }]);

		const result = mergeInstanceSuggestions(lemmy, piefed);
		expect(result).toHaveLength(2);
		expect(result.find((instance) => instance.url === 'feddit.online')).toMatchObject({
			name: 'Feddit.online',
			software: 'piefed',
			users: 261,
			userCountType: 'monthly'
		});
		expect(result[0].url).toBe('lemmy.world');
	});

	it('ranks each backend independently and interleaves the groups', () => {
		const lemmy = mapLemmyverseInstances([
			{ baseurl: 'https://small-lemmy.example', usage: { users: { total: 100 } } },
			{ baseurl: 'https://big-lemmy.example', usage: { users: { total: 5000 } } }
		]);
		const piefed = mapPiefedChooserInstances([
			{ domain: 'small-piefed.example', mau: 10 },
			{ domain: 'big-piefed.example', mau: 400 }
		]);

		expect(mergeInstanceSuggestions(lemmy, piefed).map((instance) => instance.url)).toEqual([
			'big-lemmy.example',
			'big-piefed.example',
			'small-lemmy.example',
			'small-piefed.example'
		]);
	});
});

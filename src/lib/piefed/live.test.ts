/**
 * Live smoke test against a real PieFed instance.
 * Skipped unless PIEFED_LIVE is set, so CI never depends on an external
 * instance:  PIEFED_LIVE=1 npx vitest run src/lib/piefed/live.test.ts
 */
import { describe, expect, it } from 'vitest';
import { detectSoftware, PiefedClient } from './client';

// piefed.social times out from node fetch on some networks (works via curl),
// piefed.world is reachable — override with PIEFED_INSTANCE if needed
const INSTANCE = process.env.PIEFED_INSTANCE ?? 'https://piefed.world';
const runLive = process.env.PIEFED_LIVE === '1';

describe.skipIf(!runLive)('piefed live smoke', () => {
	it('detects the instance as piefed', async () => {
		await expect(detectSoftware(INSTANCE)).resolves.toBe('piefed');
	}, 15000);

	it('loads the site in lemmy shape', async () => {
		const client = new PiefedClient(INSTANCE);
		const site = await client.getSite();
		console.log(`[live] site: ${site.site_view.site.name} (version ${site.version})`);
		expect(site.site_view.site.name).toBeTruthy();
		expect(site.site_view.local_site).toBeTruthy();
	}, 15000);

	it('loads a feed of posts mapped to lemmy shapes', async () => {
		const client = new PiefedClient(INSTANCE);
		const feed = await client.getPosts({ limit: 5, sort: 'Hot', type_: 'All' });
		console.log(`[live] feed: ${feed.posts.length} posts`);
		for (const pv of feed.posts) {
			console.log(
				`[live]   "${pv.post.name}" by ${pv.creator.name} in ${pv.community.name} (score ${pv.counts.score})`
			);
		}
		expect(feed.posts.length).toBeGreaterThan(0);
		for (const pv of feed.posts) {
			expect(pv.post.name).toBeTruthy();
			expect(pv.creator.name).toBeTruthy();
			expect(pv.community.name).toBeTruthy();
			expect(typeof pv.counts.score).toBe('number');
		}
	}, 20000);

	it('loads comments mapped to lemmy shapes', async () => {
		const client = new PiefedClient(INSTANCE);
		const res = await client.getComments({ limit: 3 });
		console.log(`[live] comments: ${res.comments.length}`);
		for (const cv of res.comments) {
			console.log(`[live]   comment #${cv.comment.id} by ${cv.creator.name}: ${cv.comment.content.slice(0, 60)}`);
		}
		expect(res.comments.length).toBeGreaterThan(0);
		expect(res.comments[0].comment.content).toBeTruthy();
	}, 20000);
});

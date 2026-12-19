/**
 * Live smoke test against a real PieFed instance.
 * Skipped unless PIEFED_LIVE is set, so CI never depends on an external
 * instance:  PIEFED_LIVE=1 npx vitest run src/lib/piefed/live.test.ts
 */
import { describe, expect, it } from 'vitest';
import { detectSoftware, PiefedClient } from './client';
import { createPiefedLemmyHttp, PiefedUnsupportedError } from './lemmy-adapter';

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

	it('adapter: getSite / getPosts / getPost / getComments / getCommunity work through the LemmyHttp surface', async () => {
		const client = createPiefedLemmyHttp(INSTANCE);

		const site = await client.getSite();
		console.log(`[live|adapter] site: ${site.site_view.site.name}`);
		expect(site.site_view.site.name).toBeTruthy();

		const feed = await client.getPosts({ limit: 3, sort: 'Hot', type_: 'All' });
		expect(feed.posts.length).toBeGreaterThan(0);
		const first = feed.posts[0];
		console.log(`[live|adapter] first post: "${first.post.name}" by ${first.creator.name}`);

		const post = await client.getPost({ id: first.post.id });
		console.log(`[live|adapter] single post: "${post.post_view.post.name}"`);
		expect(post.post_view.post.id).toBe(first.post.id);

		const comments = await client.getComments({ post_id: first.post.id, limit: 5 });
		console.log(`[live|adapter] comments on post: ${comments.comments.length}`);

		// the app passes the qualified name from the URL (name@instance for
		// remote communities) — PieFed needs that form for remote lookups
		const qualifiedName = first.community.local
			? first.community.name
			: `${first.community.name}@${new URL(first.community.actor_id).hostname}`;
		const community = await client.getCommunity({ name: qualifiedName });
		console.log(`[live|adapter] community: ${community.community_view.community.name} (${qualifiedName})`);
		expect(community.community_view.community.name).toBeTruthy();
	}, 30000);

	it('adapter: phase-1 read paths work through the LemmyHttp surface', async () => {
		const client = createPiefedLemmyHttp(INSTANCE);

		const communities = await client.listCommunities({ limit: 3, page: 1, sort: 'Hot', type_: 'All' });
		console.log(`[live|adapter] communities: ${communities.communities.length}`);
		expect(communities.communities.length).toBeGreaterThan(0);
		expect(communities.communities[0].community.name).toBeTruthy();

		const instances = await client.getFederatedInstances();
		console.log(`[live|adapter] federated instances: ${instances.federated_instances?.linked.length ?? 0} linked`);
		expect(instances.federated_instances).toBeTruthy();
		expect(Array.isArray(instances.federated_instances?.linked)).toBe(true);

		const metadata = await client.getSiteMetadata({ url: 'https://example.com/' });
		console.log(`[live|adapter] metadata title: ${metadata.metadata.title}`);
		expect(metadata.metadata).toBeTruthy();
	}, 30000);

	it('adapter: unsupported methods reject with a clear error', async () => {
		const client = createPiefedLemmyHttp(INSTANCE);
		await expect((client as unknown as { vote: () => Promise<void> }).vote()).rejects.toThrow(PiefedUnsupportedError);
	});
});

<style>
	.community-header {
		border-radius: 20px;
		overflow: hidden;
	}
	.community-guidelines {
		border: 1px solid var(--sx-gray-transparent-light);
		border-radius: 10px;
		padding: 0.5rem;
	}
	.guidelines-content {
		max-height: 20rem;
		overflow: auto;
	}
</style>

<Title title="Post" />

<Layout size="medium" cl="mb-8">
	{#if data.communityView}
		<div class="community-header my-2">
			<CommunityHeader contentView={communityViewToContentView(data.communityView)} readOnly />
		</div>
	{/if}

	{#if community?.description}
		<section class="community-guidelines my-2" aria-label="Community guidelines">
			<Accordion bind:open={guidelinesOpen} buttonClasses="tertiary">
				<span slot="title"><Icon icon="info-circle" /> Community guidelines</span>
				<div class="guidelines-content">
					<Markdown md={community.description} />
					<div class="mt-2">
						<a class="button tertiary small" href={communityHref}>View community</a>
					</div>
				</div>
			</Accordion>
		</section>
	{/if}

	<slot />
</Layout>

<script lang="ts">
	import CommunityHeader from '$lib/feeds/posts/CommunityHeader.svelte';
	import { Accordion, Icon, Layout } from 'sheodox-ui';
	import Title from '$lib/Title.svelte';
	import Markdown from '$lib/Markdown.svelte';
	import { communityViewToContentView } from '$lib/content-views';
	import { nameAtInstance } from '$lib/nav-utils';
	import { profile } from '$lib/profiles/profiles';

	export let data;

	let guidelinesOpen = true;
	$: community = data.communityView?.community;
	$: communityHref = community ? `/${$profile.instance}/c/${nameAtInstance(community)}` : '';
</script>

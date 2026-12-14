<style>
	.header-create-button {
		font-size: 1rem;
		padding: 0.6rem 1rem;
		white-space: nowrap;
	}
</style>

<NavDropdown showOpenIcon={false}>
	<span slot="button" class="button primary header-create-button">
		<Icon icon="plus" />
		Create
	</span>
	<div slot="menu">
		<ul>
			{#each links as link}
				{#if !link.disabled}
					<li>
						{#if link.as === 'a'}
							<a href={link.href} class="button" on:click={link.click}>
								<Icon icon={link.icon} />
								{link.text}
							</a>
						{:else if link.as === 'button'}
							<button on:click={link.click}>
								<Icon icon={link.icon} />
								{link.text}
							</button>
						{/if}
					</li>
				{/if}
			{/each}
		</ul>
	</div>
</NavDropdown>

<script lang="ts">
	import { NavDropdown, Icon } from 'sheodox-ui';
	import { profile } from '$lib/profiles/profiles';

	let links: {
		as: string;
		text: string;
		icon: string;
		href?: string;
		disabled?: boolean;
		click?: (e: MouseEvent) => unknown;
	}[];

	$: links = [
		{
			text: 'New Post',
			icon: 'file',
			href: `/${$profile.instance}/create/post`,
			as: 'a'
		}
	];
</script>

<SheodoxUIStyles>
	<ThemeController />
	<slot />
</SheodoxUIStyles>

<script lang="ts">
	import { SheodoxUIStyles } from 'sheodox-ui';
	import ThemeController from '$lib/ThemeController.svelte';
	import '@fortawesome/fontawesome-free/css/all.min.css';
	import './style.scss';
</script>

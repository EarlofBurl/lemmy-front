<Alert variant="info">
	<strong>PieFed Alpha preview{version ? ` (${version})` : ''}:</strong>
	Core browsing and supported interactions are available through the compatibility adapter. Reports, moderation, registration
	and native PieFed features are not supported yet; account settings are partial. Hide-read is local to this browser/profile
	and only filters your personal feed.
	<slot />
</Alert>

<script lang="ts">
	import { Alert } from 'sheodox-ui';

	export let version = '';
</script>

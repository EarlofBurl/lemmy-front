<script lang="ts">
	// desktop-only: compares the app's version against the latest GitHub
	// release and shows a dismissible toast with a link to the downloads
	// when a newer version exists. Runs once per app start; in the web app
	// (isTauri false) this does nothing — updates arrive via the Docker image.
	import { onMount } from 'svelte';
	import { createPersistentToast } from 'sheodox-ui';
	import { isTauri } from './tauri';

	const LATEST_RELEASE_API = 'https://api.github.com/repos/EarlofBurl/lemmy-front/releases/latest';
	const RELEASES_PAGE = 'https://github.com/EarlofBurl/lemmy-front/releases';

	function isNewerVersion(latest: string, current: string) {
		const parse = (version: string) => version.split('.').map((part) => parseInt(part, 10) || 0);
		const l = parse(latest);
		const c = parse(current);
		for (let i = 0; i < Math.max(l.length, c.length); i++) {
			const lv = l[i] ?? 0;
			const cv = c[i] ?? 0;
			if (lv > cv) return true;
			if (lv < cv) return false;
		}
		return false;
	}

	async function fetchLatestVersion(): Promise<string | null> {
		try {
			const res = await fetch(LATEST_RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } });
			if (!res.ok) {
				return null;
			}
			const release = await res.json();
			const tag: string = release.tag_name ?? '';
			return tag.startsWith('desktop-v') ? tag.slice('desktop-v'.length) : null;
		} catch {
			// offline or rate limited, try again on the next app start
			return null;
		}
	}

	onMount(async () => {
		if (!isTauri) {
			return;
		}

		// dynamic import keeps the tauri api out of the web bundle
		const { getVersion } = await import('@tauri-apps/api/app');
		const [currentVersion, latestVersion] = await Promise.all([getVersion(), fetchLatestVersion()]);

		if (latestVersion && isNewerVersion(latestVersion, currentVersion)) {
			createPersistentToast({
				message: `lemmy-front ${latestVersion} is available — download it from the releases page and install it over your current version. Your logins and settings are kept.`,
				href: RELEASES_PAGE,
				variant: 'info'
			});
		}
	});
</script>

import { writable } from 'svelte/store';

// whether the post overlay (post detail view over the feed) is open; feed
// videos pause while it is so they don't keep playing behind the overlay
export const postOverlayOpen = writable(false);

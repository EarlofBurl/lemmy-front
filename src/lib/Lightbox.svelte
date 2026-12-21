<style lang="scss">
	.lightbox-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.9);
		/* above the post overlay (1000), so zoomed images cover everything */
		z-index: 2000;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}
	.lightbox-img {
		max-width: 95vw;
		max-height: 95vh;
		transform-origin: center center;
		user-select: none;
		-webkit-user-drag: none;
	}
	.lightbox-img.can-pan {
		cursor: grab;
		touch-action: none;
	}
	.lightbox-img.dragging {
		cursor: grabbing;
	}
	.lightbox-controls {
		position: fixed;
		top: 1rem;
		right: 1rem;
		display: flex;
		gap: 0.5rem;
		z-index: 1001;
	}
	.lightbox-controls button {
		background: rgba(255, 255, 255, 0.15);
		border: none;
		color: #fff;
		border-radius: 8px;
		width: 2.5rem;
		height: 2.5rem;
		font-size: 1.1rem;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	.lightbox-controls button:hover {
		background: rgba(255, 255, 255, 0.3);
	}
</style>

<!-- rendered in a Portal so position:fixed is relative to the viewport, not
     to the virtual feed item (which has contain:layout) -->
<Portal>
	<!-- svelte-ignore a11y-click-events-have-key-events -->
	<!-- svelte-ignore a11y-no-static-element-interactions -->
	<div class="lightbox-backdrop" on:click={close} on:keydown={onKeydown}>
		<div class="lightbox-controls">
			<button on:click|stopPropagation={zoomIn} aria-label="Zoom in">+</button>
			<button on:click|stopPropagation={zoomOut} aria-label="Zoom out">−</button>
			<button on:click|stopPropagation={reset} aria-label="Reset zoom">1:1</button>
			<button on:click|stopPropagation={close} aria-label="Close">✕</button>
		</div>
		<!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
		<img
			{src}
			alt=""
			class="lightbox-img"
			class:can-pan={scale > 1}
			class:dragging
			draggable={false}
			style="transform: translate({panX}px, {panY}px) scale({scale});"
			on:click|stopPropagation
			on:dragstart|preventDefault
			on:wheel|preventDefault={onWheel}
			on:pointerdown={onPointerDown}
			on:pointermove={onPointerMove}
			on:pointerup={onPointerUp}
			on:pointercancel={onPointerUp}
			on:lostpointercapture={onPointerUp}
		/>
	</div>
</Portal>

<script lang="ts">
	import { createEventDispatcher, onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { Portal } from 'sheodox-ui';
	import { acquireBodyScrollLock } from './scroll-lock';

	export let src: string;

	const dispatch = createEventDispatcher<{ close: void }>();

	let scale = 1;
	let panX = 0;
	let panY = 0;
	let dragging = false;
	let activePointerId: number | undefined;
	let lastX = 0;
	let lastY = 0;
	let releaseScrollLock: (() => void) | undefined;

	function close() {
		dispatch('close');
	}

	function zoomIn() {
		scale = Math.min(scale * 1.25, 8);
	}
	function zoomOut() {
		scale = Math.max(scale / 1.25, 0.2);
		if (scale === 1) {
			panX = 0;
			panY = 0;
		}
	}
	function reset() {
		scale = 1;
		panX = 0;
		panY = 0;
	}
	function onWheel(e: WheelEvent) {
		e.deltaY < 0 ? zoomIn() : zoomOut();
	}
	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			close();
		} else if (e.key === '+') {
			zoomIn();
		} else if (e.key === '-') {
			zoomOut();
		}
	}
	function onPointerDown(e: PointerEvent) {
		if (scale <= 1 || activePointerId !== undefined || (e.pointerType === 'mouse' && e.button !== 0)) {
			return;
		}
		e.preventDefault();
		const image = e.currentTarget as HTMLImageElement;
		image.setPointerCapture(e.pointerId);
		activePointerId = e.pointerId;
		dragging = true;
		lastX = e.clientX;
		lastY = e.clientY;
	}
	function onPointerMove(e: PointerEvent) {
		if (!dragging || e.pointerId !== activePointerId) {
			return;
		}
		e.preventDefault();
		panX += e.clientX - lastX;
		panY += e.clientY - lastY;
		lastX = e.clientX;
		lastY = e.clientY;
	}
	function onPointerUp(e: PointerEvent) {
		if (e.pointerId !== activePointerId) {
			return;
		}
		const image = e.currentTarget as HTMLImageElement;
		dragging = false;
		activePointerId = undefined;
		if (image.hasPointerCapture(e.pointerId)) {
			image.releasePointerCapture(e.pointerId);
		}
	}

	function onDocKeydown(e: KeyboardEvent) {
		onKeydown(e);
	}

	onMount(() => {
		if (browser) {
			document.addEventListener('keydown', onDocKeydown);
			releaseScrollLock = acquireBodyScrollLock();
		}
	});
	onDestroy(() => {
		if (browser) {
			document.removeEventListener('keydown', onDocKeydown);
			// Nestable lock: restores the exact previous overflow once the last
			// overlapping overlay (for example the post overlay) has released.
			releaseScrollLock?.();
			releaseScrollLock = undefined;
		}
	});
</script>

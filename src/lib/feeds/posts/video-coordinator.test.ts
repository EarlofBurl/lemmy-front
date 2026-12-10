import { describe, expect, it, vi } from 'vitest';
import { coordinateVideos, registerVideo, unregisterVideo, type VideoParticipant } from './video-coordinator';

function fakeVideo(ratio: number, dist: number, playable = true) {
	const play = vi.fn();
	const pause = vi.fn();
	const p: VideoParticipant = {
		getRatio: () => ratio,
		isPlayable: () => playable,
		centerDistance: () => dist,
		play,
		pause
	};
	return { p, play, pause, setRatio: (r: number) => (ratio = r) };
}

describe('video-coordinator', () => {
	it('plays a single fully visible video', () => {
		const a = fakeVideo(1, 100);
		registerVideo(a.p);
		coordinateVideos();
		expect(a.play).toHaveBeenCalled();
		unregisterVideo(a.p);
	});

	it('only the fully visible video closest to the viewport center plays', () => {
		const near = fakeVideo(1, 50);
		const far = fakeVideo(1, 300);
		registerVideo(near.p);
		registerVideo(far.p);
		coordinateVideos();
		expect(near.play).toHaveBeenCalled();
		expect(far.play).not.toHaveBeenCalled();
		unregisterVideo(near.p);
		unregisterVideo(far.p);
	});

	it('pauses the previously playing video when another takes over', () => {
		const a = fakeVideo(1, 100);
		registerVideo(a.p);
		coordinateVideos();
		expect(a.play).toHaveBeenCalled();

		// a is scrolled partially out, b becomes fully visible
		const b = fakeVideo(1, 80);
		a.setRatio(0.6);
		registerVideo(b.p);
		coordinateVideos();
		expect(b.play).toHaveBeenCalled();
		expect(a.pause).toHaveBeenCalled();
		unregisterVideo(a.p);
		unregisterVideo(b.p);
	});

	it('does not start partially visible videos', () => {
		const a = fakeVideo(0.7, 100);
		registerVideo(a.p);
		coordinateVideos();
		expect(a.play).not.toHaveBeenCalled();
		unregisterVideo(a.p);
	});

	it('the next video takes over when the playing one is removed', () => {
		const a = fakeVideo(1, 100);
		const b = fakeVideo(1, 120);
		registerVideo(a.p);
		registerVideo(b.p);
		coordinateVideos();
		expect(a.play).toHaveBeenCalled();
		expect(b.play).not.toHaveBeenCalled();
		// a is scrolled out entirely and unmounts
		unregisterVideo(a.p);
		expect(b.play).toHaveBeenCalled();
		unregisterVideo(b.p);
	});

	it('ignores suppressed videos (feed videos while the post overlay is open)', () => {
		const suppressed = fakeVideo(1, 10, false);
		const overlayVideo = fakeVideo(1, 200);
		registerVideo(suppressed.p);
		registerVideo(overlayVideo.p);
		coordinateVideos();
		expect(overlayVideo.play).toHaveBeenCalled();
		expect(suppressed.play).not.toHaveBeenCalled();
		unregisterVideo(suppressed.p);
		unregisterVideo(overlayVideo.p);
	});
});

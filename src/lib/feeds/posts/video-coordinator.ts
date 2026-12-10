// ensures only one video plays at a time across the app: the fully
// visible one wins; when another video becomes fully visible while the
// previous one is scrolled (partially) out, the previous one is paused
// with its playback position kept
export const FULLY_VISIBLE = 0.95;

export interface VideoParticipant {
	// current intersection ratio with the viewport, 0..1
	getRatio: () => number;
	// whether this video may start playing right now (mounted, not
	// suppressed, e.g. feed videos while the post overlay is open)
	isPlayable: () => boolean;
	// distance of the video's center to the viewport center, in px
	centerDistance: () => number;
	play: () => void;
	pause: () => void;
}

const participants = new Set<VideoParticipant>();
let playing: VideoParticipant | undefined;

export function registerVideo(p: VideoParticipant) {
	participants.add(p);
}

export function unregisterVideo(p: VideoParticipant) {
	const wasPlaying = playing === p;
	participants.delete(p);
	if (wasPlaying) {
		playing = undefined;
		// let another visible video take over
		coordinateVideos();
	}
}

// decide which video plays: the fully visible one closest to the
// viewport center; all others are paused where they are
export function coordinateVideos() {
	const best = [...participants]
		.filter((p) => p.isPlayable() && p.getRatio() >= FULLY_VISIBLE)
		.sort((a, b) => a.centerDistance() - b.centerDistance())[0];
	if (!best) {
		return;
	}
	if (playing && playing !== best) {
		playing.pause();
	}
	playing = best;
	best.play();
}

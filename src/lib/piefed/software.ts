/**
 * Software detection per instance, with a synchronous localStorage cache.
 *
 * The app creates clients synchronously (createLemmyClient), so the
 * detected software is stored per instance host and read back synchronously.
 * Default is always 'lemmy' — instances that were never detected keep
 * working exactly as before.
 */
import { detectSoftware, type Software } from './client';

const KEY_PREFIX = 'lemmy-front-software-';

export function getSoftware(instance: string): Software {
	try {
		const stored = localStorage.getItem(KEY_PREFIX + instance);
		if (stored === 'piefed' || stored === 'lemmy') {
			return stored;
		}
	} catch {
		// storage unavailable — default lemmy
	}
	return 'lemmy';
}

export function setSoftware(instance: string, software: Software): void {
	try {
		localStorage.setItem(KEY_PREFIX + instance, software);
	} catch {
		// ignore
	}
}

/** Detects and caches the software of an instance. Returns the result. */
export async function detectAndStoreSoftware(instance: string): Promise<Software> {
	const base = instance.startsWith('http') ? instance : `https://${instance}`;
	const software = await detectSoftware(base);
	setSoftware(instance.replace(/^https?:\/\//, ''), software);
	return software;
}

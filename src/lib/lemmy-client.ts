import { error } from '@sveltejs/kit';
import { LemmyHttp } from 'lemmy-js-client';
import { createAutoExpireToast } from 'sheodox-ui';
import { getMessageFromError } from './error-messages';
import { profile } from './profiles/profiles';
import { get } from 'svelte/store';
import { ensureSoftwareProfile, normalizeHost } from './piefed/software';
import type { InstanceSoftwareProfile } from './piefed/types';
import { createPiefedLemmyHttp } from './piefed/lemmy-adapter';
import { diagnosticFetch } from './freeze-diagnostics';

interface LemmyClientOptions {
	onExpire?: () => unknown;
	useProfile?: boolean;
	jwt?: string;
}

interface LemmyClientBundle {
	client: LemmyHttp;
	fetchFunction: (input: URL | RequestInfo, init?: RequestInit) => Promise<Response>;
}

function tryParse(str: string) {
	try {
		return JSON.parse(str);
	} catch (e) {
		return null;
	}
}

export class UnsupportedApiError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'UnsupportedApiError';
	}
}

function createLemmyClientForSoftware(
	instanceUrl: string,
	{ onExpire, useProfile = true, jwt }: LemmyClientOptions,
	software: InstanceSoftwareProfile
): LemmyClientBundle {
	const host = normalizeHost(instanceUrl);

	if (software.api === 'lemmy-v4') {
		// Detection must never silently send v3 requests to a v4-only server.
		// Client creation stays synchronous and non-throwing for profile module
		// initialization; actual API calls reject with an actionable error.
		const unsupported = () =>
			Promise.reject(
				new UnsupportedApiError(
					`Lemmy v4${
						software.version ? ` (${software.version})` : ''
					} was detected on ${host}, but Fedi-Front does not support it yet.`
				)
			);
		return {
			client: new Proxy({} as LemmyHttp, {
				get: (_target, prop: string | symbol) => {
					// Never make the client thenable; Promise assimilation would
					// otherwise call `then` and hang/reject unexpectedly.
					if (prop === 'then' || typeof prop === 'symbol') return undefined;
					if (prop === 'setJwt') return () => undefined;
					return unsupported;
				}
			}),
			fetchFunction: async () => unsupported()
		};
	}

	if (software.software === 'piefed') {
		// NOTE: resolve the jwt lazily (at request time), never synchronously
		// here — profiles.ts creates clients during its own module init, and
		// touching `profile` then would hit the temporal dead zone.
		const resolveJwt = (): string | undefined =>
			jwt ?? (useProfile ? (get(profile).jwt as string | undefined) : undefined);
		const piefedFetch = async (input: URL | RequestInfo, init?: RequestInit | undefined) => {
			const token = resolveJwt();
			const headers = {
				...((init?.headers as Record<string, string>) ?? {}),
				...(token ? { Authorization: `Bearer ${token}` } : {})
			};
			return diagnosticFetch(input, { ...init, headers });
		};
		return {
			client: createPiefedLemmyHttp(instanceUrl, resolveJwt, onExpire),
			fetchFunction: piefedFetch
		};
	}

	const fetchFunction = async (input: URL | RequestInfo, init?: RequestInit | undefined) => {
		if (!init) {
			init = {};
		}

		if (useProfile) {
			// use the passed jwt if given (used on login page)
			jwt ??= get(profile).jwt;

			init.headers = {
				...(init.headers || {}),
				...(jwt
					? {
							Authorization: `Bearer ${jwt}`
					  }
					: {})
			};

			// 0.18.x compatibility for auth
			if (input instanceof URL && jwt) {
				input.searchParams.set('auth', jwt);
			} else if (typeof input === 'string' && jwt) {
				const u = new URL(input);
				u.searchParams.set('auth', jwt);
				input = u.toString();
			}

			// taken from Photon, thanks Xylight!
			if (init?.body && jwt) {
				try {
					const json = JSON.parse(init.body.toString());
					json.auth = jwt;
					init.body = JSON.stringify(json);
				} catch (e) {
					// It seems this isn't a JSON request. Ignore adding an auth parameter.
				}
			}
		}

		let res;
		try {
			res = await diagnosticFetch(input, init);
		} catch (e) {
			createAutoExpireToast({
				variant: 'error',
				message: 'Network Error'
			});

			// wanted to use 0, but `error` throws if you use something outside of 400-599
			throw error(500, {
				message: `Network Error`
			});
		}

		if (!res.ok) {
			const text = await res.text(),
				maybeParsed = tryParse(text),
				lemmyError = maybeParsed?.error ?? '';

			if (lemmyError === 'not_logged_in') {
				onExpire?.();
			}

			const errMsg = lemmyError ? getMessageFromError(lemmyError) : maybeParsed?.msg ?? text;

			createAutoExpireToast({
				variant: 'error',
				message: errMsg ? `Lemmy Error: ${errMsg}` : 'Unknown Error'
			});

			throw error(res.status, {
				message: `Lemmy Error: ${errMsg} (status ${res.status})`,
				lemmyError
			});
		}
		return res;
	};
	return {
		client: new LemmyHttp(instanceUrl, {
			fetchFunction
		}),
		fetchFunction
	};
}

/**
 * Creates the profile client synchronously, but defers backend selection until
 * the first API call. SvelteKit runs layout and page loads in parallel, so a
 * synchronously selected default-Lemmy client could otherwise win the race
 * against detection and send v3 requests to a PieFed instance.
 */
export function createLemmyClient(instanceUrl: string, options: LemmyClientOptions): LemmyClientBundle {
	let bundlePromise: Promise<LemmyClientBundle> | undefined;

	const getBundle = async (): Promise<LemmyClientBundle> => {
		let pending = bundlePromise;
		if (!pending) {
			pending = (async () => {
				const { profile: software } = await ensureSoftwareProfile(instanceUrl);
				return createLemmyClientForSoftware(instanceUrl, options, software);
			})();
			bundlePromise = pending;
		}

		try {
			return await pending;
		} catch (cause) {
			// A failed detection must not poison this client forever. Keep the
			// identity check so an older failure cannot clear a newer retry.
			if (bundlePromise === pending) {
				bundlePromise = undefined;
			}
			throw cause;
		}
	};

	const client = new Proxy({} as LemmyHttp, {
		get: (_target, prop: string | symbol) => {
			// Promise assimilation and inspection must not trigger detection or
			// make the client thenable.
			if (prop === 'then' || typeof prop === 'symbol') {
				return undefined;
			}
			return async (...args: unknown[]) => {
				const resolved = (await getBundle()).client;
				const member = Reflect.get(resolved, prop) as unknown;
				return typeof member === 'function' ? Reflect.apply(member, resolved, args) : member;
			};
		}
	});

	return {
		client,
		fetchFunction: async (input, init) => (await getBundle()).fetchFunction(input, init)
	};
}

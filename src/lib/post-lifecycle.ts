import { recordDiagnostic, type DiagnosticDetails } from './freeze-diagnostics';

interface RequestMeta {
	kind: string;
	// the post the request was started for; a response for a different post is stale
	postId: number;
	// the reload epoch the request belongs to; invalidate() bumps it
	epoch: number;
	// optional account scope captured when the request starts
	profileId: string | undefined;
}

/** Tracks post requests and their explicitly assigned session across navigation teardown. */
export class PostLifecycleMonitor {
	private tokens = new Map<symbol, RequestMeta>();
	private destroyedValue = false;
	private epochValue = 0;

	constructor(
		private getPostId: () => number,
		private recordEvent: typeof recordDiagnostic = recordDiagnostic,
		private session: string | undefined,
		private getProfileId?: () => string | undefined
	) {}

	get destroyed(): boolean {
		return this.destroyedValue;
	}

	get pendingRequests(): number {
		return this.tokens.size;
	}

	/** Monotonic counter bumped by invalidate(); every request stores the epoch it started in. */
	get epoch(): number {
		return this.epochValue;
	}

	startRequest(kind: string): symbol {
		const token = Symbol(kind);
		this.tokens.set(token, {
			kind,
			postId: this.getPostId(),
			epoch: this.epochValue,
			profileId: this.getProfileId?.()
		});
		this.log('post-request-start', { kind });
		return token;
	}

	finishRequest(token: symbol, details: DiagnosticDetails = {}): void {
		const meta = this.tokens.get(token);
		if (!meta) {
			return;
		}
		this.tokens.delete(token);
		this.log('post-request-end', { kind: meta.kind, ...details });
	}

	/**
	 * Whether the request may still apply its response: the component is alive, still
	 * shows the post the request was started for, and no reload has invalidated the
	 * request since, and (when configured) the same account is still active. Late
	 * responses must not touch component state, content stores, read state, loading
	 * flags or paging counters.
	 */
	isCurrent(token: symbol): boolean {
		if (this.destroyedValue) {
			return false;
		}
		const meta = this.tokens.get(token);
		if (!meta) {
			return false;
		}
		const profileCurrent = !this.getProfileId || meta.profileId === this.getProfileId();
		return meta.postId === this.getPostId() && meta.epoch === this.epochValue && profileCurrent;
	}

	/**
	 * Marks every in-flight request as stale, e.g. when the displayed post changes or
	 * the comments reset. Requests started afterwards are current again.
	 */
	invalidate(): void {
		this.epochValue += 1;
		this.log('post-invalidate', { epoch: this.epochValue });
	}

	destroy(): void {
		if (this.destroyedValue) {
			return;
		}
		this.destroyedValue = true;
		this.log('post-destroy');
	}

	record(type: string, details: DiagnosticDetails = {}): void {
		this.log(type, details);
	}

	private log(type: string, details: DiagnosticDetails = {}): void {
		if (!this.session) {
			return;
		}
		this.recordEvent(
			type,
			{
				postId: this.getPostId(),
				pending: this.pendingRequests,
				destroyed: this.destroyedValue,
				...details
			},
			this.session
		);
	}
}

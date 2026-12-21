import { recordDiagnostic, type DiagnosticDetails } from './freeze-diagnostics';

/** Tracks post requests and their explicitly assigned session across navigation teardown. */
export class PostLifecycleMonitor {
	private tokens = new Set<symbol>();
	private destroyedValue = false;

	constructor(
		private getPostId: () => number,
		private recordEvent: typeof recordDiagnostic = recordDiagnostic,
		private session: string | undefined
	) {}

	get destroyed(): boolean {
		return this.destroyedValue;
	}

	get pendingRequests(): number {
		return this.tokens.size;
	}

	startRequest(kind: string): symbol {
		const token = Symbol(kind);
		this.tokens.add(token);
		this.log('post-request-start', { kind });
		return token;
	}

	finishRequest(token: symbol, details: DiagnosticDetails = {}): void {
		if (!this.tokens.delete(token)) {
			return;
		}
		this.log('post-request-end', { kind: token.description ?? 'unknown', ...details });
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

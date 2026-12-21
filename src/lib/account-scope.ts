export function accountScope(instance: string, username: string | undefined): string {
	return `${instance.toLowerCase()}:${(username ?? '').toLowerCase()}`;
}

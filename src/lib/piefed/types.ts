export type Software = 'lemmy' | 'piefed';

/** The API selected for this instance. Lemmy v4 is detected, but not implemented yet. */
export type ApiFlavor = 'lemmy-v3' | 'lemmy-v4' | 'piefed-alpha';

export interface InstanceSoftwareProfile {
	software: Software;
	api: ApiFlavor;
	version: string;
	detectedAt: number;
	/** Visible warning when a validated fallback had to be used. */
	warning?: string;
}

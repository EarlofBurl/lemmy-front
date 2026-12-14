import { json } from '@sveltejs/kit';

// liveness endpoint for the Docker HEALTHCHECK (the image ships no curl/wget)
export const GET = () => json({ status: 'ok' });

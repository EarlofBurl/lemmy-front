/*
 * Simple auth proxy in front of the lemmy-front (Alexandrite fork) app.
 *
 * Serves a login page (same layout as Alexandrite) and only forwards
 * authenticated requests to the backend, so bots/scrapers can't reach
 * the app when it is published through a reverse proxy.
 *
 * Env vars:
 *   PORT              - port to listen on (default 8080)
 *   BACKEND_URL       - the app to proxy to (default http://localhost:3000)
 *   PROXY_PASSWORD    - required, the login password
 *   SESSION_SECRET    - secret for signing the auth cookie (random per start if unset)
 */
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 8080);
const BACKEND = process.env.BACKEND_URL || 'http://localhost:3000';
const PASSWORD = process.env.PROXY_PASSWORD || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE = 'lemmy-front-auth';

if (!PASSWORD) {
	console.error('PROXY_PASSWORD env var is required');
	process.exit(1);
}

const expectedSig = crypto.createHmac('sha256', SECRET).update(PASSWORD).digest('base64url');

function hasValidAuth(req) {
	const cookies = (req.headers.cookie || '').split(';').map((s) => s.trim());
	const entry = cookies.find((c) => c.startsWith(COOKIE + '='));
	if (!entry) {
		return false;
	}
	const val = Buffer.from(entry.slice(COOKIE.length + 1));
	const expected = Buffer.from(expectedSig);
	return val.length === expected.length && crypto.timingSafeEqual(val, expected);
}

const loginHtml = fs.readFileSync(path.join(__dirname, 'login.html'), 'utf8');
const favicon = fs.readFileSync(path.join(__dirname, 'favicon.png'));

const server = http.createServer((req, res) => {
	const url = new URL(req.url, 'http://localhost');

	// public: assets for the login page itself
	if (url.pathname === '/favicon.png') {
		res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
		return res.end(favicon);
	}

	if (url.pathname === '/login' && req.method === 'GET') {
		const error = url.searchParams.get('error') ? '<p class="error">Wrong password, please try again.</p>' : '';
		res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
		return res.end(loginHtml.replace('<!--ERROR-->', error));
	}

	if (url.pathname === '/login' && req.method === 'POST') {
		let body = '';
		req.on('data', (chunk) => {
			body += chunk;
			if (body.length > 1e5) {
				req.destroy();
			}
		});
		req.on('end', () => {
			const password = new URLSearchParams(body).get('password') || '';
			// small delay to slow down brute-force attempts
			setTimeout(() => {
				if (password === PASSWORD) {
					res.writeHead(302, {
						Location: '/',
						'Set-Cookie': `${COOKIE}=${expectedSig}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${60 * 60 * 24 * 30}`
					});
					res.end();
				} else {
					res.writeHead(302, { Location: '/login?error=1' });
					res.end();
				}
			}, 800);
		});
		return;
	}

	if (url.pathname === '/logout') {
		res.writeHead(302, {
			Location: '/login',
			'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
		});
		return res.end();
	}

	if (!hasValidAuth(req)) {
		if (req.method === 'GET' && (req.headers.accept || '').includes('text/html')) {
			res.writeHead(302, { Location: '/login' });
			return res.end();
		}
		res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
		return res.end('Unauthorized');
	}

	// authenticated: proxy everything to the backend app
	const backend = new URL(BACKEND);
	const proxyReq = http.request(
		{
			hostname: backend.hostname,
			port: backend.port || 80,
			path: req.url,
			method: req.method,
			headers: { ...req.headers, host: backend.host }
		},
		(proxyRes) => {
			const headers = { ...proxyRes.headers };
			// always serve fresh HTML so app updates are picked up immediately
			if ((headers['content-type'] || '').includes('text/html')) {
				headers['cache-control'] = 'no-store';
			}
			res.writeHead(proxyRes.statusCode, headers);
			proxyRes.pipe(res);
		}
	);
	proxyReq.on('error', (e) => {
		if (!res.headersSent) {
			res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
		}
		res.end('Bad gateway: ' + e.message);
	});
	req.pipe(proxyReq);
});

server.listen(PORT, '0.0.0.0', () => {
	console.log(`auth proxy listening on 0.0.0.0:${PORT}, backend: ${BACKEND}`);
});

// Proxy /api to Express so the session cookie is same-origin (no CORS, no cross-site cookies).
module.exports = { async rewrites() { return [{ source: '/api/:path*', destination: `${process.env.API_URL || 'http://localhost:4000'}/api/:path*` }] } }

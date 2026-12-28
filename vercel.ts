// Keep the session cookie first-party. Only the public API origin belongs here.
const api = process.env.RENDER_API_ORIGIN || 'https://muscle-factory-api.onrender.com'
if (!api || !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(api)) {
  throw new Error('RENDER_API_ORIGIN must be a Render HTTPS origin without a trailing slash')
}
export const config = {
  buildCommand: 'npm run build',
  outputDirectory: 'frontend/dist',
  rewrites: [
    { source: '/api/:path*', destination: api + '/api/:path*' },
    ...['manifest.webmanifest', 'icon.svg', 'favicon.ico'].map((name) => ({
      source: '/' + name, destination: api + '/' + name,
    })),
  ],
  headers: [{
    source: '/(.*)',
    headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
      { key: 'Content-Security-Policy', value: "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; connect-src 'self' https://*.googleapis.com; worker-src 'self' blob:; img-src 'self' data:; media-src 'self' blob:" },
    ],
  }],
}

// Keep the session cookie first-party. Only the public API origin belongs here.
const configuredApi = process.env.RENDER_API_ORIGIN || 'https://appi.algions.com'
let parsedApi
try {
  parsedApi = new URL(configuredApi)
} catch {
  throw new Error('RENDER_API_ORIGIN must be a valid HTTPS origin without a path')
}
if (
  parsedApi.protocol !== 'https:' ||
  parsedApi.pathname !== '/' ||
  parsedApi.search ||
  parsedApi.hash
) {
  throw new Error('RENDER_API_ORIGIN must be an HTTPS origin without a trailing slash')
}
const api = parsedApi.origin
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

const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{source:'/v3/:asset',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]}]
  },
  poweredByHeader: false,
  turbopack: {
    root: import.meta.dirname,
  },
}

export default nextConfig

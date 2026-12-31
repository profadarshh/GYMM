import type { Metadata } from 'next'
import './globals.css'
import { PortalProvider } from './components/PortalProvider'

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export const metadata: Metadata = {
  description: 'Gym membership and attendance management',
  icons: { apple: '/gym-180.png' },
  appleWebApp: { capable: true, title: 'Gym Portal' },
  manifest: '/manifest.webmanifest',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light" data-accent="iron" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://challenges.cloudflare.com" />
        <meta name="theme-color" content="#0c0d0d" />
      </head>
      <body>
        <PortalProvider>{children}</PortalProvider>
      </body>
    </html>
  )
}

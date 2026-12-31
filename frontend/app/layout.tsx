import type { Metadata } from 'next'
import './globals.css'
import { PortalProvider } from './components/PortalProvider'

const gymName = process.env.GYM_NAME?.trim() || process.env.NEXT_PUBLIC_GYM_NAME?.trim() || ''
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export const metadata: Metadata = {
  title: gymName || 'Gym Portal',
  description: 'Gym membership and attendance management',
  manifest: '/manifest.webmanifest',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="light" data-accent="iron" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#0c0d0d" />
      </head>
      <body>
        <PortalProvider gymName={gymName}>{children}</PortalProvider>
      </body>
    </html>
  )
}

import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Algions Gym',
  description: 'Gym membership and attendance management',
  manifest: '/manifest.webmanifest',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>
}

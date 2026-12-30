import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Algions Gym',
  description: 'Gym membership and attendance management',
  manifest: '/manifest.webmanifest',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><meta name="theme-color" content="#0c0d0d" /></head><body>{children}</body></html>
}

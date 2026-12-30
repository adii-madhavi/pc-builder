import type { Metadata } from 'next'
import './globals.css'
import { AuthProvider } from '@/components/auth-provider'


export const metadata: Metadata = {
  title: 'PC Building Simulator - Design Your Dream Rig',
  description: 'Plan a PC with interactive 3D assembly, compatibility checks, catalog price estimates and saved builds.',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="dark bg-background">
      <body className="font-sans antialiased bg-background text-foreground">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}

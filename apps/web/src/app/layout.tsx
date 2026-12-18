import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { AuthProvider } from '@/lib/auth-context';
import { ThemeProvider } from '@/lib/theme-context';
import { QueryProvider } from '@/lib/query-provider';
import { NavHistoryProvider } from '@/lib/nav-history';
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0A1020',
};

export const metadata: Metadata = {
  title: 'GYM OS — Multi-Tenant Gym Operations',
  description: 'Operations, member CRM, trainers, spend, and billing platform for modern gyms.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'GYM OS',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans bg-[#0A1020] text-[#CDB4DB] antialiased">
        <QueryProvider>
          <ThemeProvider>
            <ToastProvider>
              <AuthProvider>
                <NavHistoryProvider>
                  {children}
                  <PwaInstallPrompt />
                </NavHistoryProvider>
              </AuthProvider>
            </ToastProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}

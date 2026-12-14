import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { AuthProvider } from '@/lib/auth-context';
import { ThemeProvider } from '@/lib/theme-context';
import { QueryProvider } from '@/lib/query-provider';
import { NavHistoryProvider } from '@/lib/nav-history';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'GYM OS — Multi-Tenant Gym Operations',
  description: 'Operations, member CRM, trainers, spend, and billing platform for modern gyms.',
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
                <NavHistoryProvider>{children}</NavHistoryProvider>
              </AuthProvider>
            </ToastProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}

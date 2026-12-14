import { NextRequest, NextResponse } from 'next/server';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://127.0.0.1:4000/api';

const ALLOWED_SITE_PATHS = new Set(['/', '/machines', '/gallery', '/about', '/contact']);

function isPlatformHost(host: string): boolean {
  const h = host.toLowerCase().split(':')[0];
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.endsWith('.localhost') ||
    h === (process.env.NEXT_PUBLIC_PLATFORM_DOMAIN || '').toLowerCase()
  );
}

export async function middleware(req: NextRequest) {
  const host = req.headers.get('host') || '';
  const { pathname } = req.nextUrl;

  if (
    !host ||
    isPlatformHost(host) ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/site/') ||
    !ALLOWED_SITE_PATHS.has(pathname)
  ) {
    return NextResponse.next();
  }

  try {
    const res = await fetch(`${API_BASE}/public/resolve-host?host=${encodeURIComponent(host)}`, {
      next: { revalidate: 60 },
    });
    const json = (await res.json().catch(() => null)) as { data?: { slug?: string | null } } | null;
    const slug = json?.data?.slug;
    if (slug) {
      const target = pathname === '/' ? `/site/${slug}` : `/site/${slug}${pathname}`;
      return NextResponse.rewrite(new URL(target, req.url));
    }
  } catch {
    // Fall through if API is unavailable
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/machines', '/gallery', '/about', '/contact'],
};


import { NextResponse } from 'next/server';

export function middleware(req) {
  const url = new URL(req.url);
  const path = url.pathname;

  if (path.startsWith('/_next') || path === '/favicon.ico' || path === '/logo.svg' || path === '/logo.png') {
    return NextResponse.next();
  }
  if (path === '/login' || path.startsWith('/api/login') || path.startsWith('/api/logout') || path.startsWith('/api/health')) {
    return NextResponse.next();
  }
  if (path.startsWith('/api')) {
    const auth = req.cookies.get('st_auth')?.value;
    if (auth === '1') return NextResponse.next();
    return new NextResponse(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }
  const auth = req.cookies.get('st_auth')?.value;
  if (auth === '1') return NextResponse.next();
  return NextResponse.redirect(new URL('/login', req.url));
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };

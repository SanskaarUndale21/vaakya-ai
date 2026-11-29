import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only: pages without a session cookie go to /login.
 * Real verification (signature, ownership) happens in every route and page.
 */
export function proxy(req: NextRequest) {
  if (!req.cookies.get("vaakya_session")) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/patients/:path*", "/sessions/:path*", "/call/:path*"],
};

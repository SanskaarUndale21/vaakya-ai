import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only: pages without a session cookie go to /login.
 * Real verification (signature, ownership) happens in every route and page.
 */
export function proxy(req: NextRequest) {
  const therapist = req.cookies.get("vaakya_session");
  const patient = req.cookies.get("vaakya_patient");
  const path = req.nextUrl.pathname;
  if (path.startsWith("/patient") && !path.startsWith("/patients")) {
    return patient ? NextResponse.next() : NextResponse.redirect(new URL("/login?as=patient", req.url));
  }
  if (path.startsWith("/call/") && patient) return NextResponse.next();
  if (!therapist && patient) return NextResponse.redirect(new URL("/patient", req.url));
  if (!therapist) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/patient", "/patient/:path*", "/dashboard/:path*","/patients/:path*", "/sessions/:path*", "/call/:path*"],
};

import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const legacyPrefixes = [
    "/app/payments",
    "/app/settlement",
    "/app/marketplace",
    "/app/gateway",
    "/app/workspace",
    "/app/intelligence",
    "/app/activity",
  ];
  if (legacyPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    const target = request.nextUrl.clone();
    target.pathname = "/app/cases";
    target.search = "";
    return NextResponse.redirect(target);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*"],
};

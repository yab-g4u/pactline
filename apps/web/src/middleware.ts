import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/app/playground") {
    const target = request.nextUrl.clone();
    target.pathname = "/app/gateway/playground";
    return NextResponse.redirect(target);
  }

  if (pathname === "/app/payments") {
    const target = request.nextUrl.clone();
    target.pathname = "/app/settlement";
    target.search = "";
    return NextResponse.redirect(target);
  }

  const marketMatch = pathname.match(/^\/app\/marketplace\/([^/]+)$/);
  if (
    marketMatch &&
    marketMatch[1] !== "compare" &&
    marketMatch[1] !== "models" &&
    marketMatch[1] !== "providers"
  ) {
    const target = request.nextUrl.clone();
    target.pathname = `/app/marketplace/providers/${marketMatch[1]}`;
    return NextResponse.redirect(target);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*"],
};

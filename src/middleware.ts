import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function getExpectedHost(request: NextRequest): string | null {
  return (
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.trim() ||
    null
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Same-origin CSRF guard on mutating /api requests
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(request.method)) {
    const originHeader = request.headers.get("origin");
    if (originHeader) {
      try {
        const originHost = new URL(originHeader).host.toLowerCase();
        const expectedHost = getExpectedHost(request)?.toLowerCase();
        if (expectedHost && originHost !== expectedHost) {
          return NextResponse.json(
            { error: "Origem da requisição não autorizada." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Cabeçalho Origin inválido." },
          { status: 403 }
        );
      }
    }
  }

  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // 2. Keep admin, tracker & API routes out of search engine indexes
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/pedido") ||
    pathname.startsWith("/api")
  ) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  // 3. Refresh Supabase Auth session tokens on admin routes
  if (pathname.startsWith("/admin") && isSupabaseConfigured()) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    await supabase.auth.getUser();
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

import { NextRequest, NextResponse } from "next/server";

// ---------------------------------------------------------------------------
// Security note: Move these values to environment variables before deploying
// to a shared or public environment to avoid leaking credentials via source
// control. Use process.env.BASIC_AUTH_USER and process.env.BASIC_AUTH_PASSWORD
// in a .env.local file that is listed in .gitignore.
// ---------------------------------------------------------------------------
const VALID_USERNAME = process.env.BASIC_AUTH_USER ?? "admin";
const VALID_PASSWORD = process.env.BASIC_AUTH_PASSWORD ?? "projxisbig";

const REALM = "Sicherer Bereich";

/**
 * Validates the Basic Auth credentials from the Authorization header.
 * Returns true only when both username and password match exactly.
 */
function isAuthorized(request: NextRequest): boolean {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Basic ")) return false;

  const base64Credentials = authHeader.slice("Basic ".length);

  let decoded: string;
  try {
    decoded = atob(base64Credentials);
  } catch {
    return false;
  }

  // Split only on the first colon – passwords may contain colons.
  const separatorIndex = decoded.indexOf(":");
  if (separatorIndex === -1) return false;

  const username = decoded.slice(0, separatorIndex);
  const password = decoded.slice(separatorIndex + 1);

  return username === VALID_USERNAME && password === VALID_PASSWORD;
}

/**
 * Builds the 401 Unauthorized response that triggers the browser's
 * native Basic Auth dialog.
 */
function unauthorizedResponse(): NextResponse {
  return new NextResponse("Unauthorized", {
    status: 401,
    headers: {
      "WWW-Authenticate": `Basic realm="${REALM}"`,
    },
  });
}

export function proxy(request: NextRequest): NextResponse {
  if (!isAuthorized(request)) {
    return unauthorizedResponse();
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     *  - _next/static  (compiled assets)
     *  - _next/image   (image optimisation endpoint)
     *  - favicon.ico
     *  - public folder files (images, fonts, etc.)
     */
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|otf)).*)",
  ],
};

import {
  convexAuthNextjsMiddleware,
  createRouteMatcher,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";

const isDashboardRoute = createRouteMatcher(["/dashboard"]);
const isAuthRoute = createRouteMatcher(["/auth"]);
const isAppRoute = createRouteMatcher(["/app/(.*)"]);

export default convexAuthNextjsMiddleware(async (request, { convexAuth }) => {
  // App routes are public — skip auth
  if (isAppRoute(request)) return;

  const isAuthenticated = await convexAuth.isAuthenticated();

  if (isDashboardRoute(request) && !isAuthenticated) {
    return nextjsMiddlewareRedirect(request, "/auth");
  }

  if (isAuthRoute(request) && isAuthenticated) {
    return nextjsMiddlewareRedirect(request, "/dashboard");
  }
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

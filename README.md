# ClubSync

Use Node 22+ and npm. Run npm ci. Copy .env.example to .env.local or merge its two settings into your existing environment. Keep DJANGO_API_BASE_URL server-only. APP_ORIGIN must match the exact browser origin, without a trailing slash.

In your configured Django project, apply migrations and run python manage.py runserver 127.0.0.1:8000. In this repository run npm run dev and open http://localhost:3000. The browser only contacts Next.js. No Django CORS changes are required.

## Verification

Run npm run build, npx tsc --noEmit, npm run lint and npm test. Playwright needs Google Chrome installed and ports 3417 and 3418 free. Tests run the production build on localhost with a mock Django server and synthetic credentials. Chrome permits Secure cookies on localhost.

For a live check use an isolated student account. Register, try duplicate details, sign in with each identifier, reload the dashboard after access expiry, then sign out and check Back. Verify Django error shapes, token expiration and any refresh rotation against the deployed API.

## Deployment

Use HTTPS and set APP_ORIGIN explicitly. Keep personalized routes and session responses out of shared caches. Refresh requests coalesce within one server process. Multiple replicas with rotating refresh tokens need shared coordination. Dashboard rendering verifies access with Django. A rejected access token triggers a browser POST to refresh before reloading protected content, so JavaScript is required for renewal.

Sign-out removes this browser's session cookies. Django provides no revocation endpoint. Club and event listings and role-specific navigation await backend support.

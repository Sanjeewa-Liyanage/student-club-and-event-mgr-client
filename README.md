# ClubSync

Use Node 22+ and npm. Run npm ci. Copy .env.example to .env.local or merge its two settings into your existing environment. Keep DJANGO_API_BASE_URL server-only. APP_ORIGIN must match the exact browser origin, without a trailing slash.

In your configured Django project, apply migrations and run python manage.py runserver 127.0.0.1:8000. In this repository run npm run dev and open http://localhost:3000. The browser only contacts Next.js. No Django CORS changes are required.

## Verification

Run npm run build, npx tsc --noEmit, npm run lint and npm test. Playwright needs Google Chrome installed and ports 3417 and 3418 free. Tests run the production build on localhost with a mock Django server and synthetic credentials. Chrome permits Secure cookies on localhost.

For a live check use an isolated student account. Register, try duplicate details, sign in with each identifier, reload the dashboard after access expiry, then sign out and check Back. Verify Django error shapes, token expiration and any refresh rotation against the deployed API.

## Deployment

Use HTTPS and set APP_ORIGIN explicitly. Keep personalized routes and session responses out of shared caches. Refresh requests coalesce within one server process. Multiple replicas with rotating refresh tokens need shared coordination. Dashboard rendering verifies access with Django. A rejected access token triggers a browser POST to refresh before reloading protected content, so JavaScript is required for renewal.

Sign-out removes this browser's session cookies. Django provides no revocation endpoint. Club and event listings and role-specific navigation await backend support.

## User management

Sign in at /login. The dashboard shows Manage users only for the ADMIN role returned by auth/me/. The frontend /admin redirects to /admin/users. Open /admin/users/{id} for account details. The search, role, is_active, page and page_size query parameters preserve list position. Django's own admin remains on its separate origin.

The browser calls GET or POST /api/admin/users and GET, PATCH or DELETE /api/admin/users/{id}. DELETE deactivates the account. Staff access and application role are separate. If a write fails due to connectivity, Retry reads the current record before any further edits.

For live verification use disposable Django accounts with ADMIN, COORDINATOR and STUDENT roles. Check access for each role, then use the admin to edit a separate test account, toggle staff access, deactivate and reactivate it. Restore the initial access settings. The automated suite uses only an in-memory mock API.
## Phase 1

Django must supply id, role, username, email and date_joined on auth/me/. The optional profile is read-only. All three roles can visit /account/change-password. A successful change clears both cookies and requires login again.

Admins can open /admin/users/new or change a role on the detail page. Student creation requires a profile. Changing a role preserves any existing profile. Blocking your own role, staff and status changes is a frontend safeguard enforced by the UI and BFF. Django remains responsible for its own authorization.

Verify locally with disposable accounts, including a staff coordinator and a non-staff admin. Confirm the former gets 403 and the latter can manage users. Change a disposable password and verify old tokens are rejected by Django.


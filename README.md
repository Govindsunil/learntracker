# Learning Tracker

The app stores data in MongoDB through the Node API in `server/index.js`. MongoDB credentials remain on the server and are never sent to the browser.

## Run locally

1. Install dependencies with `npm install`
2. Copy `.env.example` to `.env` and configure MongoDB, the initial owner, and SMTP settings. Use a random `INITIAL_OWNER_SETUP_TOKEN` of at least 32 characters.
3. Set `GEMINI_API_KEY` to a Gemini API key from Google AI Studio to enable the AI tutor. Keep it only in the server-side `.env`; do not put it in frontend code or share it.
4. Set `APP_BASE_URL` to the frontend origin (`http://localhost:5173` for local development) and provide SMTP host, port, user, password, and sender address. Port 465 uses implicit TLS; other ports require STARTTLS.
5. Run `npm run dev`. Vite serves the frontend and proxies `/api` requests to the Node API.

For production, run `npm run build` followed by `npm start`. The Node API serves the built frontend when the `dist` directory is present. Set `NODE_ENV=production`, `APP_BASE_URL` to the HTTPS site origin, and the required MongoDB, SMTP, and AI environment variables in the production environment.

Each account receives its own default achievement records when it is created; existing records are not overwritten.

## Data and access

The app uses one MongoDB database and assigns each record to its signed-in user. Passwords are hashed on the server. After login, the session token is held only in JavaScript memory and sent in the `Authorization` header; it is not saved in cookies, local storage, or session storage. Reloading or closing the page signs you out. MongoDB credentials remain server-side.

Set `INITIAL_OWNER_EMAIL` to your email address and configure a private `INITIAL_OWNER_SETUP_TOKEN` (for example, generate one with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`). This one-time setup creates the only account and assigns existing unowned records to it. Once the account exists, registration is disabled and the app only offers login. Keep the setup token private and remove it from the server environment after initial setup.

Password recovery sends a one-time link using the configured SMTP server. Reset tokens are stored as hashes, expire after one hour, are rate-limited per account and IP, and invalidate existing sessions when used. Email delivery failures are logged by the server; the public response does not reveal whether an email is registered. Configure SMTP credentials only in the server environment.

The AI tutor is limited to 10 requests per account per minute, with counters stored in MongoDB. Login and password-reset throttling by IP is process-local; add edge-level rate limiting if the app is reachable from the internet.

Before hosting publicly:

- Serve the app only over HTTPS and set `NODE_ENV=production` for HSTS and production security headers.
- Restrict MongoDB Atlas network access to the application server, use a least-privilege database user, and enable backups.
- Store MongoDB and Gemini keys in the host's secret manager; never commit `.env`. Rotate any credentials that have been shared or exposed.
- Remove `INITIAL_OWNER_SETUP_TOKEN` after creating the first account.
- Keep personal deployments behind a private network or VPN when possible; the app has no MFA.

The local code review did not test a live deployment. Host configuration, TLS, MongoDB network rules, backups, and provider quota settings must be verified in the target environment.

Subjects can be created from the Subjects page and are also registered automatically when used in entries, goals, schedules, or study sessions. Existing Supabase data is not copied automatically; export it and import records using the app's import feature or a MongoDB migration before switching over. The SQL files under `supabase/migrations` are retained as legacy schema history and are not used by the app.

# Smart To-Do List

A full-stack task manager with an Arabic interface, email sign-in without a
password, automatic priority suggestions, and a Today view based on Riyadh time.

## Run locally

Install Node.js 24 and Docker with Docker Compose. From the root of a fresh
clone, run the following to create the local environment file if it is missing.

    if [ ! -f backend/.env ]; then
      node -e 'const fs = require("node:fs"); const {randomBytes} = require("node:crypto"); const template = fs.readFileSync("backend/.env.example", "utf8"); fs.writeFileSync("backend/.env", template.replace(/^(OTP_SECRET|JWT_SECRET)=$/gm, (_, key) => key + "=" + randomBytes(32).toString("hex")), {flag:"wx", mode:0o600});'
    fi

    docker compose -f compose.yaml -f compose.local.yaml up -d --build --wait

Open the [app](http://localhost:8080/) and the [Mailpit inbox](http://localhost:8026/).
Sign in with test@example.com and enter the latest code from Mailpit.

## Architecture

React, TypeScript, Vite, and Tailwind CSS provide the frontend. Express serves
the API and the built frontend in Docker. PostgreSQL stores users, tasks, and
token hashes. Prisma manages the database schema and migrations. Mailpit
captures email locally. Production email uses Resend.

## Authentication flow

1. POST /auth/request-otp validates the email and sends a six-digit code
   that expires after five minutes. Requests are rate-limited.
2. POST /auth/verify-otp consumes a valid code once and creates the user if
   needed. It returns a 15-minute access JWT and sets a seven-day HttpOnly
   refresh cookie.
3. POST /auth/refresh uses a valid refresh cookie to issue a new access JWT.
4. POST /auth/logout revokes the refresh token and clears its cookie.

## Task features

Create, list, edit, and delete tasks. When no priority is selected, the app
suggests one using the due date and urgency keywords. The Today view shows
unfinished tasks due today, ordered by priority and then due time.

## Verify locally

Check the [database health endpoint](http://localhost:8080/health/db).
Sign in and create a task due today with automatic priority. Verify that it
appears in Today, then mark it complete and check that it disappears from
Today. Refresh the page while signed in, then sign out and refresh again.

## Screenshots

![Sign-in screen](docs/screenshots/sign-in.png)

![Email verification screen](docs/screenshots/verify-email.png)

![Task dashboard](docs/screenshots/tasks.png)

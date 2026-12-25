# THE ARCHIVE

A responsive photography archive built with Express and vanilla HTML/CSS/JavaScript.

## Local development

1. Copy `.env.example` to `.env`.
2. Set a strong `ADMIN_PASSWORD` and `SESSION_SECRET`.
3. Install dependencies with `npm.cmd install` (Windows) or `npm install`.
4. Run `npm start` and open `http://localhost:3000`.

## GitHub private repository storage

Set `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, and optionally `GITHUB_BRANCH`.
The token must be server-only and needs contents:write access to the configured repository.
Never place it in `public/`, `public/app.js`, or browser environment variables.

Archive metadata is stored in `data/archive.json`. Uploaded originals are committed under
`originals/` and display derivatives under `optimized/`. Public visitors receive files through
the Express server; the private repository and GitHub credential are not exposed to browsers.

For production, use HTTPS, a persistent session store, and a managed secret environment.

# Netlify deployment

This site uses Netlify Functions and GitHub-backed storage. It is not a static-only
deployment: the owner dashboard, uploads and private-media proxy require Functions.

## Repository deploy

1. Push this repository to GitHub.
2. In Netlify, choose **Add new project > Import an existing project**.
3. Select the repository.
4. Build settings:
   - Build command: `npm run netlify:build`
   - Publish directory: `public`
   - Functions directory: `netlify/functions`

## Required environment variables

Set these in Netlify under **Project configuration > Environment variables**:

- `ADMIN_PASSWORD`
- `SESSION_SECRET`
- `GITHUB_TOKEN`
- `GITHUB_OWNER=anatomistohio1-cell`
- `GITHUB_REPO=photos-`
- `GITHUB_BRANCH=main`

Use a fine-grained PAT with Contents read/write access to the configured repository.
Never add `GITHUB_TOKEN` to `public/` or commit it to Git.

## Limits

- Netlify Functions commonly have request limits and ephemeral execution; the 6 MB
  request limit may require uploading photographs individually or in small batches.
- GitHub API writes are not suitable for large concurrent upload traffic.
- For production-scale/original photography, use object storage and a CDN instead.

## ZIP/manual deploy

A source ZIP is suitable for transfer, review or Netlify CLI. Netlify manual drag-and-drop
publishes static files and does not provide the configured Functions/API in the same way
as a Git-connected or CLI build. For a complete deploy, use Git-connected deployment or
Netlify CLI:

```sh
npx netlify-cli deploy --build --prod
```

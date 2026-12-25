# THE ARCHIVE — Agent handoff

## Purpose

Continue THE ARCHIVE website on Netlify. Preserve existing public content and
owner authentication; do not replace real photography with placeholders.

## Current verified state

- Public Express/Netlify API login works.
- Project create/save/delete API calls work.
- Photograph upload API returns success and GitHub writes metadata/files.
- Public `/optimized/...` and `/originals/...` redirect routes return 404.
- Direct media Function calls need verification and should be used by the frontend
  until redirects are confirmed.
- Steam folder contains 82 screenshots:
  `C:\Program Files (x86)\Steam\userdata\1895651109\760\remote\2698940\screenshots`
- Screenshots group by filename date into 13 date groups.
- Instagram account is signed in in the browser session:
  `anatomist_ohio_18`
- Mobile-only items are not available locally yet.

## Highest priority

1. Make media visible.
   - Prefer direct `/.netlify/functions/media/optimized/...` and
     `/.netlify/functions/media/originals/...` URLs.
   - The media Function must fetch GitHub Contents JSON, base64-decode
     `content`, and set the correct image MIME type.
   - Test cover, optimized photograph and original download.
   - Only then rely on public `/optimized/...` redirects.

2. Publish the latest repository source.
   - Site: `anatomist-virtualphotography`
   - Repository: `anatomistohio1-cell/photos-`
   - Branch: `main`
   - Netlify production deploy credits/permissions must permit publishing.

3. Complete bulk import.
   - Start with 13 date groups from the Steam folder.
   - Upload 3 photographs per request to stay below Netlify limits.
   - Do not duplicate existing projects/photos.
   - Add project titles/descriptions and categories in a review pass.

## Steam date groups

- 20261130: 1
- 20261205: 4
- 20261210: 7
- 20261212: 6
- 20261213: 4
- 20261215: 4
- 20261217: 14
- 20261218: 3
- 20261219: 10
- 20261221: 8
- 20261222: 2
- 20261223: 18
- 20261224: 1

## Required Netlify variables

- `ADMIN_PASSWORD`
- `SESSION_SECRET`
- `GITHUB_TOKEN`
- `GITHUB_OWNER=anatomistohio1-cell`
- `GITHUB_REPO=photos-`
- `GITHUB_BRANCH=main`

Never commit or print `GITHUB_TOKEN` or passwords.

## Verification checklist

- Login 200 and owner dashboard opens.
- Project create/save 200.
- Photograph upload 201.
- Archive metadata contains image paths.
- GitHub repository contains optimized/original files.
- Direct media Function returns correct MIME and image bytes.
- Public frontend cover/gallery render images.
- Original download works.
- Project delete removes metadata/assets.
- Photograph delete removes metadata/assets.

## Bulk import script

[scripts/bulk-upload-steam.js](scripts/bulk-upload-steam.js) exists. It requires
`ARCHIVE_PASSWORD` and `STEAM_SCREENSHOTS` environment variables. Rerunning it
may duplicate unless live archive de-duplication is checked first.

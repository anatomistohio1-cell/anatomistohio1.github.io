# THE ARCHIVE — Deployment and upload status

## Current result

- Public site: reachable.
- Login: working.
- Project save/delete: working.
- Photograph upload: working; 82 local Steam screenshots are imported into
  13 date projects.
- GitHub storage: working.
- Public media routes: not working (`/optimized/...` and `/originals/...` return 404).

## Immediate blocker

Netlify is serving a deployed media Function that still returns
`application/vnd.github.raw+json` instead of browser image MIME types, and the
public redirect routes are not resolving to media correctly.

The repository source has a direct media Function approach and frontend media URL
helpers, but the latest source must be published to Netlify.

## Next publish

1. Restore/publish production credits if Netlify reports production deploys paused.
2. Publish the latest GitHub `main` deploy for the repository.
3. Verify direct function:
   `/.netlify/functions/media/optimized/<filename>`
4. Verify public redirect:
   `/optimized/<filename>`
5. If redirect remains 404, keep frontend on direct media Function URLs and
   troubleshoot redirects separately.

## Bulk import

The 82 screenshots have been split into 13 projects based on filename date:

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

Before these projects are considered complete, review titles/categories and
add descriptions/stories in the owner dashboard.

## Instagram

Instagram session is signed in and profile `anatomist_ohio_18` is accessible.
The 23-item import should be based on your final post/category mapping, not
assumed from Steam dates. Mobile-only files remain to be added later.

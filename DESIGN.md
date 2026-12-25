# THE ARCHIVE — Design Direction

## Design intent

THE ARCHIVE should feel like entering a quiet, private photographic exhibition:
editorial, cinematic, tactile and unhurried. The interface should act as a frame,
not a destination. It must never resemble a social feed or a commercial stock
site.

The dominant hierarchy is:

1. Photography
2. Project and photograph titles
3. Story and contextual metadata
4. Navigation and controls

## Visual system

### Color

- Near-black: `#080808`
- Charcoal: `#111111`
- Elevated charcoal: `#171717`
- Subtle border: `#303030`
- Primary text: `#F1F1ED`
- Secondary text: `#AAA9A4`
- Warm paper: `#D4D4CF` (optional closing/about section)

Use a monochrome interface. Any photograph supplies the color. Avoid accent
colors and decorative gradients.

### Typography

- Editorial/headings: a graceful contemporary serif (initial implementation:
  Georgia, or a later licensed/hosted equivalent).
- Interface: modern geometric or grotesk sans serif (initial implementation:
  Arial/Helvetica, or a later system-neutral equivalent).

Recommended scale:

- Display: clamp(52px, 8.5vw, 132px)
- Page heading: clamp(42px, 6vw, 84px)
- Project title: 30–44px
- Photograph title: 18–24px
- Body: 16–18px
- Metadata/control: 11–12px, uppercase with tracked spacing

Keep line lengths measured and leave generous negative space. Avoid
oversized all-caps body copy.

### Layout

- 4vw desktop page gutters
- 20px mobile gutters
- Sticky, low-profile header
- Full-width or asymmetric project grid
- Gallery with sparse editorial arrangements rather than uniform thumbnails
- One consistent photograph never cropped differently on repeated displays
- Preserve original aspect ratios in photograph cards and lightbox

## Core pages

### Home

- Compact masthead and introduction
- Featured projects
- Search and category filters
- Recent photographs
- Short archive/about statement
- No hero image unless it is directly part of a featured project

The homepage introduction should establish the archive, not introduce a
marketing-style portfolio proposition.

### Projects index

- Editorial project list/grid
- Cover, title, date, category and short description
- Search and category filtering
- No card-heavy “dashboard” treatment

### Project page

Route: `/projects/{slug}`

Sections:

1. Project title and metadata
2. Cover image or opening photograph
3. Short description
4. Long project story
5. Photograph gallery

The project story should be readable and separated from the photographs.
Photograph captions remain close to or within the lightbox for context.

### Photograph lightbox

- Large image in original aspect ratio
- Previous/next photograph controls
- Caption, location and shooting notes
- Clear original/download control
- Keyboard Escape, arrow navigation and focus return
- Mobile close and download controls remain reachable

### Gallery

- Searchable collection of recent/public photographs
- Sparse responsive masonry or editorial columns
- Avoid uniform social-grid density

### About

- A concise statement of the archive's purpose and evolution
- Contact or credits only if requested
- No résumé-like portfolio chrome

## Admin dashboard

Owner-only and visually separate from the public exhibition. Use restrained
forms and tables, not marketing components.

Minimum surfaces:

- Project list/create/edit/delete
- Project cover
- Project fields: title, date, category, description and story
- Photograph upload and metadata editing
- Photograph delete and reorder
- Publish/draft status

Private authentication should never appear as public navigation.

## Responsive behavior

### Desktop

- Wide photography with 4vw gutters
- Asymmetric project presentation
- Header navigation remains visible
- Lightbox uses a near full-viewport stage

### Tablet

- 2–3 column gallery depending on available width
- Projects collapse to larger cards
- Header remains compact

### Mobile

- 20px gutters
- Single-column primary content
- Compact menu
- Full-width photographs
- Lightbox metadata below the image
- Download control always visible

## Interaction

- Transitions are brief and subtle
- Use opacity and very small spatial changes only
- No parallax, spinning loaders or entrance sequences
- Lazy-load photographs and provide explicit loading/error states
- Respect `prefers-reduced-motion`

## Accessibility

- Text and icons meet readable contrast
- Keyboard-operable navigation and controls
- Visible focus states
- Dialog semantics and focus management
- Image alternative text
- Controls have comfortably sized targets
- Downloads remain usable on desktop and mobile
- Status and error messages are announced where appropriate

## Image handling

- Store originals separately from display derivatives
- Public display derivatives should be responsive and lazy-loaded
- Preserve aspect ratio
- Prefer high-quality WebP/AVIF derivatives with JPEG fallback
- Original download must be available where present
- Browser download behavior must fall back safely on mobile

## Explicitly avoided

- Likes, follower counts or social reactions
- Commercial stock-shopping language
- Heavy cards and repeated boxed modules
- Excessive shadows, glass effects and gradients
- Constant animation
- Aggressive newsletter/pop-up patterns
- Cropping every image into identical cards

## Wireframe content hierarchy

### Home

```text
[ THE ARCHIVE ]             Home Projects Gallery About

Observations of motion,
machines & imagined worlds.
Short introduction.

FEATURED PROJECTS  [Search] [All Automotive Games Real-world]
[large project cover] [smaller project cover]
[project title/date/category/description]

RECENT PHOTOGRAPHS
[editorial photograph columns]

[Short statement about the archive]
```

### Project

```text
Project title
Date / Category

[opening cover photograph]

Description

Project story

Photographs
[wide] [portrait] [wide]

[lightbox overlay]
```

### Admin

```text
THE ARCHIVE / Owner

Projects | Photographs

Project list
[Edit] [Delete] [Open]

Create/edit project
[+] New project slot

[Project title section]
[Image holder / choose cover]

Photographs
[+ Add multiple photographs]
[drag reorder] [edit] [delete]

Small project description
```

#### Create-project slot

- A project-list slot includes a visible `+` action for creating a project.
- Selecting `+` opens a focused create-project surface.
- The project title occupies its own distinct section above the cover-image
  placement; it is not a label overlaid on the image.
- The cover-image holder appears directly below the title section.
- The cover/image area is presented prominently below the title.
- Below the cover area, the owner can select or drop multiple project photographs.
- The layout may show selected photographs as small ordered thumbnails.
- The short project description appears last, below the photograph-management area.
- Project date, category and longer story remain available in the form but may be
  placed in a secondary/details section to keep the primary flow uncluttered.

This layout is for owner-only project creation/editing. The public project page
should still follow the editorial hierarchy described above: title and metadata,
opening photograph, description, story and gallery.

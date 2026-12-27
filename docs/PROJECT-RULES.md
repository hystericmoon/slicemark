# Project rules

Read this before changing anything in this repo.

## Addresses

- Slicemark lives at `https://slicemark.hahostudio.id/`: landing page at `/`, editor at `/studio`.
- Never go back to `slicemark.vercel.app` or any `.vercel.app` or `.github.io` address.
- Public contact email: `mail@hahostudio.id`. Never put a personal email address on a page.

Other Haho Studio sites, if a link is needed:

| Site | Address |
| --- | --- |
| Haho Studio | `https://hahostudio.id/` |
| Active Design | `https://activedesign.id/` |
| Learn | `https://learn.hahostudio.id/` |
| Adwam | `https://adwam.hahostudio.id/` |
| OpenRefs | `https://openrefs.hahostudio.id/` |
| Fontainer | `https://fontainer.hahostudio.id/` |
| Prism | `https://prism.hahostudio.id/` |
| Strato | `https://strato.hahostudio.id/` |
| Whittle | `https://whittle.hahostudio.id/` |
| Cellar | `https://cellar.hahostudio.id/` |
| Samar | `https://samar.hahostudio.id/` |
| cRust | `https://crust.hahostudio.id/` |

## Don't undo

- The canonical, `og:` and `twitter:` addresses in `index.html`.
- The security headers in `vercel.json`. They block camera, microphone and location, so a feature that needs one has to be agreed first.
- `public/robots.txt` and `public/sitemap.xml`.

## Files

- Keep `bun.lock`. Never commit `package-lock.json`.
- Never commit `PROGRESS.md`, keys or `.env` files. This repo is public.
- Astryx is gone. Don't add `@astryxdesign/*` or another component library back. Colours, corners and shadows are in `src/index.css`, and their class names in `src/theme.css`.

## After a visible change

If the landing page or editor looks different, say so at the end of the work, because the screenshots on `hahostudio.id` need to be taken again.

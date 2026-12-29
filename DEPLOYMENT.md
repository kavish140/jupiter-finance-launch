# Cloudflare Pages SSR

The `ssr` branch renders HTML per request with React and React Router in a Pages advanced-mode Worker. Vite builds the browser assets and the standalone `dist/_worker.js`. The Worker embeds the hashed HTML template, renders route metadata, and passes only public query results to React for hydration. Static assets bypass rendering via the generated `dist/_routes.json`.

## Local development

Use Node 24 and the repository's installed dependencies. Run `npm run dev` for browser-only Vite hot reload. To run the actual Pages application, run `npm run build` followed by `npm run preview` and visit http://127.0.0.1:8788. Rebuild after source changes.

## Configuration

Keep the website's existing **public build settings** in the build environment or an ignored local environment file.

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` supply anonymous access to public posts and videos. These must refer to the same Jupiter project in both builds.
- `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID` and `VITE_EMAILJS_PUBLIC_KEY` configure the existing browser forms.

Do not put server keys or real passwords into Vite variables. Public values are compiled into the browser. No database migration or change to Supabase permissions is part of this branch.

## Administrator access

Use the Pages emulator or preview for /admin. The Vite-only server does not provide /api/admin. Sign in with a confirmed Supabase Auth email and password. An authorized project administrator must grant the approved account the boolean `jupiter_admin: true` in **app_metadata** using the Supabase Admin API in a trusted environment. Preserve other metadata. Never grant access through user_metadata. Sign in again after role changes.

SSR always renders the locked page. The browser restores the Auth session from tab session storage after hydration. The Worker checks the token with Auth and verifies the role on every admin request. The post and video lists show the public catalog using the site's anonymous read permissions. Private application reads and all changes use the signed-in user's token. Admin responses are private and uncached.

Before production, verify RLS and grants directly in Jupiter. Public visitors need published content reads and application submission only. Restrict applicant reads, status updates and content mutations to authorized administrators. The Worker cannot enforce policies for clients calling Supabase directly. Confirm the approved user can sign in, reload, access each tab and sign out on preview.

## Local verification

1. Run `npm run typecheck` and `npm test`.
2. Run `npm run build -- --fixture` to make a local-only build. Keep `npm run preview` running in one terminal.
3. Run `npm run test:ssr` in another terminal. It serves fake public data on loopback port 9834, verifies response HTML and SEO, then exercises hydration, forms and admin sessions in Chromium. Email requests are intercepted.
4. Stop the preview. Rebuild with real public build settings before publishing. Never deploy the fixture build.

## Branch preview

Branch aliases and deployment hashes under *.jupiterfastfinance.pages.dev receive noindex, nofollow via the Worker and HTML metadata. The production domain and bare Pages hostname keep the existing route directives. Preview URLs remain publicly accessible.

Build from the repository root with `npm run build`. The publish directory is `dist`. For the existing direct-upload Pages project, a preview can be uploaded with `npx wrangler@4 pages deploy dist --project-name jupiterfastfinance --branch ssr` after verifying the project production branch is still `main`. GitHub Pages cannot execute this Worker. Do not publish this output through the legacy static deployment workflow. Keep the production branch and domain unchanged until a separate cutover.

Check direct links, the dynamic sitemap, a published article, the original forms and an authorized admin session on preview. Published posts are queried at request time. A missing article redirects to the blog. Unknown paths return 404, and article database outages return a temporary 503.

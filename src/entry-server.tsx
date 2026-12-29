import { adminRequest } from "./admin-server";
import { isPreview, PreviewContext } from "./lib/preview";
import { renderToReadableStream } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { matchPath } from "react-router-dom";
import { HelmetProvider, type HelmetServerState } from "react-helmet-async";
import { dehydrate } from "@tanstack/react-query";
import App, { createQueryClient, pages, redirects } from "./App";
import { articleQuery, postsQuery, scriptJson, videosQuery } from "./lib/public-content";
import { hasPublicDatabase } from "./lib/supabase";

declare const __HTML_TEMPLATE__: string;
type Env = { ASSETS: { fetch(request: Request): Promise<Response> } };
const origin = "https://jupiterfastfinance.com";
const publicPaths = Object.keys(pages).filter(path =>
  !["*", "/admin", "/blog/:slug", "/lp/msme-loan-ad"].includes(path)
);

async function sitemap() {
  const urls = [...publicPaths];
  if (hasPublicDatabase) {
    const posts = await createQueryClient().fetchQuery(postsQuery());
    urls.push(...posts.map(post => "/blog/" + encodeURIComponent(post.slug)));
  }
  const entries = urls.map(path => "<url><loc>" + origin + path + "</loc></url>");
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    entries.join("\n") + "</urlset>", { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}

async function render(url: URL) {
  const path = url.pathname.replace(/\/+$/, "").toLowerCase() || "/";
  if (path === "/sitemap.xml") return sitemap();
  if (Object.prototype.hasOwnProperty.call(redirects, path)) {
    const destination = new URL(redirects[path], url.origin);
    destination.search = url.search;
    return Response.redirect(destination.href, 301);
  }

  const client = createQueryClient();
  const article = matchPath("/blog/:slug", url.pathname);
  const found = Boolean(article) || Object.keys(pages).includes(path);
  if (article) {
    if (!hasPublicDatabase) throw new Error("Missing database configuration");
    let slug: string;
    try { slug = decodeURIComponent(article.params.slug!); }
    catch { return new Response("Malformed article URL", { status: 400 }); }
    const { post } = await client.fetchQuery(articleQuery(slug));
    if (!post) return Response.redirect(new URL("/blog", url.origin).href, 302);
  } else if (hasPublicDatabase && path === "/blog") {
    await client.fetchQuery(postsQuery());
  } else if (hasPublicDatabase && found && !["/admin", "/careers", "/privacy-policy", "/disclaimer",
    "/terms-and-conditions", "/lp/msme-loan-ad"].includes(path)) {
    await Promise.all([
      client.prefetchQuery(videosQuery),
      path === "/" && client.prefetchQuery(postsQuery(6)),
    ]);
  }

  const context: { helmet?: HelmetServerState | null } = {};
  const stream = await renderToReadableStream(
    <HelmetProvider context={context}>
      <StaticRouter location={url.pathname + url.search}>
        <PreviewContext.Provider value={isPreview(url.hostname)}>
          <App client={client} />
        </PreviewContext.Provider>
      </StaticRouter>
    </HelmetProvider>
  );
  // Wait for the lazy route before extracting its Helmet tags.
  await stream.allReady;
  const body = await new Response(stream).text();
  const head = context.helmet!;
  const metadata = [head.title, head.meta, head.link, head.script].join("\n");
  const state = '<script id="page-data" type="application/json">' + scriptJson(dehydrate(client)) + "</script>";
  const html = __HTML_TEMPLATE__.replace(/<!--ssr-(head|body)-->/g, (_, slot) =>
    slot === "head" ? metadata + state : body);
  return new Response(html, {
    status: found ? 200 : 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": path === "/admin" ? "private, no-store" : "no-cache",
    },
  });
}

export default {
  async fetch(request: Request, env: Env) {
    const response = await route(request, env);
    if (!isPreview(new URL(request.url).hostname)) return response;
    const preview = new Response(response.body, response);
    preview.headers.set("X-Robots-Tag", "noindex, nofollow");
    return preview;
  },
};

async function route(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/admin") return adminRequest(request);
    if (url.pathname.startsWith("/assets/") ||
        /\.(png|jpg|svg|ico|txt|woff2?)$/i.test(url.pathname)) return env.ASSETS.fetch(request);
    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    try {
      const response = await render(url);
      return request.method === "HEAD" ? new Response(null, response) : response;
    } catch {
      console.error("Page rendering failed");
      return new Response("Temporarily unavailable", {
        status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" },
      });
    }
}

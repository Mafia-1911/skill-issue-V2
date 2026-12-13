// Prerenders the landing page into dist/index.html (for search engines and a
// fast first paint) and keeps the empty shell as dist/app.html, which serves
// every other route. Also writes robots.txt, plus sitemap.xml and canonical
// tags when the public URL is known (SITE_URL, or Vercel's production URL).
// Run after `vite build` and `vite build --ssr src/entry-server.tsx --outDir dist-ssr`.

import { readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dist = resolve("dist");
const ssrEntry = resolve("dist-ssr/entry-server.js");

const { render } = (await import(pathToFileURL(ssrEntry).href)) as { render: (url: string) => string };
const shell = await readFile(resolve(dist, "index.html"), "utf8");
if (!shell.includes('<div id="root"></div>')) throw new Error("dist/index.html has no empty #root to fill");

const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = (process.env.SITE_URL || (vercelUrl ? `https://${vercelUrl}` : "")).replace(/\/+$/, "");

let page = shell.replace('<div id="root"></div>', `<div id="root">${render("/")}</div>`);
if (siteUrl) {
  page = page.replace(
    "</head>",
    `  <link rel="canonical" href="${siteUrl}/" />\n    <meta property="og:url" content="${siteUrl}/" />\n    <meta property="og:image" content="${siteUrl}/og-image.png" />\n    <meta name="twitter:image" content="${siteUrl}/og-image.png" />\n  </head>`,
  );
}

await writeFile(resolve(dist, "app.html"), shell);
await writeFile(resolve(dist, "index.html"), page);

const robots = ["User-agent: *", "Allow: /", "Disallow: /api/", ""];
if (siteUrl) {
  robots.push(`Sitemap: ${siteUrl}/sitemap.xml`, "");
  const urls = ["/", "/auth"].map((p) => `  <url><loc>${siteUrl}${p}</loc></url>`).join("\n");
  await writeFile(
    resolve(dist, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  );
}
await writeFile(resolve(dist, "robots.txt"), robots.join("\n"));
await rm(resolve("dist-ssr"), { recursive: true, force: true });

console.log(`[prerender] landing page → dist/index.html (${(page.length / 1024).toFixed(0)} KB)${siteUrl ? ` for ${siteUrl}` : ""}`);

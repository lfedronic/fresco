// safe_preview.js
//
// Usage:
//   node safe_preview.js <url>
// Example:
//   node safe_preview.js https://www.theatlantic.com/ideas/2025/11/cryptocurrency-economy-financial-crisis/684960/

import fs from "node:fs/promises";
import { JSDOM } from "jsdom";

// ---------- Helpers ----------

function getMetaContent(doc, prop) {
  const el =
    doc.querySelector(`meta[property="${prop}"]`) ||
    doc.querySelector(`meta[name="${prop}"]`);
  return el ? el.getAttribute("content") : null;
}

function getHeroImageUrl(doc) {
  let url =
    getMetaContent(doc, "og:image") ||
    getMetaContent(doc, "twitter:image") ||
    null;

  if (url) return url;

  // Fallback: first <img> in <article> or <main> (best-effort only)
  const candidates = doc.querySelectorAll("article img, main img");
  for (const img of candidates) {
    const src = img.getAttribute("src");
    if (src && !src.startsWith("data:")) {
      return src;
    }
  }

  return null;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------- Main ----------

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("Usage: node safe_preview.js <url>");
    process.exit(1);
  }

  console.log(`Fetching (safe preview): ${url}`);

  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:118.0) Gecko/20100101 Firefox/118.0",
    },
  });

  if (!res.ok) {
    console.error(`HTTP error ${res.status}`);
    process.exit(1);
  }

  const html = await res.text();

  const dom = new JSDOM(html, { url });
  const doc = dom.window.document;

  const title =
    getMetaContent(doc, "og:title") ||
    doc.title?.trim() ||
    "Untitled article";

  const description =
    getMetaContent(doc, "og:description") ||
    getMetaContent(doc, "description") ||
    getMetaContent(doc, "twitter:description") ||
    "No description available for this article.";

  const heroImageUrl = getHeroImageUrl(doc);

  console.log("----- Safe preview -----");
  console.log("Title:", title);
  console.log("Hero image:", heroImageUrl);
  console.log("Description:\n", description);
  console.log("------------------------");

  const descriptionHtml = `<p>${escapeHtml(description)}</p>`;

  const outputHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Safe Preview: ${escapeHtml(title)}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      max-width: 720px;
      margin: 40px auto;
      padding: 0 16px;
      line-height: 1.6;
    }
    .card {
      border: 1px solid #ddd;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 4px 18px rgba(0,0,0,0.06);
    }
    .card h1 {
      font-size: 24px;
      margin: 0 0 12px;
    }
    .card img {
      max-width: 100%;
      display: block;
      border-radius: 8px;
      margin: 12px 0 16px;
    }
    .source-url {
      font-size: 12px;
      color: #666;
      margin-top: 8px;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(title)}</h1>
    ${
      heroImageUrl
        ? `<img src="${heroImageUrl}" alt="Hero image" />`
        : "<!-- no image -->"
    }
    <div class="preview-text">
      ${descriptionHtml}
    </div>
    <div class="source-url">
      Source: <a href="${url}">${escapeHtml(url)}</a>
    </div>
  </div>
</body>
</html>`;

  await fs.writeFile("safe_preview.html", outputHtml, "utf8");
  console.log("Wrote safe_preview.html – open it in your browser to see the card.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


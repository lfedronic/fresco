// preview.js
//
// Usage:
//   node preview.js <url>
// Example:
//   node preview.js https://www.theatlantic.com/ideas/2025/11/cryptocurrency-economy-financial-crisis/684960/

import fs from "node:fs/promises";
import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";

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

  // Fallback: first reasonably large image in <article> or <main>
  const candidates = doc.querySelectorAll("article img, main img");
  for (const img of candidates) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w >= 400 && h >= 250) {
      return img.src;
    }
  }

  return null;
}

function getFirstParagraphsFromArticleContent(articleContentHtml, maxParas = 2) {
  const dom = new JSDOM(articleContentHtml);
  const doc = dom.window.document;
  const paras = Array.from(doc.querySelectorAll("p"));

  const blacklist = ["subscribe", "sign in", "free trial", "newsletter"];
  const picked = [];

  for (const p of paras) {
    const text = p.textContent.replace(/\s+/g, " ").trim();
    if (text.length < 60) continue; // skip very short / caption-like stuff

    const lower = text.toLowerCase();
    if (blacklist.some((b) => lower.includes(b))) continue;

    picked.push(p);
    if (picked.length >= maxParas) break;
  }

  if (picked.length === 0) return { html: "", text: "" };

  const html = picked.map((p) => p.outerHTML).join("\n");
  const text = picked.map((p) => p.textContent.trim()).join("\n\n");
  return { html, text };
}

// ---------- Main ----------

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error("Usage: node preview.js <url>");
    process.exit(1);
  }

  console.log(`Fetching: ${url}`);

  const res = await fetch(url, {
    headers: {
      // Some sites behave nicer with a non-bot UA
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:118.0) Gecko/20100101 Firefox/118.0",
    },
  });

  if (!res.ok) {
    console.error(`HTTP error ${res.status}`);
    process.exit(1);
  }

  const html = await res.text();

  // JSDOM needs the URL so relative links are resolved correctly
  const dom = new JSDOM(html, { url });
  const doc = dom.window.document;

  // Use Readability to get article
  const reader = new Readability(doc);
  const article = reader.parse();

  if (!article) {
    console.error("Readability could not parse an article from this page.");
    process.exit(1);
  }

  const title =
    getMetaContent(doc, "og:title") ||
    article.title ||
    doc.title ||
    "Untitled article";

  const heroImageUrl = getHeroImageUrl(doc);
  const { html: previewHtml, text: previewText } =
    getFirstParagraphsFromArticleContent(article.content, 2);

  console.log("----- Extracted preview -----");
  console.log("Title:", title);
  console.log("Hero image:", heroImageUrl);
  console.log("Preview text:\n", previewText);
  console.log("-----------------------------");

  // Build a simple static preview HTML
  const outputHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Preview: ${escapeHtml(title)}</title>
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
      ${previewHtml || "<p><em>No preview paragraphs could be extracted.</em></p>"}
    </div>
    <div class="source-url">
      Source: <a href="${url}">${escapeHtml(url)}</a>
    </div>
  </div>
</body>
</html>`;

  await fs.writeFile("preview.html", outputHtml, "utf8");
  console.log("Wrote preview.html – open it in your browser to see the card.");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});


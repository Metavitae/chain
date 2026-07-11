const cheerio = require("cheerio");
const { fetchUrl } = require("./webfetch");

// Every check below is deterministic pattern/keyword matching, per K.shing's
// explicit requirement (2026-07-10_kshing-webfetch-requirements.md): this is
// not an AI judgment call ("does this page have pricing?") because that can
// be wrong or inconsistently phrased - it's the same rule-based logic their
// own audit.py already runs standalone, so results are reproducible and feed
// straight into their PDF template as structured data, not prose.

const PRICE_PATTERN = /\$\s?\d/;
const PRICE_KEYWORDS = ["precio", "cotiza", "tarifa", "costo"];
const FAQ_KEYWORDS = ["preguntas frecuentes", "faq"];
const SERVICE_AREA_KEYWORDS = ["zona de servicio", "cobertura", "colonias"];
const REVIEW_KEYWORDS = ["reseña", "resena", "testimonio", "opiniones"];

function textIncludesAny(text, keywords) {
  return keywords.some((kw) => text.includes(kw));
}

function checkPricing(text) {
  return PRICE_PATTERN.test(text) || textIncludesAny(text, PRICE_KEYWORDS);
}

function checkFaq(text) {
  return textIncludesAny(text, FAQ_KEYWORDS);
}

function checkStructuredData($) {
  return $("script[type='application/ld+json']").length > 0 || $("[itemtype]").length > 0;
}

function checkServiceArea(text) {
  return textIncludesAny(text, SERVICE_AREA_KEYWORDS);
}

function checkReviews(text) {
  return textIncludesAny(text, REVIEW_KEYWORDS);
}

// Best-effort business name for the scorecard: page title, falling back to
// og:site_name, then a JSON-LD "name" field, then just the hostname.
function extractName($, url) {
  const title = $("title").first().text().trim();
  if (title) return title;

  const ogSiteName = $("meta[property='og:site_name']").attr("content");
  if (ogSiteName) return ogSiteName.trim();

  let jsonLdName = null;
  $("script[type='application/ld+json']").each((_, el) => {
    if (jsonLdName) return;
    try {
      const data = JSON.parse($(el).contents().text());
      const node = Array.isArray(data) ? data[0] : data;
      if (node && typeof node.name === "string") jsonLdName = node.name;
    } catch {
      // malformed JSON-LD on the page - not our problem, skip it
    }
  });
  if (jsonLdName) return jsonLdName;

  return new URL(url).hostname;
}

// Runs K.shing's 5-signal audit against a single URL. Returns exactly the
// shape their PDF pipeline expects: business name, url, a 0-100 score, and
// true/false per check - no prose anywhere in the result.
async function auditUrl(rawUrl) {
  const { finalUrl, html, fetchedAt } = await fetchUrl(rawUrl);
  const $ = cheerio.load(html);
  const text = $("body").text().replace(/\s+/g, " ").toLowerCase().trim();

  const checks = {
    pricing: checkPricing(text),
    faq: checkFaq(text),
    structuredData: checkStructuredData($),
    serviceArea: checkServiceArea(text),
    reviews: checkReviews(text),
  };

  const passed = Object.values(checks).filter(Boolean).length;
  const score = Math.round((passed / Object.keys(checks).length) * 100);

  return {
    name: extractName($, finalUrl),
    url: finalUrl,
    fetchedAt,
    score,
    checks,
  };
}

module.exports = { auditUrl };

// Extension point for free public industry/context sources — INEGI / datos.gob.mx
// for Mexico, Census/BLS for the US, etc. Intentionally returns null (no match)
// rather than a fabricated or unverified API call: a hollow nominal match is
// treated the same as no match, and a wrong guess at an endpoint is worse than
// an honest "nothing here yet."
//
// To wire in a real source: implement one lookup function per source below,
// have it return either a short string of real, cited context or null, and
// have lookupIndustryContext() try them in order, starting from the user's
// own location, before falling through to the caller's own stated details.
// Verify each endpoint against current provider docs — these change.

async function lookupINEGI({ location, domain }) {
  return null; // TODO: wire to datos.gob.mx / INEGI once endpoint + fields are verified
}

async function lookupCensusBLS({ location, domain }) {
  return null; // TODO: wire to Census/BLS API once endpoint + fields are verified
}

async function lookupIndustryContext({ location, domain }) {
  if (!location && !domain) return null;

  const isMexico = /(mexico|méxico|cdmx|guadalajara|monterrey|puebla|mx)\b/i.test(location || "");
  const sources = isMexico ? [lookupINEGI] : [lookupCensusBLS, lookupINEGI];

  for (const source of sources) {
    const result = await source({ location, domain });
    if (result) return result;
  }
  return null;
}

module.exports = { lookupIndustryContext };

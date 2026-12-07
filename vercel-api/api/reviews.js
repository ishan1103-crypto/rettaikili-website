/* Google reviews, fetched here rather than in the browser.

   The Places API key must stay on the server. In the page it would be usable
   by anyone who viewed source, and Google bills per call.

   Environment variables (set in the Vercel project, never in the site):
     GOOGLE_PLACES_KEY  a Places API key with the Places API enabled
     GOOGLE_PLACE_ID    the mill's place id

   One real limitation, worth being plain about: the Places API returns at
   most **five** reviews, and Google chooses which. There is no supported way
   to pull all 621. So this endpoint returns the live five plus the rating and
   the true total, and the page keeps its own written-out set for the rest.
   That is the honest arrangement rather than a promise of a full live feed. */

let cache = { at: 0, data: null };
const SIX_HOURS = 6 * 60 * 60 * 1000;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');

  const key = process.env.GOOGLE_PLACES_KEY;
  const place = process.env.GOOGLE_PLACE_ID;

  if (!key || !place) {
    return res.status(200).json({ ok: false, reason: 'not-configured', reviews: [] });
  }

  if (cache.data && Date.now() - cache.at < SIX_HOURS) {
    return res.status(200).json({ ok: true, cached: true, ...cache.data });
  }

  try {
    /* Places API (New): the fields are asked for by name, and only what is
       named is billed. */
    const r = await fetch(
      `https://places.googleapis.com/v1/places/${place}`,
      {
        headers: {
          'X-Goog-Api-Key': key,
          'X-Goog-FieldMask': 'rating,userRatingCount,reviews'
        }
      }
    );

    if (!r.ok) {
      const body = await r.text();
      return res.status(200).json({
        ok: false, reason: 'google-' + r.status,
        detail: body.slice(0, 200), reviews: []
      });
    }

    const j = await r.json();
    const reviews = (j.reviews || []).map(v => ({
      n: (v.authorAttribution && v.authorAttribution.displayName) || 'Google reviewer',
      t: (v.originalText && v.originalText.text) || (v.text && v.text.text) || '',
      stars: v.rating || 5,
      when: v.relativePublishTimeDescription || '',
      photo: (v.authorAttribution && v.authorAttribution.photoUri) || ''
    })).filter(v => v.t);

    const data = {
      rating: j.rating || null,
      total: j.userRatingCount || null,
      reviews
    };
    cache = { at: Date.now(), data };
    return res.status(200).json({ ok: true, ...data });
  } catch (err) {
    return res.status(200).json({
      ok: false, reason: 'fetch-failed',
      detail: String(err).slice(0, 200), reviews: []
    });
  }
}

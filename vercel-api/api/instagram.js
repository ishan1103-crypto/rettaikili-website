/* Instagram posts, fetched here rather than in the browser.

   The access token has to stay on the server: in the page it would be visible
   to anyone, and Instagram tokens can read the account. This endpoint holds
   it, asks Instagram for the latest posts, and hands the page back only what
   it needs to draw them.

   Environment variables (set in the Vercel project, never in the site):
     IG_TOKEN    a long-lived Instagram Graph API token
     IG_USER_ID  the account's numeric id

   Getting them is a one-off job, written up in SETUP-FEEDS.md next door.

   The reply is cached for an hour. Instagram rate-limits hard, and a rice
   mill does not post often enough to need anything fresher. */

let cache = { at: 0, data: null };
const HOUR = 60 * 60 * 1000;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');

  const token = process.env.IG_TOKEN;
  const user  = process.env.IG_USER_ID;

  /* Without credentials the page keeps whatever it already has, rather than
     showing an error where the posts should be. */
  if (!token || !user) {
    return res.status(200).json({ ok: false, reason: 'not-configured', posts: [] });
  }

  if (cache.data && Date.now() - cache.at < HOUR) {
    return res.status(200).json({ ok: true, cached: true, posts: cache.data });
  }

  try {
    const fields = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';
    const url = `https://graph.instagram.com/${user}/media`
              + `?fields=${fields}&limit=12&access_token=${token}`;

    const r = await fetch(url);
    if (!r.ok) {
      const body = await r.text();
      return res.status(200).json({
        ok: false, reason: 'instagram-' + r.status,
        detail: body.slice(0, 200), posts: cache.data || []
      });
    }

    const j = await r.json();
    const posts = (j.data || [])
      /* a video's own url is a stream; its thumbnail is the still we want */
      .map(p => ({
        id: p.id,
        img: p.media_type === 'VIDEO' ? (p.thumbnail_url || '') : (p.media_url || ''),
        link: p.permalink,
        caption: (p.caption || '').slice(0, 180),
        video: p.media_type === 'VIDEO',
        at: p.timestamp
      }))
      .filter(p => p.img);

    cache = { at: Date.now(), data: posts };
    return res.status(200).json({ ok: true, posts });
  } catch (err) {
    return res.status(200).json({
      ok: false, reason: 'fetch-failed',
      detail: String(err).slice(0, 200), posts: cache.data || []
    });
  }
}

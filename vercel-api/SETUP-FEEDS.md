# Live Instagram posts and Google reviews

Two serverless functions. They hold the API keys so those never reach a
visitor's browser, fetch the latest from Instagram and Google, and hand the
site back only what it needs to draw.

Until you set the environment variables below, **nothing breaks**: the
Instagram block stays hidden, and the reviews on the site are the 82 already
written into the page. Setting them switches the live feeds on.

---

## 1. Instagram posts

Instagram's own Basic Display API was retired, so this uses the **Instagram
Graph API**, which needs the account to be a Business or Creator account
linked to a Facebook Page. If @rettaikilirice is a personal account, switch it
in the Instagram app: **Settings → Account type → Switch to professional**.

1. Go to **https://developers.facebook.com/apps** and create an app
   (type: **Business**).
2. Add the **Instagram Graph API** product.
3. Under **Tools → Graph API Explorer**, choose your app, then request the
   permissions `instagram_basic` and `pages_show_list`.
4. Generate a token, then **extend it to a long-lived one** (60 days) with:

   ```
   https://graph.facebook.com/v21.0/oauth/access_token
     ?grant_type=fb_exchange_token
     &client_id=YOUR_APP_ID
     &client_secret=YOUR_APP_SECRET
     &fb_exchange_token=SHORT_LIVED_TOKEN
   ```

5. Find the Instagram user id:

   ```
   https://graph.facebook.com/v21.0/me/accounts?access_token=YOUR_TOKEN
   → take the page id, then
   https://graph.facebook.com/v21.0/PAGE_ID?fields=instagram_business_account&access_token=YOUR_TOKEN
   ```

Then in the Vercel project (**Settings → Environment Variables**):

| Name         | Value                          |
|--------------|--------------------------------|
| `IG_TOKEN`   | the long-lived token           |
| `IG_USER_ID` | the numeric Instagram user id  |

**The token expires every 60 days.** Refresh it with:

```
https://graph.instagram.com/refresh_access_token
  ?grant_type=ig_refresh_token&access_token=CURRENT_TOKEN
```

Put a reminder in the calendar, or the feed quietly falls back to hidden.

---

## 2. Google reviews

1. Go to **https://console.cloud.google.com** and create a project.
2. Enable the **Places API (New)**.
3. Create an API key under **APIs & Services → Credentials**.
4. Restrict it: **API restrictions → Places API**, and set an application
   restriction so it cannot be used from anywhere else.
5. Find the mill's place id at
   **https://developers.google.com/maps/documentation/places/web-service/place-id**
   — search "Rettai Kili Rice Direct Factory Outlet, Salem".

Then in the Vercel project:

| Name                 | Value               |
|----------------------|---------------------|
| `GOOGLE_PLACES_KEY`  | the restricted key  |
| `GOOGLE_PLACE_ID`    | the place id        |

### One honest limitation

The Places API returns **at most five reviews**, and Google chooses which five.
There is no supported way to pull all 621. So the endpoint returns:

- the **live rating** and the **true total** — both update automatically
- the **five reviews Google gives**, which go to the front of the wall

The other reviews on the site stay as they are. Anyone claiming they can pull
every Google review is scraping, which breaks Google's terms and gets the key
banned.

---

## 3. Deploy

```
cd vercel-api
npx vercel --prod
```

Then check them:

```
curl https://YOUR-API.vercel.app/api/instagram
curl https://YOUR-API.vercel.app/api/reviews
```

Both answer `{"ok":false,"reason":"not-configured"}` until the variables are
set — that is the correct reply, not an error.

Caching: Instagram is cached for an hour, Google for six. Both rate-limit, and
a rice mill does not post or gain reviews faster than that.

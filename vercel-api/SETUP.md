# Cashfree payments — setup

Two serverless functions. They hold the Cashfree secret key so it never reaches
a customer's browser, and they save an order **only after Cashfree itself
confirms the money arrived**.

- `api/create-order.js` — starts a payment, returns a single-use session id
- `api/verify-payment.js` — asks Cashfree whether the order is PAID, then writes
  it to Supabase

---

## 1. Get your Cashfree keys

1. Sign up at **https://merchant.cashfree.com**
2. Go to **Developers → API Keys**
3. Copy the **App ID** and **Secret Key**

Start in **Test mode**. Cashfree gives you separate test and production keys;
use the test pair until you have made one successful test payment.

## 2. Deploy

From this folder:

```
cd vercel-api
npx vercel --prod
```

It prints a URL such as `https://rettaikili-payments.vercel.app`.

## 3. Add the environment variables

Vercel dashboard → the project → **Settings → Environment Variables**:

| Name | Value |
|---|---|
| `CASHFREE_APP_ID` | App ID from step 1 |
| `CASHFREE_SECRET_KEY` | Secret key from step 1. **Never put this in the website.** |
| `CASHFREE_ENV` | `sandbox` while testing, `production` when live |
| `SUPABASE_URL` | `https://ekuyplusknorqyhxahxz.supabase.co` |
| `SUPABASE_SERVICE_KEY` | Supabase → Settings → API → `service_role` key |
| `ALLOWED_ORIGIN` | `https://rettaikili.in` (add the Vercel URL too, comma separated, while testing) |

Then redeploy so the variables take effect:

```
npx vercel --prod
```

## 4. Switch the site on

In `src.html`, set the deployment URL:

```js
var PAY_API = "https://rettaikili-payments.vercel.app";
```

Then `node build.js` and deploy the site. Until `PAY_API` is set, the online
payment option stays hidden and checkout runs on cash on delivery and UPI
exactly as it does now.

## 5. Test before going live

With `CASHFREE_ENV=sandbox`, place an order and pay with a Cashfree test card.
Check that:

- the order appears at `#/admin` with status **paid**
- closing the payment window without paying creates **no** order

Only then set `CASHFREE_ENV=production` and swap in the production keys.

---

## Why it is built this way

Cashfree is asked directly, over a connection authenticated with the secret
key, whether the order is `PAID`. The browser is never believed when it claims
success, so a tampered page cannot manufacture a paid order. The amount is also
cross-checked against the order being recorded, so a mismatch is refused rather
than stored.

`SUPABASE_SERVICE_KEY` bypasses row-level security. It belongs only in Vercel's
environment variables, never in the website.

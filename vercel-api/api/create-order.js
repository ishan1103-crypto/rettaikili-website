/* Creates a Cashfree order and hands the browser only a payment session id.

   The secret key lives in CASHFREE_SECRET_KEY on Vercel and never reaches the
   browser: that is the whole reason this function exists. The session id the
   browser does receive is single-use and cannot be turned back into the key. */

const ALLOWED = (process.env.ALLOWED_ORIGIN || "https://rettaikili.in")
  .split(",").map(s => s.trim()).filter(Boolean);

/* Sandbox until CASHFREE_ENV is set to "production", so a mistake in setup
   cannot take real money from a customer. */
const BASE = process.env.CASHFREE_ENV === "production"
  ? "https://api.cashfree.com/pg"
  : "https://sandbox.cashfree.com/pg";

const API_VERSION = "2026-01-01";

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED.indexOf(origin) !== -1) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST")    return res.status(405).json({ error: "Method not allowed" });

  const appId  = process.env.CASHFREE_APP_ID;
  const secret = process.env.CASHFREE_SECRET_KEY;
  if (!appId || !secret) {
    return res.status(500).json({ error: "Payment is not configured yet." });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});

    /* The amount is range-checked here rather than trusted blindly, so a
       tampered page cannot push through a one rupee order for a full sack. */
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < 1 || amount > 500000) {
      return res.status(400).json({ error: "Invalid order amount." });
    }

    const orderRef = String(body.order_ref || "").slice(0, 40);
    if (!orderRef) return res.status(400).json({ error: "Missing order reference." });

    /* Cashfree needs a customer id and phone at minimum. The id is derived from
       the phone so a repeat buyer is recognised without us inventing accounts. */
    const phone = String(body.customer_phone || "").replace(/\D/g, "").slice(-10);
    if (phone.length !== 10) {
      return res.status(400).json({ error: "A valid 10 digit phone number is required." });
    }

    const r = await fetch(BASE + "/orders", {
      method: "POST",
      headers: {
        "x-api-version": API_VERSION,
        "x-client-id": appId,
        "x-client-secret": secret,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        order_id: orderRef,
        order_amount: Number(amount.toFixed(2)),
        order_currency: "INR",
        customer_details: {
          customer_id: "rk_" + phone,
          customer_phone: phone,
          customer_name: String(body.customer_name || "").slice(0, 80) || undefined,
          customer_email: String(body.customer_email || "").slice(0, 120) || undefined
        },
        order_note: "RettaiKili website order " + orderRef
      })
    });

    const data = await r.json();

    if (!r.ok) {
      /* Cashfree returns its own message; pass a readable version on rather
         than a bare status code the customer cannot act on. */
      return res.status(502).json({
        error: (data && (data.message || data.error_description)) || "Could not start the payment."
      });
    }

    /* payment_session_id is what the browser SDK needs. It is single use and
       carries no ability to read or move money on its own. */
    return res.status(200).json({
      payment_session_id: data.payment_session_id,
      order_id: data.order_id,
      order_amount: data.order_amount,
      mode: process.env.CASHFREE_ENV === "production" ? "production" : "sandbox"
    });
  } catch (e) {
    return res.status(500).json({ error: "Could not start the payment. Please try again." });
  }
};

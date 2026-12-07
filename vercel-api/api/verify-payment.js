/* Verifies a Cashfree payment and only then writes the order to Supabase.

   This is the piece that makes "the order arrives after payment" true. The
   browser is never believed when it claims a payment succeeded: we ask
   Cashfree's own server for the order status, using the secret key, and the
   order is saved only if Cashfree itself says PAID. A forged call from a
   tampered page fails, because the page cannot make Cashfree lie. */

const ALLOWED = (process.env.ALLOWED_ORIGIN || "https://rettaikili.in")
  .split(",").map(s => s.trim()).filter(Boolean);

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
  if (!appId || !secret) return res.status(500).json({ error: "Payment is not configured yet." });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const orderId = String(body.order_id || "").slice(0, 40);
    const order   = body.order;

    if (!orderId) return res.status(400).json({ error: "Missing order reference." });

    /* Ask Cashfree, not the browser. */
    const r = await fetch(BASE + "/orders/" + encodeURIComponent(orderId), {
      method: "GET",
      headers: {
        "x-api-version": API_VERSION,
        "x-client-id": appId,
        "x-client-secret": secret
      }
    });

    const data = await r.json();
    if (!r.ok) {
      return res.status(502).json({ error: "Could not check the payment. Please try again." });
    }

    if (data.order_status !== "PAID") {
      /* ACTIVE means they closed the window before paying: not an error, and
         not an order. Say so plainly rather than dressing it up as a failure. */
      return res.status(402).json({
        error: data.order_status === "ACTIVE"
          ? "The payment was not completed. Nothing has been charged."
          : "The payment did not go through (" + data.order_status + ")."
      });
    }

    /* Cashfree says PAID, so the money is real. Cross-check the amount against
       what we are about to record, so a mismatch is caught rather than stored. */
    const paid = Number(data.order_amount);
    const claimed = Number(order && order.total);
    if (Number.isFinite(claimed) && Math.abs(paid - claimed) > 1) {
      return res.status(400).json({
        error: "The paid amount does not match the order. Please call +91 88839 88899 quoting " + orderId + "."
      });
    }

    const sbUrl = process.env.SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_KEY;
    if (!sbUrl || !sbKey) return res.status(500).json({ error: "Order storage is not configured yet." });

    const row = Object.assign({}, order, {
      pay_method: "cashfree",
      status: "paid",
      notes: "Cashfree order " + orderId + " confirmed PAID (₹" + paid + ")"
    });

    const save = await fetch(sbUrl + "/rest/v1/orders", {
      method: "POST",
      headers: {
        "apikey": sbKey,
        "Authorization": "Bearer " + sbKey,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify(row)
    });

    if (!save.ok) {
      /* Money taken, row not written. Say exactly that and hand back the
         reference, so the customer has proof and the mill can reconcile. */
      const detail = await save.text();
      return res.status(500).json({
        error: "Your payment went through but we could not save the order. "
             + "Please keep reference " + orderId + " and call +91 88839 88899.",
        order_id: orderId,
        detail: detail.slice(0, 300)
      });
    }

    return res.status(200).json({ ok: true, order_id: orderId, amount: paid });
  } catch (e) {
    return res.status(500).json({ error: "Could not verify the payment. Please try again." });
  }
};

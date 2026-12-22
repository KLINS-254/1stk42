const https = require("https");

const BASE_URL = "https://sandbox.safaricom.co.ke";

function getTimestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const values = {};
  parts.forEach(p => values[p.type] = p.value);

  return values.year + values.month + values.day +
    values.hour + values.minute + values.second;
}

async function getToken() {
  const key = process.env.CONSUMER_KEY;
  const secret = process.env.CONSUMER_SECRET;

  if (!key || !secret) {
    throw new Error("Daraja credentials are missing.");
  }

  const auth = Buffer.from(`${key}:${secret}`).toString("base64");

  const response = await fetch(
    `${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${auth}` } }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    throw new Error(data.errorMessage || "Authentication failed.");
  }

  return data.access_token;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { phone, amount } = req.body || {};

    const cleanPhone = String(phone || "").replace(/\s+/g, "");
    const normalizedPhone = cleanPhone.replace(/^\+/, "").replace(/^0/, "254");

    if (!/^254[71]\d{8}$/.test(normalizedPhone)) {
      return res.status(400).json({
        error: "Enter a valid Kenyan M-PESA number."
      });
    }

    const paymentAmount = Number(amount);

    if (!Number.isSafeInteger(paymentAmount) ||
        paymentAmount < 1 || paymentAmount > 150000) {
      return res.status(400).json({
        error: "Enter a valid whole-number amount."
      });
    }

    const shortcode = process.env.MPESA_SHORTCODE || "174379";
    const passkey = process.env.MPESA_PASSKEY;
    const callbackUrl = process.env.MPESA_CALLBACK_URL;

    if (!passkey || !callbackUrl ||
        !callbackUrl.startsWith("https://")) {
      throw new Error("Passkey or HTTPS callback URL is missing.");
    }

    const timestamp = getTimestamp();
    const password = Buffer.from(
      shortcode + passkey + timestamp
    ).toString("base64");

    const token = await getToken();

    const payload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: paymentAmount,
      PartyA: normalizedPhone,
      PartyB: shortcode,
      PhoneNumber: normalizedPhone,
      CallBackURL: callbackUrl,
      AccountReference: "TICOH",
      TransactionDesc: "Payment"
    };

    const response = await fetch(
      `${BASE_URL}/mpesa/stkpush/v1/processrequest`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const data = await response.json();

    if (!response.ok || data.ResponseCode !== "0") {
      return res.status(502).json({
        error: data.errorMessage ||
          data.errorDescription ||
          data.ResponseDescription ||
          "STK Push request failed."
      });
    }

    return res.status(200).json({
      success: true,
      message: data.CustomerMessage ||
        "Payment request accepted. Check your phone.",
      checkoutRequestId: data.CheckoutRequestID
    });

  } catch (error) {
    console.error("STK Push error:", error);

    return res.status(500).json({
      error: error.message || "Payment service error."
    });
  }
};


module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const callback = req.body?.Body?.stkCallback;

    if (!callback) {
      return res.status(400).json({
        error: "Invalid callback"
      });
    }

    const successful = Number(callback.ResultCode) === 0;

    console.log("M-PESA CALLBACK:", {
      checkoutRequestId: callback.CheckoutRequestID,
      resultCode: callback.ResultCode,
      resultDescription: callback.ResultDesc,
      successful
    });

    if (successful) {
      const items = callback.CallbackMetadata?.Item || [];

      const receipt = items.find(
        item => item.Name === "MpesaReceiptNumber"
      )?.Value;

      const paidAmount = items.find(
        item => item.Name === "Amount"
      )?.Value;

      console.log("PAYMENT CONFIRMED:", {
        receipt,
        paidAmount
      });
    }

    return res.status(200).json({
      ResultCode: 0,
      ResultDesc: "Accepted"
    });

  } catch (error) {
    console.error("Callback error:", error);

    return res.status(500).json({
      error: "Callback processing failed"
    });
  }
};


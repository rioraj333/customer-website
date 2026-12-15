"""Payment options shown at checkout and the steps the customer sees after placing an order.

Today: Cash on delivery and UPI (the customer pays to the shop's UPI ID, and the owner marks the order as
paid in the admin panel).

Adding an online gateway later (Razorpay or PhonePe PG):
  1. Add it to PAY_PREFS, e.g. "ONLINE": "Pay online (card / UPI / net banking)".
  2. In instructions(), for "ONLINE", create the gateway order with its API and return what the
     checkout page needs to open the gateway's payment window.
  3. Add a webhook route in app.py that checks the gateway's signature and then sets the order's
     payment_status to "Paid" with payment_method "Online" and payment_ref = the gateway's payment id.
Keep the gateway keys in /etc/returngifts.env, never in the code.
"""
import io
import re
from urllib.parse import quote

PAY_PREFS = {
    "COD": "Cash on delivery",
    "UPI": "UPI (GPay, PhonePe, Paytm)",
}
# how the owner can mark an order as paid in the admin
PAY_METHODS = ["Cash", "UPI", "Bank", "Online"]

UPI_ID_RE = re.compile(r"^[\w.\-]{2,256}@[a-zA-Z]{2,64}$")
NOTE_RE = re.compile(r"^[A-Za-z0-9\- ]{1,30}$")


def upi_link(settings, amount, note):
    """upi://pay link that opens any UPI app with the shop's UPI ID, the amount and the order number filled in."""
    upi = settings.get("upiId") or ""
    if not UPI_ID_RE.match(upi):
        return ""
    return (f"upi://pay?pa={quote(upi, safe='@')}&pn={quote(settings.get('shopName', ''))}"
            f"&am={int(amount)}.00&cu=INR&tn={quote(note)}")


def qr_png(link):
    import qrcode  # imported here so the rest of the shop works even if qrcode isn't installed
    img = qrcode.make(link, box_size=8, border=2)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def instructions(pay_pref, settings, number, total):
    """What to show the customer after the order is placed."""
    if pay_pref == "UPI":
        link = upi_link(settings, total, number)
        if link:
            return {"method": "UPI", "upiId": settings["upiId"], "upiLink": link,
                    "qr": f"/api/upi-qr?amount={int(total)}&note={quote(number)}",
                    "text": "Pay by UPI now, then send us the payment screenshot on WhatsApp."}
        return {"method": "UPI", "text": "We'll send you our UPI ID on WhatsApp when we confirm your order."}
    return {"method": "COD", "text": "Please keep the amount ready when your gifts are delivered."}

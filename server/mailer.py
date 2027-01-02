"""Sending the bill to a customer by email.

The shop sends through an ordinary email account (SMTP). Its login lives in the server settings file
/etc/saiboutique.env, never in the code:

    SMTP_HOST=smtp.gmail.com          # Gmail; Brevo: smtp-relay.brevo.com; Zoho: smtp.zoho.in
    SMTP_PORT=587                     # 587 (STARTTLS) or 465 (SSL)
    SMTP_USER=yourshop@gmail.com
    SMTP_PASSWORD=abcd efgh ijkl mnop # Gmail: an "app password", not the normal password
    MAIL_FROM=yourshop@gmail.com      # optional, defaults to SMTP_USER

For testing, SAI_MAIL_DIR=/some/folder writes each email to that folder as a .eml file instead of sending it.
"""
import os
import re
import smtplib
import ssl
import time
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import formataddr, make_msgid
from html import escape

EMAIL_RE = re.compile(r"^[^@\s<>\"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$")


class MailError(Exception):
    pass


def _cfg():
    return {k: os.environ.get(k, "").strip() for k in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM",
                                                       "SAI_MAIL_DIR")}


def ready():
    c = _cfg()
    return bool(c["SAI_MAIL_DIR"] or (c["SMTP_HOST"] and c["SMTP_USER"] and c["SMTP_PASSWORD"]))


def send(to, subject, text, html, shop_name="", reply_to=""):
    c = _cfg()
    if not ready():
        raise MailError("Email is not set up on the shop server yet. See \"Sending bills by email\" in deploy/DEPLOY.md.")
    sender = c["MAIL_FROM"] or c["SMTP_USER"] or "shop@localhost"
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr((shop_name, sender)) if shop_name else sender
    msg["To"] = to
    if reply_to and EMAIL_RE.match(reply_to) and reply_to != sender:
        msg["Reply-To"] = reply_to
    msg["Message-ID"] = make_msgid()
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")

    if c["SAI_MAIL_DIR"]:
        os.makedirs(c["SAI_MAIL_DIR"], exist_ok=True)
        path = os.path.join(c["SAI_MAIL_DIR"], f"{time.time():.6f}.eml")
        with open(path, "wb") as f:
            f.write(bytes(msg))
        return
    port = int(c["SMTP_PORT"] or 587)
    try:
        if port == 465:
            with smtplib.SMTP_SSL(c["SMTP_HOST"], port, context=ssl.create_default_context(), timeout=20) as s:
                s.login(c["SMTP_USER"], c["SMTP_PASSWORD"])
                s.send_message(msg)
        else:
            with smtplib.SMTP(c["SMTP_HOST"], port, timeout=20) as s:
                s.starttls(context=ssl.create_default_context())
                s.login(c["SMTP_USER"], c["SMTP_PASSWORD"])
                s.send_message(msg)
    except smtplib.SMTPAuthenticationError:
        raise MailError("The email account login was refused. Check SMTP_USER and SMTP_PASSWORD on the server.")
    except smtplib.SMTPRecipientsRefused:
        raise MailError(f"The email address {to} was refused. Please check it.")
    except (smtplib.SMTPException, OSError) as e:
        raise MailError(f"The email could not be sent ({e.__class__.__name__}). Please try again later.")


IST = timezone(timedelta(hours=5, minutes=30))


def day(ts):
    """The order date in India time, e.g. 24 Dec 2026."""
    try:
        return datetime.fromtimestamp(int(ts), IST).strftime("%d %b %Y").lstrip("0")
    except (TypeError, ValueError):
        return str(ts)[:10]


def rupee(n):
    s = str(int(n))
    if len(s) > 3:  # Indian grouping: 1,23,456
        head, tail = s[:-3], s[-3:]
        head = re.sub(r"(\d)(?=(\d\d)+$)", r"\1,", head)
        s = head + "," + tail
    return "₹" + s


def bill(order, items, settings, line_label, weight_text):
    """The bill as (subject, plain text, html). Everything from the order is escaped."""
    shop = settings.get("shopName") or "Our shop"
    paid = order["payment_status"] == "Paid"
    kind = "Invoice" if paid else "Bill"
    subject = f"{kind} for your order {order['number']} – {shop}"
    first = (order["customer_name"] or "").split(" ")[0]
    delivery = rupee(order["shipping"]) if order["shipping"] else "Free"
    zone = f" ({order['ship_zone']}, {weight_text(order['weight_g'])})" if order["ship_zone"] else ""
    pay = f"Paid ({order['payment_method']})" if paid else "Not paid yet"
    lines = [(line_label(i["name"], i["size"], i["custom_text"], i["option_kind"]), i["qty"], i["price"]) for i in items]
    address = [a for a in settings.get("address") or [] if a]

    text = "\n".join([
        f"Hello {first},", "", f"Thank you for your order {order['number']} ({day(order['created_at'])}) at {shop}.",
        f"Here is your {kind.lower()}.", "",
        *[f"• {name} × {qty} @ {rupee(price)} = {rupee(price * qty)}" for name, qty, price in lines], "",
        f"Items: {rupee(order['subtotal'])}", f"Delivery{zone}: {delivery}", f"Total: {rupee(order['total'])}",
        f"Payment: {pay}", "",
        "Deliver to:", order["customer_name"], order["address"], f"{order['city']} – {order['pincode']}", "",
        f"Thank you for choosing {shop}!", *address, settings.get("phone") or "",
    ])

    e = escape
    td = 'style="padding:8px 6px;border-bottom:1px solid #eee"'
    tdr = 'style="padding:8px 6px;border-bottom:1px solid #eee;text-align:right"'
    rows = "".join(f"<tr><td {td}>{e(name)}</td><td {tdr}>{e(rupee(price))}</td><td {tdr}>{qty}</td>"
                   f"<td {tdr}>{e(rupee(price * qty))}</td></tr>" for name, qty, price in lines)
    total_row = lambda label, value, bold=False: (
        f'<tr><td style="padding:4px 6px">{"<b>" if bold else ""}{e(label)}{"</b>" if bold else ""}</td>'
        f'<td style="padding:4px 6px;text-align:right">{"<b>" if bold else ""}{e(value)}{"</b>" if bold else ""}</td></tr>')
    html = f"""<!doctype html><html><body style="margin:0;background:#fbf7f6;font-family:Arial,Helvetica,sans-serif;color:#3a2e2b">
<div style="max-width:620px;margin:0 auto;padding:24px">
 <div style="background:#fff;border-radius:12px;padding:24px">
  <table width="100%" style="border-collapse:collapse"><tr>
   <td><b style="font-size:20px;color:#8f3d50">{e(shop)}</b></td>
   <td style="text-align:right"><b style="font-size:16px">{kind.upper()}</b><br>Order <b>{e(order['number'])}</b><br>{e(day(order['created_at']))}</td>
  </tr></table>
  <p>Hello {e(first)},<br>Thank you for your order. Here is your {kind.lower()}.</p>
  <table width="100%" style="border-collapse:collapse;font-size:14px;margin:12px 0">
   <tr style="background:#fbeaec"><th style="padding:8px 6px;text-align:left">Item</th><th style="padding:8px 6px;text-align:right">Price</th>
    <th style="padding:8px 6px;text-align:right">Qty</th><th style="padding:8px 6px;text-align:right">Amount</th></tr>
   {rows}
  </table>
  <table style="border-collapse:collapse;font-size:14px;margin-left:auto;min-width:260px">
   {total_row("Items", rupee(order['subtotal']))}
   {total_row("Delivery" + zone, delivery)}
   {total_row("Total", rupee(order['total']), True)}
   {total_row("Payment", pay)}
  </table>
  <p style="font-size:14px;margin-top:18px"><b>Deliver to</b><br>{e(order['customer_name'])}<br>{e(order['address'])}<br>{e(order['city'])} – {e(order['pincode'])}</p>
  <p style="font-size:13px;color:#7b6d68;border-top:1px solid #eee;padding-top:12px;margin-top:18px">Thank you for choosing {e(shop)}!<br>
   {"<br>".join(e(a) for a in address)}{"<br>" + e(settings.get("phone")) if settings.get("phone") else ""}</p>
 </div>
</div></body></html>"""
    return subject, text, html

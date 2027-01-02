"""Payments are handled by the shop owner by hand.

Customers only place the order on the website. The owner agrees the payment with them on WhatsApp or
phone (UPI, bank transfer or cash) and then marks the order as paid in the admin panel.

Adding an online gateway later (Razorpay or PhonePe PG):
  1. Add a payment step to checkout.html after the order is placed, created with the gateway's API.
  2. Add a webhook route in app.py that checks the gateway's signature and then sets the order's
     payment_status to "Paid" and paid_at to the time of payment (sales are counted from it), with payment_method "Online" and payment_ref = the gateway's payment id.
Keep the gateway keys in /etc/saiboutique.env, never in the code.
"""
import re

# how the owner can mark an order as paid in the admin
PAY_METHODS = ["COD", "UPI", "Bank", "Cash", "Card", "Online"]

# what customers can choose at checkout
PAY_PREFS = ["COD", "UPI", "Bank"]

# the shop's UPI ID, used only in the messages the owner sends customers
UPI_ID_RE = re.compile(r"^[\w.\-]{2,256}@[a-zA-Z]{2,64}$")

"""Delivery charge by distance (PIN code zone) and weight.

How it works:
  1. The customer's PIN code is compared with the shop's PIN code to find the zone:
       city   - same first 3 digits (same sorting district, e.g. 627xxx for Tirunelveli)
       state  - same state (from the PIN code's first digits, see STATE_BY_PREFIX)
       region - same first digit (the same postal region, e.g. 6 = Tamil Nadu and Kerala)
       india  - anywhere else in India
  2. The order's weight = every piece's weight + the packing weight for the box.
  3. Charge = the zone's price for the first slab (e.g. first 500 g)
             + the zone's price for each extra slab (each further 500 g, part slabs count as a whole one).
  4. Delivery is free when the gifts cost at least "free delivery above" (if that is set).
The owner sets the shop PIN code, slab size, packing weight and the prices in the admin (Delivery).
"""
import math
import re

ZONE_KEYS = ["city", "state", "region", "india"]

DEFAULT_SHIPPING = {
    "shopPincode": "627001",          # SAMPLE: Tirunelveli. The shop's own PIN code.
    "slabGrams": 500,                 # prices are per this many grams
    "packingGrams": 200,              # box and filling added to every order
    "zones": [
        {"key": "city", "name": "Same city / district", "first": 40, "extra": 20, "days": "1–2 days", "on": True},
        {"key": "state", "name": "Same state", "first": 60, "extra": 30, "days": "2–4 days", "on": True},
        {"key": "region", "name": "Nearby states", "first": 80, "extra": 40, "days": "3–5 days", "on": True},
        {"key": "india", "name": "Rest of India", "first": 100, "extra": 50, "days": "4–7 days", "on": True},
    ],
}

# Indian PIN codes: the first 2 digits (or 3, for the exceptions) show the state.
# Approximate at state borders, which is fine for pricing zones.
STATE_BY_PREFIX = {
    "11": "Delhi", "12": "Haryana", "13": "Haryana", "14": "Punjab", "15": "Punjab", "16": "Punjab",
    "160": "Chandigarh", "17": "Himachal Pradesh", "18": "Jammu & Kashmir", "19": "Jammu & Kashmir",
    "20": "Uttar Pradesh", "21": "Uttar Pradesh", "22": "Uttar Pradesh", "23": "Uttar Pradesh", "24": "Uttar Pradesh",
    "25": "Uttar Pradesh", "26": "Uttar Pradesh", "27": "Uttar Pradesh", "28": "Uttar Pradesh",
    "246": "Uttarakhand", "247": "Uttarakhand", "248": "Uttarakhand", "249": "Uttarakhand", "262": "Uttarakhand",
    "263": "Uttarakhand",
    "30": "Rajasthan", "31": "Rajasthan", "32": "Rajasthan", "33": "Rajasthan", "34": "Rajasthan",
    "36": "Gujarat", "37": "Gujarat", "38": "Gujarat", "39": "Gujarat",
    "40": "Maharashtra", "41": "Maharashtra", "42": "Maharashtra", "43": "Maharashtra", "44": "Maharashtra",
    "403": "Goa",
    "45": "Madhya Pradesh", "46": "Madhya Pradesh", "47": "Madhya Pradesh", "48": "Madhya Pradesh", "49": "Chhattisgarh",
    "50": "Telangana", "51": "Andhra Pradesh", "52": "Andhra Pradesh", "53": "Andhra Pradesh",
    "56": "Karnataka", "57": "Karnataka", "58": "Karnataka", "59": "Karnataka",
    "60": "Tamil Nadu", "61": "Tamil Nadu", "62": "Tamil Nadu", "63": "Tamil Nadu", "64": "Tamil Nadu",
    "605": "Puducherry", "607": "Puducherry", "609": "Puducherry",
    "67": "Kerala", "68": "Kerala", "69": "Kerala",
    "70": "West Bengal", "71": "West Bengal", "72": "West Bengal", "73": "West Bengal", "74": "West Bengal",
    "737": "Sikkim", "744": "Andaman & Nicobar",
    "75": "Odisha", "76": "Odisha", "77": "Odisha", "78": "Assam", "79": "North East",
    "80": "Bihar", "81": "Jharkhand", "82": "Jharkhand", "83": "Jharkhand", "84": "Bihar", "85": "Bihar",
}
PIN_RE = re.compile(r"^[1-9]\d{5}$")


def state_of(pin):
    return STATE_BY_PREFIX.get(pin[:3]) or STATE_BY_PREFIX.get(pin[:2]) or ""


def zone_key(shop_pin, pin):
    if pin[:3] == shop_pin[:3]:
        return "city"
    st = state_of(shop_pin)
    if st and st == state_of(pin):
        return "state"
    if pin[0] == shop_pin[0]:
        return "region"
    return "india"


def quote(cfg, pin, weight_g, subtotal, free_above=0):
    """The delivery charge for an order. weight_g = the gifts only; the packing weight is added here."""
    if not PIN_RE.match(pin or ""):
        return {"ok": False, "error": "Please enter a valid 6-digit PIN code."}
    key = zone_key(cfg["shopPincode"], pin)
    zone = next(z for z in cfg["zones"] if z["key"] == key)
    if not zone.get("on", True):
        return {"ok": False, "zone": zone["name"],
                "error": f"Sorry, we don't deliver to PIN code {pin} yet. Please message us on WhatsApp."}
    total_g = int(weight_g) + int(cfg["packingGrams"])
    slabs = max(1, math.ceil(total_g / int(cfg["slabGrams"])))
    charge = int(zone["first"]) + (slabs - 1) * int(zone["extra"])
    free = bool(free_above) and subtotal >= free_above
    return {"ok": True, "zone": zone["name"], "zoneKey": key, "state": state_of(pin), "days": zone.get("days", ""),
            "weightG": total_g, "slabs": slabs, "slabGrams": int(cfg["slabGrams"]),
            "first": int(zone["first"]), "extra": int(zone["extra"]),
            "fullCharge": charge, "charge": 0 if free else charge, "free": free}


def clean_config(raw, integer, text, ApiError):
    """Check the owner's delivery settings (uses app.py's field helpers)."""
    if not isinstance(raw, dict):
        raise ApiError("Delivery settings are not valid.")
    pin = text(raw, "shopPincode", "Shop PIN code", 6, 6)
    if not PIN_RE.match(pin):
        raise ApiError("Please enter the shop's 6-digit PIN code.")
    cfg = {"shopPincode": pin,
           "slabGrams": integer(raw, "slabGrams", "Weight step", 100, 5000),
           "packingGrams": integer(raw, "packingGrams", "Packing weight", 0, 20000)}
    zones = raw.get("zones")
    if not isinstance(zones, list) or sorted(z.get("key") for z in zones if isinstance(z, dict)) != sorted(ZONE_KEYS):
        raise ApiError("Delivery zones are not valid. Please refresh and try again.")
    names = {z["key"]: z["name"] for z in DEFAULT_SHIPPING["zones"]}
    out = []
    for key in ZONE_KEYS:
        z = next(z for z in zones if z.get("key") == key)
        name = names[key]
        out.append({"key": key, "name": name,
                    "first": integer(z, "first", f"{name}: price for the first step", 0, 100_000),
                    "extra": integer(z, "extra", f"{name}: price for each extra step", 0, 100_000),
                    "days": text(z, "days", f"{name}: delivery time", 0, 30, required=False),
                    "on": z.get("on") is not False})
    if not any(z["on"] for z in out):
        raise ApiError("Please keep delivery on for at least one zone.")
    return cfg | {"zones": out}

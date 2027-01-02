"""Delivery charge by distance (PIN code zone) and weight.

How it works:
  1. The customer's PIN code is compared with the shop's PIN code to find the zone:
       city   - same first 3 digits (same sorting district, e.g. 627xxx for Tirunelveli)
       state  - same state (from the PIN code's first digits, see STATE_BY_PREFIX)
       region - same first digit (the same postal region, e.g. 6 = Tamil Nadu and Kerala)
       india  - anywhere else in India
  2. The order's weight = every piece's weight, the exact total in kg.
  3. Charge = kg × the zone's price for 1 kg, to the nearest rupee.
     Example: 2 kg to a ₹80 zone = ₹160, and 1.5 kg = ₹120.
     Light orders pay at least the minimum delivery charge (e.g. 0.25 kg × ₹40 = ₹10 becomes ₹40).
  4. Delivery is free when the items cost at least "free delivery above" (if that is set).
The owner sets the shop PIN code and the price per kg for each zone in the admin (Delivery).
This is used only when the owner picks "By PIN code and weight" there. Otherwise every order pays one fixed charge.
"""
import re

ZONE_KEYS = ["city", "state", "region", "india"]

DEFAULT_SHIPPING = {
    "shopPincode": "",                # the owner fills this in before switching to PIN code prices
    "minCharge": 60,                  # SAMPLE: the least any order pays for delivery (0 = no minimum)
    "zones": [
        {"key": "city", "name": "Same city / district", "perKg": 40, "days": "1–2 days", "on": True},
        {"key": "state", "name": "Same state", "perKg": 60, "days": "2–4 days", "on": True},
        {"key": "region", "name": "Nearby states", "perKg": 80, "days": "3–5 days", "on": True},
        {"key": "india", "name": "Rest of India", "perKg": 100, "days": "4–7 days", "on": True},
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
    if pin[:1] == shop_pin[:1]:
        return "region"
    return "india"


def normalize(saved):
    """The saved delivery settings with defaults for anything missing.
    """
    saved = saved if isinstance(saved, dict) else {}
    zones = {z.get("key"): z for z in saved.get("zones") or [] if isinstance(z, dict)}
    out = []
    for d in DEFAULT_SHIPPING["zones"]:
        z = zones.get(d["key"], {})
        out.append({"key": d["key"], "name": d["name"], "perKg": int(z.get("perKg", d["perKg"])),
                    "days": z.get("days", d["days"]), "on": z.get("on", True) is not False})
    return {"shopPincode": saved.get("shopPincode") or DEFAULT_SHIPPING["shopPincode"],
            "minCharge": int(saved.get("minCharge", DEFAULT_SHIPPING["minCharge"]) or 0), "zones": out}


def weight_kg(weight_g):
    """The exact weight in kg, e.g. 1450 g -> 1.45."""
    return round(int(weight_g) / 1000, 3)


def quote(cfg, pin, weight_g, subtotal, free_above=0):
    """The delivery charge for an order. weight_g = the weight of all the items, in grams."""
    if not PIN_RE.match(pin or ""):
        return {"ok": False, "error": "Please enter a valid 6-digit PIN code."}
    key = zone_key(cfg["shopPincode"], pin)
    zone = next(z for z in cfg["zones"] if z["key"] == key)
    if not zone.get("on", True):
        return {"ok": False, "zone": zone["name"],
                "error": f"Sorry, we don't deliver to PIN code {pin} yet. Please message us on WhatsApp."}
    kgs, per_kg = weight_kg(weight_g), int(zone["perKg"])
    by_weight = (int(weight_g) * per_kg + 500) // 1000  # kg × price, to the nearest rupee
    min_charge = int(cfg.get("minCharge", 0) or 0)
    charge = max(by_weight, min_charge)
    free = bool(free_above) and subtotal >= free_above
    return {"ok": True, "zone": zone["name"], "zoneKey": key, "state": state_of(pin), "days": zone.get("days", ""),
            "weightG": int(weight_g), "kg": kgs, "perKg": per_kg, "byWeight": by_weight,
            "minCharge": min_charge, "minApplied": by_weight < min_charge,
            "fullCharge": charge, "charge": 0 if free else charge, "free": free}


def flat_quote(fee, weight_g, subtotal, free_above=0):
    """One fixed charge for every order, the same answer shape as quote()."""
    free = bool(free_above) and subtotal >= free_above
    return {"ok": True, "flat": True, "zone": "", "days": "", "weightG": int(weight_g), "fullCharge": fee,
            "charge": 0 if free else fee, "free": free}


def clean_config(raw, integer, text, ApiError):
    """Check the owner's delivery settings (uses app.py's field helpers)."""
    if not isinstance(raw, dict):
        raise ApiError("Delivery settings are not valid.")
    pin = text(raw, "shopPincode", "Shop PIN code", 6, 6)
    if not PIN_RE.match(pin):
        raise ApiError("Please enter the shop's 6-digit PIN code.")
    zones = raw.get("zones")
    if not isinstance(zones, list) or sorted(z.get("key") for z in zones if isinstance(z, dict)) != sorted(ZONE_KEYS):
        raise ApiError("Delivery zones are not valid. Please refresh and try again.")
    names = {z["key"]: z["name"] for z in DEFAULT_SHIPPING["zones"]}
    out = []
    for key in ZONE_KEYS:
        z = next(z for z in zones if z.get("key") == key)
        name = names[key]
        out.append({"key": key, "name": name,
                    "perKg": integer(z, "perKg", f"{name}: price for 1 kg", 0, 100_000),
                    "days": text(z, "days", f"{name}: delivery time", 0, 30, required=False),
                    "on": z.get("on") is not False})
    if not any(z["on"] for z in out):
        raise ApiError("Please keep delivery on for at least one zone.")
    return {"shopPincode": pin, "minCharge": integer(raw, "minCharge", "Minimum delivery charge", 0, 100_000, required=False) or 0,
            "zones": out}

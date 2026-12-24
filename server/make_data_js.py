"""Builds js/data.js (the website's built-in copy of the products) from seed.json.

The website uses js/data.js only when there is no shop server, e.g. a static preview.
Run after changing seed.json or the default settings in db.py:   python make_data_js.py
"""
import json
import os

import db

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "js", "data.js")


def main():
    with open(os.path.join(HERE, "seed.json"), encoding="utf-8") as f:
        seed = json.load(f)
    products = []
    for i, p in enumerate(seed["products"], 1):
        variants = p.get("variants")
        qty = p.get("stock", 500)
        products.append({
            "id": i, "name": p["name"], "cat": p["cat"], "tiers": p["tiers"],
            "price": p["tiers"][0]["price"], "bestPrice": p["tiers"][-1]["price"], "mrp": p.get("mrp"),
            "tag": p.get("tag", ""), "featured": p.get("featured", False),
            "material": p.get("material", ""), "sizeInfo": p.get("sizeInfo", ""), "desc": p.get("desc", ""),
            "details": p.get("details", []), "variants": variants,
            "stock": {v: qty for v in (variants or [db.NO_VARIANT])}, "soldOut": False,
            "custom": p.get("custom", False), "customLabel": p.get("customLabel", ""), "customMax": p.get("customMax", 40),
            "customMoq": p.get("customMoq", 0), "customExtra": p.get("customExtra", 0),
            "makeDays": p.get("makeDays", 0), "assorted": p.get("assorted", False), "festival": p.get("festival", False),
            "weightG": p.get("weightG", 100),
            "img": p["img"], "images": p.get("images") or [p["img"]],
        })
    settings = {k: v for k, v in db.DEFAULT_SETTINGS.items() if k != "lowStockAt"}
    dump = lambda x: json.dumps(x, ensure_ascii=False, indent=1)
    js = f"""// =====================================================================
//  SHOP DETAILS AND PRODUCTS (built-in copy, SAMPLE DATA)
//  Made by server/make_data_js.py from server/seed.json. Don't edit by hand.
//  With the shop server running, the website uses the live data from the admin panel instead.
// =====================================================================

const SETTINGS = {dump(settings)};

const PAY_OPTIONS = {{ "COD": "Cash on delivery", "UPI": "UPI (GPay, PhonePe, Paytm)" }};

const CATEGORIES = {dump(seed["categories"])};

// Home page seasonal slideshows: each shows its pictures only between its startDate and endDate (empty = no limit).
const SLIDES = {dump([dict(s, id=i + 1) for i, s in enumerate(seed.get("slides", []))])};

// The slideshow shown when no seasonal one is on.
const DEFAULT_SLIDES = {dump(seed.get("defaultSlides") or {"images": []})};

const PRODUCTS = {dump(products)};
"""
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(js)
    print(f"Wrote {OUT} ({len(products)} products)")


if __name__ == "__main__":
    main()

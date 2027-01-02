"""The shop's customer list: phone numbers, and reading old customers from an Excel (.xlsx) or CSV file."""
import csv
import io
import re
import zipfile
from xml.etree import ElementTree

MAX_ROWS = 5000                 # customers in one file
MAX_XLSX_PART = 30 * 1024 * 1024  # an unpacked part of an Excel file (guards against zip bombs)


def phone_key(raw):
    """The number used to find a customer: 10 digits for Indian numbers, else all digits with the country code.
    None if it doesn't look like a phone number."""
    s = str(raw or "").strip()
    if re.fullmatch(r"\d+(\.0+)?|\d(\.\d+)?[eE]\+?\d+", s):   # Excel keeps numbers like 9876543210 or 9.87654321E+09
        try:
            s = str(int(float(s))) if "e" in s.lower() else s.split(".")[0]
        except ValueError:
            pass
    d = re.sub(r"\D", "", s)
    if len(d) == 12 and d.startswith("91") or len(d) == 11 and d.startswith("0"):
        d = d[-10:]
    if len(d) == 10:
        return d if d[0] in "6789" else None
    return d if 11 <= len(d) <= 13 and not d.startswith("0") else None


def wa_number(key):
    return "91" + key if len(key) == 10 else key


# ---------------------------------------------------------------- reading a file

def _xlsx_rows(data):
    """Rows of the first sheet of an .xlsx file, as lists of text."""
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise ValueError("This Excel file can't be opened. Save it again in Excel as .xlsx or .csv and try again.")

    def part(name):
        info = z.getinfo(name)
        if info.file_size > MAX_XLSX_PART:
            raise ValueError("This Excel file is too big. Please keep only the customer columns.")
        return ElementTree.fromstring(z.read(name))

    names = z.namelist()
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    shared = []
    if "xl/sharedStrings.xml" in names:
        shared = ["".join(t.text or "" for t in si.iter(ns + "t")) for si in part("xl/sharedStrings.xml").iter(ns + "si")]
    sheets = sorted((n for n in names if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", n)),
                    key=lambda n: int(re.search(r"(\d+)\.xml$", n).group(1)))
    if not sheets:
        raise ValueError("This Excel file has no sheet with data.")
    rows = []
    for row in part(sheets[0]).iter(ns + "row"):
        cells = {}
        for c in row.iter(ns + "c"):
            col = re.match(r"[A-Z]+", c.get("r", "")) and re.match(r"[A-Z]+", c.get("r")).group(0)
            n = 0
            for ch in col or "":
                n = n * 26 + ord(ch) - 64
            n = n - 1 if col else len(cells)
            kind, v = c.get("t"), c.find(ns + "v")
            if kind == "s" and v is not None:
                try:
                    val = shared[int(v.text)]
                except (ValueError, IndexError):
                    val = ""
            elif kind == "inlineStr":
                val = "".join(t.text or "" for t in c.iter(ns + "t"))
            else:
                val = v.text if v is not None and v.text else ""
            if 0 <= n < 50:
                cells[n] = val
        if cells:
            rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
        if len(rows) > MAX_ROWS + 1:
            raise ValueError(f"This file has more than {MAX_ROWS} rows. Please split it into smaller files.")
    return rows


def _csv_rows(data):
    for enc in ("utf-8-sig", "cp1252"):
        try:
            txt = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    sample = txt[:4096]
    delim = "\t" if sample.count("\t") > sample.count(",") else ";" if sample.count(";") > sample.count(",") else ","
    rows = [r for r in csv.reader(io.StringIO(txt), delimiter=delim)]
    if len(rows) > MAX_ROWS + 1:
        raise ValueError(f"This file has more than {MAX_ROWS} rows. Please split it into smaller files.")
    return rows


HEADS = {   # words in a column title -> what the column holds
    "phone": ("phone", "mobile", "mob", "contact", "whatsapp", "cell", "number", "no."),
    "email": ("mail",),
    "first": ("first name", "given name"),
    "last": ("last name", "family name", "surname"),
    "name": ("name", "customer", "client"),
    "city": ("city", "town", "place", "area", "district", "location"),
    "notes": ("note", "remark", "comment"),
}


# columns to leave alone (Google Contacts files have "Phone 1 - Label", "Middle Name", "Name Prefix" ...)
SKIP_HEADS = ("label", "type", "middle", "prefix", "suffix", "phonetic", "nickname", "organization", "company", "file as")


def _columns(head):
    """Which column is which, from the title row, or None if the first row is not a title row."""
    cols = {}
    for i, h in enumerate(head):
        h = str(h).strip().lower()
        if not h or phone_key(h) or "@" in h or any(w in h for w in SKIP_HEADS):
            continue
        for key, words in HEADS.items():   # the order of HEADS matters: "first name" before "name"
            if key == "phone" and "name" in h:   # "Contact name" is a name
                continue
            if key not in cols and any(w in h for w in words):
                cols[key] = i
                break
    return cols if "phone" in cols else None


def _guess(row):
    """A row without titles: the phone-like cell is the phone, a cell with @ the email, then name and city."""
    out, texts = {}, []
    for v in row:
        v = str(v).strip()
        if not v:
            continue
        if "phone" not in out and phone_key(v):
            out["phone"] = v
        elif "email" not in out and "@" in v:
            out["email"] = v
        else:
            texts.append(v)
    if texts:
        out["name"] = texts[0]
    if len(texts) > 1:
        out["city"] = texts[1]
    return out


def read_people(filename, data):
    """The customers in an uploaded file: a list of (row number, {phone, name, email, city, notes})."""
    name = (filename or "").lower()
    if name.endswith(".xls"):
        raise ValueError("This is an old Excel file (.xls). In Excel choose File → Save As → .xlsx or .csv, then import that file.")
    rows = _xlsx_rows(data) if name.endswith(".xlsx") or data[:2] == b"PK" else _csv_rows(data)
    rows = [r for r in rows if any(str(v).strip() for v in r)]
    if not rows:
        raise ValueError("This file is empty.")
    cols = _columns(rows[0])
    out = []
    for n, r in enumerate(rows[1:] if cols else rows, start=2 if cols else 1):
        if cols:
            get = lambda k: str(r[cols[k]]).strip() if k in cols and cols[k] < len(r) else ""
            p = {k: get(k) for k in ("phone", "email", "city", "notes")}
            p["name"] = get("name") or " ".join(x for x in (get("first"), get("last")) if x)
        else:
            p = _guess(r)
        out.append((n, p))
    return out

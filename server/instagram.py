"""Instagram posts shown in the website footer: reading a post's picture from its public page.

Only instagram.com post / reel links are opened, and only pictures from Instagram's own picture servers are
downloaded, so the shop server can't be pointed at other places.
"""
import html
import re
import urllib.error
import urllib.parse
import urllib.request

POST_RE = re.compile(r"^https?://(?:www\.|m\.)?instagram\.com/(?:([A-Za-z0-9_.]{1,30})/)?(p|reel|reels|tv)/([A-Za-z0-9_-]{5,40})/?(?:[?#].*)?$")
PICTURE_HOSTS = (".cdninstagram.com", ".fbcdn.net")
AGENT = "facebookexternalhit/1.1"   # Instagram shows link previews (the picture) to this reader
MAX_PAGE = 3 * 1024 * 1024
MAX_PICTURE = 10 * 1024 * 1024
TIMEOUT = 10


class NotAPost(ValueError):
    pass


def parse(url):
    """(clean link, 'reel' or 'post') for an Instagram post / reel link, else NotAPost."""
    m = POST_RE.match((url or "").strip())
    if not m:
        raise NotAPost("Please paste the link of one Instagram post or reel. In Instagram tap ⋯ (or the paper plane) → Copy link.")
    kind = "reel" if m.group(2) in ("reel", "reels", "tv") else "post"
    return f"https://www.instagram.com/{'reel' if kind == 'reel' else 'p'}/{m.group(3)}/", kind


def _get(url, limit):
    req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        data = r.read(limit + 1)
    if len(data) > limit:
        raise ValueError("too big")
    return data


def _meta(page, prop):
    m = re.search(r'<meta[^>]+property="%s"[^>]+content="([^"]*)"' % re.escape(prop), page) or \
        re.search(r'<meta[^>]+content="([^"]*)"[^>]+property="%s"' % re.escape(prop), page)
    return html.unescape(m.group(1)) if m else ""


def fetch(url):
    """Reads the post's public page: {'picture': bytes or None, 'handle': account name or ''}. Never raises for
    network trouble: then picture is None and the owner adds a picture by hand."""
    link, _ = parse(url)
    out = {"picture": None, "handle": ""}
    try:
        page = _get(link, MAX_PAGE).decode("utf-8", "replace")
    except (urllib.error.URLError, OSError, ValueError):
        return out
    m = re.match(r"https://www\.instagram\.com/([A-Za-z0-9_.]{1,30})/(?:p|reel)/", _meta(page, "og:url"))
    if m and m.group(1) not in ("p", "reel", "reels", "tv"):
        out["handle"] = m.group(1)
    pic = _meta(page, "og:image")
    host = urllib.parse.urlsplit(pic).hostname or ""
    if pic.startswith("https://") and host.endswith(PICTURE_HOSTS):
        try:
            out["picture"] = _get(pic, MAX_PICTURE)
        except (urllib.error.URLError, OSError, ValueError):
            pass
    return out

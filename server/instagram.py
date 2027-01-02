"""Instagram posts and YouTube videos shown in the website footer: reading a post's picture from its public page.

Only instagram.com post / reel links and YouTube video links are opened, and only pictures from Instagram's and
YouTube's own picture servers are downloaded, so the shop server can't be pointed at other places.
"""
import html
import json
import re
import urllib.error
import urllib.parse
import urllib.request

POST_RE = re.compile(r"^https?://(?:www\.|m\.)?instagram\.com/(?:([A-Za-z0-9_.]{1,30})/)?(p|reel|reels|tv)/([A-Za-z0-9_-]{5,40})/?(?:[?#].*)?$")
YOUTUBE_RES = (re.compile(r"^https?://youtu\.be/([A-Za-z0-9_-]{11})(?:[?#].*)?$"),
               re.compile(r"^https?://(?:www\.|m\.)?youtube\.com/watch\?(?:.*&)?v=([A-Za-z0-9_-]{11})(?:[&#].*)?$"),
               re.compile(r"^https?://(?:www\.|m\.)?youtube\.com/(shorts|live|embed)/([A-Za-z0-9_-]{11})/?(?:[?#].*)?$"))
PICTURE_HOSTS = (".cdninstagram.com", ".fbcdn.net")
AGENT = "facebookexternalhit/1.1"   # Instagram shows link previews (the picture) to this reader
MAX_PAGE = 3 * 1024 * 1024
MAX_PICTURE = 10 * 1024 * 1024
TIMEOUT = 10


class NotAPost(ValueError):
    pass


def youtube_id(url):
    for n, rx in enumerate(YOUTUBE_RES):
        m = rx.match(url)
        if m:
            return m.group(m.lastindex), n == 2 and m.group(1) == "shorts"
    return None, False


def parse(url):
    """(clean link, 'reel', 'post' or 'youtube') for an Instagram post / reel or a YouTube video link, else NotAPost."""
    url = (url or "").strip()
    vid, short = youtube_id(url)
    if vid:
        return (f"https://www.youtube.com/shorts/{vid}" if short else f"https://www.youtube.com/watch?v={vid}"), "youtube"
    m = POST_RE.match(url)
    if not m:
        raise NotAPost("Please paste the link of one Instagram post or reel, or one YouTube video. "
                       "In the app tap ⋯ or Share → Copy link. (A link to a whole account or channel doesn't work here.)")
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
    link, kind = parse(url)
    out = {"picture": None, "handle": ""}
    if kind == "youtube":
        return _youtube(link, out)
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


def _youtube(link, out):
    """YouTube's public oEmbed answer has the channel and the picture."""
    vid, _ = youtube_id(link)
    pic = f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"
    try:
        info = json.loads(_get("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(link, safe=""), 200_000))
        m = re.match(r"https://www\.youtube\.com/(@[A-Za-z0-9_.\-]{1,100})$", info.get("author_url") or "")
        if m:
            out["handle"] = m.group(1)
        if urllib.parse.urlsplit(info.get("thumbnail_url") or "").hostname == "i.ytimg.com":
            pic = info["thumbnail_url"]
    except (urllib.error.URLError, OSError, ValueError, AttributeError):
        pass
    try:
        out["picture"] = _get(pic, MAX_PICTURE)
    except (urllib.error.URLError, OSError, ValueError):
        pass
    return out

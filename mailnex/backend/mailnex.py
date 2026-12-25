#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MailNex for Windows (and Mac/Linux) - your IMAP / POP3 mailboxes, no Microsoft.

  * Works with Amelu and any email that speaks IMAP or POP3 (plus SMTP to send).
  * Several accounts, folders, search, attachments, reply/forward.
  * "Phone push": while this PC is on, new mail is pushed instantly to
    MailNex for Android through your Firebase project.
  * Your accounts are stored only on this computer.

Run from source:  python nexmail.py          (Python 3.9+, standard library only)
Options:          --lan  --port 8025  --no-browser  --background  --new-code  --console
"""

import argparse
import base64
import email
import email.header
import email.policy
import email.utils
import hashlib
import hmac
import html as htmlmod
import imaplib
import ipaddress
import json
import mimetypes
import os
import poplib
import re
import secrets
import smtplib
import socket
import subprocess
import ssl
import sys
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
import xml.etree.ElementTree as ET
from collections import OrderedDict
from email.headerregistry import Address
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlparse

APP = "MailNex"
try:
    from _nx_version import VERSION   # written by the build
except ImportError:
    VERSION = "1.0.0"
PAGE = 25                      # messages per page
NET_TIMEOUT = 30               # seconds for mail-server connections
MAX_REQUEST = 40 * 1024 * 1024 # biggest request the browser may send (attachments)
POP_SEARCH_LIMIT = 300         # POP has no server search; we scan this many newest messages
DEBUG = False

imaplib._MAXLINE = 50_000_000  # large mailboxes return long SEARCH lines
poplib._MAXLINE = 10_000_000   # the default (2048) breaks on many real emails


# --------------------------------------------------------------------------- errors

class MailError(Exception):
    """An error with a message that is safe and useful to show to the person."""


class LoginError(MailError):
    def __init__(self, msg, acct_id):
        super().__init__(msg)
        self.acct_id = acct_id


class NeedPassword(Exception):
    def __init__(self, acct_id):
        super().__init__("password required")
        self.acct_id = acct_id


LOGIN_HINT = (
    "Login failed. The server said: {0}\n"
    "Gmail, Yahoo, iCloud, AOL and Zoho need an app password here, not your normal password. "
    "Outlook.com / Hotmail can't be used with password-based apps any more."
)


def b2s(v):
    if isinstance(v, (bytes, bytearray)):
        return bytes(v).decode("utf-8", "replace")
    return str(v)


def friendly(exc, host=""):
    """Turn low-level exceptions into a message a person can act on."""
    if isinstance(exc, MailError):
        return str(exc)
    if isinstance(exc, socket.gaierror):
        return "Can't find the server '%s'. Check the server name and your internet connection." % host
    if isinstance(exc, ssl.SSLCertVerificationError):
        return "The server's security certificate isn't trusted (%s)." % (exc.verify_message or exc)
    if isinstance(exc, ssl.SSLError):
        return ("Secure connection failed (%s). Try the other security option "
                "(SSL/TLS vs STARTTLS) or check the port." % (exc.reason or exc))
    if isinstance(exc, ConnectionRefusedError):
        return "The server %s refused the connection. Check the port number." % host
    if isinstance(exc, (socket.timeout, TimeoutError)):
        return "The server %s took too long to answer. Check the server name, port and your connection." % host
    if isinstance(exc, smtplib.SMTPResponseException):
        return "Mail server error %s: %s" % (exc.smtp_code, b2s(exc.smtp_error))
    if isinstance(exc, smtplib.SMTPRecipientsRefused):
        bad = ", ".join(exc.recipients.keys())
        return "The server refused these recipients: %s" % bad
    if isinstance(exc, (imaplib.IMAP4.error, poplib.error_proto, smtplib.SMTPException)):
        return "Mail server error: %s" % (b2s(exc.args[0]) if exc.args else exc)
    if isinstance(exc, OSError):
        return "Network error: %s" % (exc.strerror or exc)
    return "%s: %s" % (type(exc).__name__, exc)


# --------------------------------------------------------------------------- storage

CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def new_code():
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(10))


def norm_code(s):
    return re.sub(r"[^a-z0-9]", "", str(s or "").lower())


def default_config_dir():
    if os.name == "nt":
        base = os.environ.get("APPDATA") or os.path.expanduser("~")
        new, old = os.path.join(base, "MailNex"), os.path.join(base, "NeX Mail")
    else:
        new, old = os.path.join(os.path.expanduser("~"), ".mailnex"), os.path.join(os.path.expanduser("~"), ".nexmail")
    if not os.path.exists(new) and os.path.isdir(old):     # keep accounts from the NeX Mail version
        try:
            os.replace(old, new)
        except OSError:
            return old
    return new


def show_code(c):
    return c[:5] + "-" + c[5:]


class Store:
    """Settings file: access code, accounts, and which POP messages were read."""

    def __init__(self, folder):
        self.dir = folder
        self.path = os.path.join(folder, "config.json")
        self.lock = threading.RLock()
        self.data = {"code": None, "lan": False, "accounts": [], "pop_seen": {}}
        if os.path.exists(self.path):
            try:
                with open(self.path, "r", encoding="utf-8") as f:
                    self.data.update(json.load(f))
            except Exception as e:  # keep the broken file for the person to inspect
                print("Warning: couldn't read %s (%s). Starting with empty settings." % (self.path, e))
                try:
                    os.replace(self.path, self.path + ".broken")
                except OSError:
                    pass
        if not self.data.get("code"):
            self.data["code"] = new_code()
            self.save()

    def save(self):
        with self.lock:
            os.makedirs(self.dir, exist_ok=True)
            try:
                os.chmod(self.dir, 0o700)
            except OSError:
                pass
            tmp = self.path + ".tmp"
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(self.data, f, indent=2)
            os.replace(tmp, self.path)

    def accounts(self):
        with self.lock:
            return [dict(a) for a in self.data["accounts"]]

    def get(self, acct_id):
        with self.lock:
            for a in self.data["accounts"]:
                if a["id"] == acct_id:
                    return dict(a)
        return None

    def upsert(self, acct):
        with self.lock:
            lst = self.data["accounts"]
            for i, a in enumerate(lst):
                if a["id"] == acct["id"]:
                    lst[i] = acct
                    break
            else:
                lst.append(acct)
            self.save()

    def remove(self, acct_id):
        with self.lock:
            self.data["accounts"] = [a for a in self.data["accounts"] if a["id"] != acct_id]
            self.data.setdefault("pop_seen", {}).pop(acct_id, None)
            self.save()

    def pop_seen(self, acct_id):
        with self.lock:
            v = self.data.setdefault("pop_seen", {}).get(acct_id)
            return None if v is None else set(v)

    def set_pop_seen(self, acct_id, seen):
        with self.lock:
            self.data.setdefault("pop_seen", {})[acct_id] = sorted(seen)
            self.save()


# --------------------------------------------------------------------------- message parsing

def hdr(msg, name):
    """Read a header as clean text, never raising on malformed input."""
    try:
        v = msg.get(name)
        return "" if v is None else re.sub(r"\s+", " ", str(v)).strip()
    except Exception:
        for k, v in msg.raw_items():
            if k.lower() != name.lower():
                continue
            try:
                parts = email.header.decode_header(str(v))
                return "".join(p.decode(c or "utf-8", "replace") if isinstance(p, bytes) else p
                               for p, c in parts).strip()
            except Exception:
                return re.sub(r"\s+", " ", str(v)).strip()
        return ""


def addr_list(value):
    try:
        return [[n, a] for n, a in email.utils.getaddresses([value or ""]) if a and "@" in a]
    except Exception:
        return []


def short_name(value):
    lst = addr_list(value)
    if not lst:
        return value
    n, a = lst[0]
    return n or a


def iso_date(value):
    try:
        return email.utils.parsedate_to_datetime(value).isoformat()
    except Exception:
        return ""


def summarize(header_bytes, mid, size=0):
    msg = email.message_from_bytes(header_bytes or b"", policy=email.policy.default)
    frm, to = hdr(msg, "From"), hdr(msg, "To")
    ctype = hdr(msg, "Content-Type").lower()
    return {
        "id": str(mid),
        "from": frm,
        "from_name": short_name(frm),
        "to": to,
        "to_name": ", ".join(n or a for n, a in addr_list(to)[:3]) or to,
        "subject": hdr(msg, "Subject"),
        "date": iso_date(hdr(msg, "Date")),
        "size": size,
        "attach": "multipart/mixed" in ctype,
        "seen": True,
        "flagged": False,
    }


def html_to_text(s):
    s = re.sub(r"(?is)<(script|style|head|title)[^>]*>.*?</\1\s*>", " ", s or "")
    s = re.sub(r"(?i)<br\s*/?>", "\n", s)
    s = re.sub(r"(?i)</(p|div|tr|h[1-6]|li|blockquote|table)\s*>", "\n", s)
    s = re.sub(r"(?i)<li[^>]*>", "- ", s)
    s = re.sub(r"<[^>]+>", "", s)
    s = htmlmod.unescape(s)
    s = re.sub(r"[ \t\xa0]+", " ", s)
    s = re.sub(r" *\n *", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def part_text(part):
    try:
        v = part.get_content()
        if isinstance(v, str):
            return v
    except Exception:
        pass
    payload = part.get_payload(decode=True) or b""
    cs = part.get_content_charset() or "utf-8"
    try:
        return payload.decode(cs, "replace")
    except LookupError:
        return payload.decode("utf-8", "replace")


def part_bytes(part):
    if part.get_content_type() == "message/rfc822":
        try:
            inner = part.get_payload(0)
            return inner.as_bytes()
        except Exception:
            try:
                return str(part.get_payload(0)).encode("utf-8", "replace")
            except Exception:
                return b""
    try:
        return part.get_payload(decode=True) or b""
    except Exception:
        return b""


def leaf_parts(msg):
    """All content parts in a stable order. Attached emails count as one part."""
    out = []

    def rec(p, top):
        if p.get_content_type() == "message/rfc822" and not top:
            out.append(p)
            return
        if p.is_multipart():
            for sp in p.get_payload():
                rec(sp, False)
        else:
            out.append(p)

    rec(msg, True)
    return list(enumerate(out))


def part_name(part, idx):
    try:
        name = part.get_filename()
    except Exception:
        name = None
    if not name and part.get_content_type() == "message/rfc822":
        try:
            name = (hdr(part.get_payload(0), "Subject") or "message")[:80] + ".eml"
        except Exception:
            name = "message.eml"
    if not name:
        ext = mimetypes.guess_extension(part.get_content_type()) or ".bin"
        name = "attachment-%d%s" % (idx, ext)
    return re.sub(r'[\\/:*?"<>|\r\n\t]+', "_", name).strip() or "attachment"


def parse_message(raw, inline_limit=10 * 1024 * 1024):
    msg = email.message_from_bytes(raw, policy=email.policy.default)
    text = html_body = None
    atts, inline = [], {}
    for idx, part in leaf_parts(msg):
        ctype = part.get_content_type()
        try:
            disp = part.get_content_disposition()
        except Exception:
            disp = None
        try:
            fname = part.get_filename()
        except Exception:
            fname = None
        cid = hdr(part, "Content-ID").strip().strip("<>")
        if disp != "attachment" and not fname and ctype == "text/plain":
            if text is None:
                text = part_text(part)
                continue
            if html_body is None:          # e.g. a mailing-list footer
                text += "\n\n" + part_text(part)
                continue
        if disp != "attachment" and not fname and ctype == "text/html" and html_body is None:
            html_body = part_text(part)
            continue
        data = part_bytes(part)
        if cid and ctype.startswith("image/") and disp != "attachment":
            inline[cid] = (ctype, data, idx, part)
            continue
        atts.append({"part": idx, "name": part_name(part, idx), "type": ctype, "size": len(data)})

    used = set()
    if html_body and inline:
        total = [0]

        def sub(m):
            key = unquote(m.group(1))
            item = inline.get(key)
            if not item:
                return m.group(0)
            total[0] += len(item[1])
            if total[0] > inline_limit:
                return m.group(0)
            used.add(key)
            return "data:%s;base64,%s" % (item[0], base64.b64encode(item[1]).decode("ascii"))

        html_body = re.sub(r"cid:([^\"'\s)>]+)", sub, html_body, flags=re.I)
    for key, (ctype, data, idx, part) in inline.items():
        if key not in used:
            atts.append({"part": idx, "name": part_name(part, idx), "type": ctype, "size": len(data)})

    quote_src = text if text is not None else html_to_text(html_body or "")
    return {
        "subject": hdr(msg, "Subject"),
        "from": hdr(msg, "From"),
        "from_list": addr_list(hdr(msg, "From")),
        "to": hdr(msg, "To"),
        "to_list": addr_list(hdr(msg, "To")),
        "cc": hdr(msg, "Cc"),
        "cc_list": addr_list(hdr(msg, "Cc")),
        "reply_to_list": addr_list(hdr(msg, "Reply-To")),
        "date": iso_date(hdr(msg, "Date")),
        "date_raw": hdr(msg, "Date"),
        "message_id": hdr(msg, "Message-ID"),
        "references": hdr(msg, "References"),
        "text": text,
        "html": html_body,
        "quote_text": quote_src[:100_000],
        "attachments": atts,
    }


def get_attachment(raw, idx):
    msg = email.message_from_bytes(raw, policy=email.policy.default)
    for i, part in leaf_parts(msg):
        if i == idx:
            return part_name(part, i), part.get_content_type(), part_bytes(part)
    raise MailError("That attachment wasn't found.")


def all_attachments(raw):
    msg = email.message_from_bytes(raw, policy=email.policy.default)
    parts = dict(leaf_parts(msg))
    out = []
    for a in parse_message(raw)["attachments"]:
        p = parts.get(a["part"])
        if p is not None:
            out.append((a["name"], a["type"], part_bytes(p)))
    return out


# --------------------------------------------------------------------------- IMAP

def q(name):
    """Quote an IMAP mailbox name or search string."""
    name = re.sub(r"[\r\n]+", " ", name)
    return '"' + name.replace("\\", "\\\\").replace('"', '\\"') + '"'


def imap_utf7_decode(s):
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c != "&":
            out.append(c)
            i += 1
            continue
        j = s.find("-", i)
        if j == -1:
            out.append(s[i:])
            break
        if j == i + 1:
            out.append("&")
        else:
            chunk = s[i + 1:j].replace(",", "/")
            chunk += "=" * (-len(chunk) % 4)
            try:
                out.append(base64.b64decode(chunk).decode("utf-16-be"))
            except Exception:
                out.append(s[i:j + 1])
        i = j + 1
    return "".join(out)


LIST_RE = re.compile(r'^\((?P<flags>[^)]*)\)\s+(?P<delim>"(?:[^"\\]|\\.)*"|NIL)\s+(?P<name>.*)$', re.I)


def parse_list(data):
    out = []
    for item in data or []:
        if item is None:
            continue
        if isinstance(item, tuple):
            m = LIST_RE.match(b2s(item[0]).strip())
            if not m:
                continue
            name = b2s(item[1])
        else:
            m = LIST_RE.match(b2s(item).strip())
            if not m:
                continue
            name = m.group("name").strip()
            if len(name) >= 2 and name[0] == '"' and name[-1] == '"':
                name = re.sub(r"\\(.)", r"\1", name[1:-1])
        delim = m.group("delim")
        delim = None if delim.upper() == "NIL" else re.sub(r"\\(.)", r"\1", delim[1:-1])
        out.append((name, delim, m.group("flags").lower().split()))
    return out


def iter_fetch(data):
    """Turn imaplib's FETCH result into [(meta_bytes, literal_bytes_or_None)]."""
    items, cur = [], None
    for part in data or []:
        if isinstance(part, tuple):
            cur = [bytes(part[0]), bytes(part[1])]
            items.append(cur)
        elif isinstance(part, (bytes, bytearray)):
            part = bytes(part)
            if re.match(rb"^\d+ \(", part):
                items.append([part, None])
                cur = None
            elif cur is not None:
                cur[0] = cur[0] + b" " + part
                cur = None
    return [(m, b) for m, b in items]


ROLE_FLAGS = {"\\sent": "sent", "\\trash": "trash", "\\junk": "junk", "\\drafts": "drafts",
              "\\archive": "archive", "\\all": "all", "\\flagged": "flagged", "\\important": "important"}
ROLE_NAMES = {"sent": "sent", "sent items": "sent", "sent mail": "sent", "sent messages": "sent",
              "trash": "trash", "deleted items": "trash", "deleted messages": "trash", "bin": "trash",
              "junk": "junk", "spam": "junk", "junk e-mail": "junk", "junk email": "junk", "bulk mail": "junk",
              "drafts": "drafts", "draft": "drafts", "archive": "archive", "archives": "archive"}
ROLE_LABELS = {"inbox": "Inbox", "drafts": "Drafts", "sent": "Sent", "archive": "Archive", "junk": "Junk",
               "trash": "Trash", "all": "All Mail", "flagged": "Starred", "important": "Important"}
ROLE_ORDER = ["inbox", "drafts", "sent", "archive", "junk", "trash", "all", "flagged", "important"]


def uidset(ids):
    try:
        return ",".join(str(int(x)) for x in ids)
    except (TypeError, ValueError):
        raise MailError("Bad message id.")


EXTRA_CA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cacert.pem")


LOOPBACK_HOSTS = ("127.0.0.1", "localhost", "::1")


def new_ssl(host=None):
    ctx = ssl.create_default_context()
    if os.path.isfile(EXTRA_CA):
        # Windows 7/8 may be missing newer root certificates (e.g. Let's Encrypt ISRG Root X1)
        try:
            ctx.load_verify_locations(cafile=EXTRA_CA)
        except Exception:
            pass
    if host and str(host).strip("[]").lower() in LOOPBACK_HOSTS:
        # Proton Mail Bridge (and similar helpers) run on this computer with their own
        # self-signed certificate; the connection never leaves the machine.
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    return ctx


# ---------------------------------------------------------------- Microsoft sign-in (OAuth 2.0 + XOAUTH2)
# Outlook.com, Hotmail, Live, MSN and Microsoft 365 refuse passwords from mail apps since
# September 2024. MailNex signs in on Microsoft's own page (authorization code + PKCE) and
# uses the token for IMAP / POP / SMTP (SASL XOAUTH2).
MS_CLIENT_ID = ""        # the "Application (client) ID" of MailNex's Microsoft app registration
MS_AUTHORITY = os.environ.get("MAILNEX_MS_AUTHORITY") or "https://login.microsoftonline.com/common/oauth2/v2.0"
MS_SCOPES = ("offline_access openid email profile https://outlook.office.com/IMAP.AccessAsUser.All "
             "https://outlook.office.com/POP.AccessAsUser.All https://outlook.office.com/SMTP.Send")
MS_CONSUMER_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad"
MS_SETUP_MSG = ("Microsoft sign-in isn't switched on in this copy of MailNex yet: MailNex first has to be "
                "registered with Microsoft. Paste its Microsoft app ID below (Settings \u2192 Microsoft app ID).")
OAUTH_LOCK = threading.RLock()
OAUTH_PENDING = {}       # state -> sign-in in progress (PKCE verifier, result)


class OAuthError(MailError):
    def __init__(self, msg, code=None):
        super().__init__(msg)
        self.code = code


def ms_client_id():
    v = os.environ.get("MAILNEX_MS_CLIENT_ID") or ""
    if not v and HUB is not None:
        v = HUB.store.data.get("ms_client_id") or ""
    return (v or MS_CLIENT_ID or "").strip()


def b64url(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode("ascii")


def jwt_claims(token):
    try:
        part = token.split(".")[1]
        part += "=" * (-len(part) % 4)
        return json.loads(base64.urlsafe_b64decode(part.encode("ascii")).decode("utf-8"))
    except Exception:
        return {}


def oauth_post(url, fields):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(fields).encode("ascii"),
                                 headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30, context=new_ssl()) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            body = json.loads(e.read().decode("utf-8", "replace"))
        except Exception:
            body = {}
        msg = (body.get("error_description") or body.get("error") or ("HTTP %d" % e.code)).split("\r\n")[0]
        raise OAuthError(msg, body.get("error"))
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise MailError("Couldn't reach Microsoft's sign-in server (%s)." % getattr(e, "reason", e))


def ms_oauth_start(redirect_uri, login_hint=""):
    cid = ms_client_id()
    if not cid:
        raise MailError(MS_SETUP_MSG)
    verifier = b64url(os.urandom(48))
    challenge = b64url(hashlib.sha256(verifier.encode("ascii")).digest())
    state = b64url(os.urandom(18))
    params = {"client_id": cid, "response_type": "code", "redirect_uri": redirect_uri, "response_mode": "query",
              "scope": MS_SCOPES, "state": state, "code_challenge": challenge, "code_challenge_method": "S256",
              "prompt": "select_account"}
    if login_hint:
        params["login_hint"] = login_hint
    with OAUTH_LOCK:
        now = time.time()
        for k in [k for k, v in OAUTH_PENDING.items() if now - v["t"] > 1800]:
            OAUTH_PENDING.pop(k, None)
        OAUTH_PENDING[state] = {"t": now, "verifier": verifier, "redirect": redirect_uri, "client_id": cid,
                                "result": None, "error": None}
    return state, MS_AUTHORITY + "/authorize?" + urllib.parse.urlencode(params)


def ms_oauth_finish(state, code, error=None, error_desc=None):
    with OAUTH_LOCK:
        p = OAUTH_PENDING.get(state or "")
    if not p:
        raise MailError("This sign-in has expired. Start it again in MailNex.")
    if error or not code:
        p["error"] = (error_desc or error or "Sign-in was cancelled.").split("\r\n")[0]
        return p
    try:
        tok = oauth_post(MS_AUTHORITY + "/token", {"client_id": p["client_id"], "grant_type": "authorization_code",
                                                   "code": code, "redirect_uri": p["redirect"],
                                                   "code_verifier": p["verifier"], "scope": MS_SCOPES})
    except MailError as e:
        p["error"] = str(e)
        return p
    claims = jwt_claims(tok.get("id_token") or "")
    p["result"] = {"provider": "microsoft", "client_id": p["client_id"],
                   "refresh_token": tok.get("refresh_token") or "", "access_token": tok.get("access_token") or "",
                   "expires": time.time() + int(tok.get("expires_in") or 3600),
                   "email": (claims.get("email") or claims.get("preferred_username") or "").strip(),
                   "name": (claims.get("name") or "").strip(), "tid": claims.get("tid") or ""}
    return p


def oauth_token(a):
    """A current access token for an account that signs in with Microsoft (refreshed when needed)."""
    o = dict(a.get("oauth") or {})
    if o.get("access_token") and float(o.get("expires") or 0) - 120 > time.time():
        return o["access_token"]
    if not o.get("refresh_token"):
        raise LoginError("Sign in with Microsoft again: Settings \u2192 this account \u2192 Sign in with Microsoft.", a["id"])
    with OAUTH_LOCK:
        if HUB is not None:                         # another connection may have refreshed it already
            cur = (HUB.store.get(a["id"]) or {}).get("oauth") or {}
            if cur.get("access_token") and float(cur.get("expires") or 0) - 120 > time.time():
                a["oauth"] = cur
                return cur["access_token"]
            o = dict(cur or o)
        try:
            tok = oauth_post(MS_AUTHORITY + "/token", {"client_id": o.get("client_id") or ms_client_id(),
                                                       "grant_type": "refresh_token",
                                                       "refresh_token": o["refresh_token"], "scope": MS_SCOPES})
        except OAuthError as e:
            raise LoginError("Microsoft sign-in has expired (%s). Open Settings \u2192 this account and choose "
                             "Sign in with Microsoft again." % e, a["id"])
        o["access_token"] = tok.get("access_token") or ""
        o["expires"] = time.time() + int(tok.get("expires_in") or 3600)
        if tok.get("refresh_token"):
            o["refresh_token"] = tok["refresh_token"]
        a["oauth"] = o
        if HUB is not None:
            stored = HUB.store.get(a["id"])
            if stored is not None:
                stored["oauth"] = o
                HUB.store.upsert(stored)
        return o["access_token"]


def xoauth2(user, token):
    return ("user=%s\x01auth=Bearer %s\x01\x01" % (user, token)).encode("utf-8")


def uses_oauth(a):
    return a.get("auth") == "oauth2"


if sys.version_info >= (3, 9):
    IMAP_PLAIN, IMAP_SSL = imaplib.IMAP4, imaplib.IMAP4_SSL
else:
    class IMAP_PLAIN(imaplib.IMAP4):
        """imaplib.IMAP4 with the timeout argument Python 3.9 added."""

        def __init__(self, host="", port=imaplib.IMAP4_PORT, timeout=None):
            self._nx_timeout = timeout
            imaplib.IMAP4.__init__(self, host, port)

        def _create_socket(self):
            return socket.create_connection((self.host or None, self.port), self._nx_timeout)

    class IMAP_SSL(imaplib.IMAP4_SSL):
        """imaplib.IMAP4_SSL with the timeout argument Python 3.9 added."""

        def __init__(self, host="", port=imaplib.IMAP4_SSL_PORT, ssl_context=None, timeout=None):
            self._nx_timeout = timeout
            imaplib.IMAP4_SSL.__init__(self, host, port, ssl_context=ssl_context)

        def _create_socket(self):
            sock = socket.create_connection((self.host or None, self.port), self._nx_timeout)
            return self.ssl_context.wrap_socket(sock, server_hostname=self.host)


class ImapSession:
    """One kept-open IMAP connection per account (reconnects when dropped)."""

    def __init__(self, acct, password):
        self.acct, self.password = acct, password
        self.conn, self.caps, self.selected, self.folders = None, set(), None, None
        self.lock = threading.RLock()

    def _open(self):
        a = self.acct
        host, port, sec = a["in_host"], int(a["in_port"]), a["in_security"]
        if sec == "ssl":
            c = IMAP_SSL(host, port, ssl_context=new_ssl(host), timeout=NET_TIMEOUT)
        else:
            c = IMAP_PLAIN(host, port, timeout=NET_TIMEOUT)
            if sec == "starttls":
                c.starttls(ssl_context=new_ssl(host))
        try:
            if uses_oauth(a):
                tok = oauth_token(a)
                sent = []

                def sasl(_challenge):
                    if sent:                # the server sent an error report: answer with an empty line
                        return b""
                    sent.append(1)
                    return xoauth2(a["username"], tok)
                c.authenticate("XOAUTH2", sasl)
            else:
                try:
                    c.login(a["username"], self.password)
                except UnicodeEncodeError:
                    user, pw = a["username"].encode("utf-8"), self.password.encode("utf-8")
                    c.authenticate("PLAIN", lambda _: b"\0" + user + b"\0" + pw)
        except imaplib.IMAP4.error as e:
            try:
                c.shutdown()
            except Exception:
                pass
            raise LoginError(LOGIN_HINT.format(b2s(e.args[0]) if e.args else e), a["id"])
        try:
            typ, dat = c.capability()
            self.caps = set(b2s(dat[0]).upper().split()) if typ == "OK" and dat and dat[0] else set(c.capabilities)
        except Exception:
            self.caps = set(c.capabilities)
        self.conn, self.selected = c, None

    def close(self):
        with self.lock:
            if self.conn is not None:
                try:
                    self.conn.logout()
                except Exception:
                    pass
            self.conn = None

    def run(self, fn):
        with self.lock:
            for attempt in (1, 2):
                if self.conn is None:
                    self._open()
                try:
                    return fn(self.conn)
                except (imaplib.IMAP4.abort, OSError, EOFError):
                    try:
                        self.conn.shutdown()
                    except Exception:
                        pass
                    self.conn, self.selected = None, None
                    if attempt == 2:
                        raise

    def _select(self, c, folder):
        typ, dat = c.select(q(folder))
        if typ != "OK":
            self.selected = None
            raise MailError("Can't open the folder '%s': %s" % (imap_utf7_decode(folder), b2s(dat[0]) if dat else ""))
        self.selected = folder

    def _ensure(self, c, folder):
        if self.selected != folder:
            self._select(c, folder)

    # -- folders
    def list_folders(self, refresh=False):
        if self.folders is not None and not refresh:
            return self.folders

        def op(c):
            typ, dat = c.list()
            if typ != "OK":
                raise MailError("The server wouldn't list folders.")
            return parse_list(dat)

        entries = self.run(op)
        folders = []
        for name, delim, flags in entries:
            if "\\noselect" in flags or "\\nonexistent" in flags:
                continue
            parts = name.split(delim) if delim else [name]
            folders.append({"name": name, "parts": parts, "flags": flags, "role": None})
        used = set()
        for f in folders:
            if f["name"].upper() == "INBOX":
                f["role"] = "inbox"
                used.add("inbox")
                continue
            for fl in f["flags"]:
                r = ROLE_FLAGS.get(fl)
                if r and r not in used:
                    f["role"] = r
                    used.add(r)
                    break
        for f in folders:
            p = f["parts"]
            shallow = len(p) == 1 or (len(p) == 2 and p[0].upper() in ("INBOX", "[GMAIL]", "[GOOGLE MAIL]"))
            if f["role"] or not shallow:
                continue
            r = ROLE_NAMES.get(imap_utf7_decode(p[-1]).lower())
            if r and r not in used:
                f["role"] = r
                used.add(r)
        specials = sorted([f for f in folders if f["role"]], key=lambda f: ROLE_ORDER.index(f["role"]))
        others = sorted([f for f in folders if not f["role"]],
                        key=lambda f: [imap_utf7_decode(x).lower() for x in f["parts"]])
        out = []
        for f in specials:
            out.append({"name": f["name"], "label": ROLE_LABELS[f["role"]], "role": f["role"], "depth": 0})
        for f in others:
            p = f["parts"]
            depth = len(p) - 1 - (1 if len(p) > 1 and p[0].upper() == "INBOX" else 0)
            out.append({"name": f["name"], "label": imap_utf7_decode(p[-1]), "role": None, "depth": max(0, depth)})
        if not any(f["role"] == "inbox" for f in out):
            out.insert(0, {"name": "INBOX", "label": "Inbox", "role": "inbox", "depth": 0})
        self.folders = out
        return out

    def role_folder(self, role):
        for f in self.list_folders():
            if f["role"] == role:
                return f["name"]
        return None

    # -- messages
    def list_messages(self, folder, page, query):
        def op(c):
            self._select(c, folder)  # always re-select so new mail shows up
            if query:
                qq = re.sub(r"[\r\n\"\\]+", " ", query).strip()
                try:
                    qq.encode("ascii")
                    typ, dat = c.uid("SEARCH", "OR", "FROM", q(qq), "SUBJECT", q(qq))
                except UnicodeEncodeError:
                    c.literal = qq.encode("utf-8")
                    typ, dat = c.uid("SEARCH", "CHARSET", "UTF-8", "SUBJECT")
            else:
                typ, dat = c.uid("SEARCH", "ALL")
            uids = sorted(int(x) for x in (dat[0] or b"").split()) if typ == "OK" and dat else []
            total = len(uids)
            end = max(0, total - page * PAGE)
            start = max(0, end - PAGE)
            chunk = uids[start:end]
            msgs = []
            if chunk:
                typ, fd = c.uid("FETCH", ",".join(map(str, chunk)),
                                "(UID FLAGS RFC822.SIZE BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE CONTENT-TYPE)])")
                by_uid = {}
                for meta, body in iter_fetch(fd):
                    mu = re.search(rb"UID (\d+)", meta)
                    if not mu or body is None:
                        continue
                    fl = re.search(rb"FLAGS \(([^)]*)\)", meta)
                    flags = b2s(fl.group(1)).lower().split() if fl else []
                    sz = re.search(rb"RFC822\.SIZE (\d+)", meta)
                    s = summarize(body, int(mu.group(1)), int(sz.group(1)) if sz else 0)
                    s["seen"] = "\\seen" in flags
                    s["flagged"] = "\\flagged" in flags
                    by_uid[int(mu.group(1))] = s
                msgs = [by_uid[u] for u in reversed(chunk) if u in by_uid]
            unseen = None
            if page == 0 and not query:
                typ, ud = c.uid("SEARCH", "UNSEEN")
                unseen = len(ud[0].split()) if typ == "OK" and ud and ud[0] else 0
            return {"messages": msgs, "total": total, "page": page, "more": start > 0, "unseen": unseen}

        return self.run(op)

    def get_raw(self, folder, uid):
        uid = int(uid)

        def op(c):
            self._ensure(c, folder)
            typ, fd = c.uid("FETCH", str(uid), "(UID BODY[])")   # BODY[] also marks it as read
            for meta, body in iter_fetch(fd):
                if body is None:
                    continue
                mu = re.search(rb"UID (\d+)", meta)
                if mu is None or int(mu.group(1)) == uid:
                    return body
            raise MailError("That message is no longer on the server (it may have been moved or deleted).")

        return self.run(op)

    def set_seen(self, folder, ids, seen):
        s = uidset(ids)

        def op(c):
            self._ensure(c, folder)
            typ, dat = c.uid("STORE", s, "+FLAGS" if seen else "-FLAGS", "(\\Seen)")
            if typ != "OK":
                raise MailError("Couldn't update the message: %s" % b2s(dat[0] if dat else ""))

        self.run(op)

    def delete(self, folder, ids):
        s = uidset(ids)
        trash = self.role_folder("trash")

        def op(c):
            self._ensure(c, folder)
            if trash and trash != folder:
                if "MOVE" in self.caps:
                    typ, dat = c.uid("MOVE", s, q(trash))
                    if typ == "OK":
                        return "trash"
                typ, dat = c.uid("COPY", s, q(trash))
                if typ != "OK":
                    raise MailError("Couldn't move to Trash: %s" % b2s(dat[0] if dat else ""))
            typ, dat = c.uid("STORE", s, "+FLAGS", "(\\Deleted)")
            if typ != "OK":
                raise MailError("Couldn't delete: %s" % b2s(dat[0] if dat else ""))
            if "UIDPLUS" in self.caps:
                c.uid("EXPUNGE", s)
            else:
                c.expunge()
            return "trash" if trash and trash != folder else "deleted"

        return self.run(op)

    def append_sent(self, msg_bytes):
        sent = self.role_folder("sent")
        if not sent:
            return False

        def op(c):
            typ, _ = c.append(q(sent), "(\\Seen)", imaplib.Time2Internaldate(time.time()), msg_bytes)
            return typ == "OK"

        return self.run(op)


# --------------------------------------------------------------------------- POP3

class PopSession:
    """POP3 opens a short session per action (servers lock the mailbox while connected)."""

    def __init__(self, acct, password, store):
        self.acct, self.password, self.store = acct, password, store
        self.lock = threading.Lock()
        self.headers = {}  # uid -> summary (POP messages never change)

    def close(self):
        pass

    def _open(self):
        a = self.acct
        host, port, sec = a["in_host"], int(a["in_port"]), a["in_security"]
        if sec == "ssl":
            p = poplib.POP3_SSL(host, port, timeout=NET_TIMEOUT, context=new_ssl(host))
        else:
            p = poplib.POP3(host, port, timeout=NET_TIMEOUT)
            if sec == "starttls":
                p.stls(context=new_ssl(host))
        try:
            if uses_oauth(a):
                p._shortcmd("AUTH XOAUTH2")
                p._shortcmd(base64.b64encode(xoauth2(a["username"], oauth_token(a))).decode("ascii"))
            else:
                p.user(a["username"])
                p.pass_(self.password)
        except poplib.error_proto as e:
            try:
                p.close()
            except Exception:
                pass
            raise LoginError(LOGIN_HINT.format(b2s(e.args[0]) if e.args else e), a["id"])
        return p

    def _with(self, fn):
        with self.lock:
            p = self._open()
            try:
                return fn(p)
            finally:
                try:
                    p.quit()          # QUIT is what makes deletions permanent
                except Exception:
                    try:
                        p.close()
                    except Exception:
                        pass

    @staticmethod
    def _uidl(p):
        try:
            _, lines, _ = p.uidl()
            pairs = []
            for ln in lines:
                bits = b2s(ln).split(None, 1)
                if len(bits) == 2 and bits[0].isdigit():
                    pairs.append((int(bits[0]), bits[1].strip()))
            return sorted(pairs)
        except poplib.error_proto:   # server without UIDL: fall back to numbers
            _, lines, _ = p.list()
            return [(int(b2s(ln).split()[0]), "n" + b2s(ln).split()[0]) for ln in lines]

    @staticmethod
    def _sizes(p):
        try:
            _, lines, _ = p.list()
            return {int(b2s(ln).split()[0]): int(b2s(ln).split()[1]) for ln in lines}
        except Exception:
            return {}

    def list_messages(self, page, query):
        aid = self.acct["id"]

        def op(p):
            pairs = self._uidl(p)
            sizes = self._sizes(p)
            live = {u for _, u in pairs}
            for u in list(self.headers):
                if u not in live:
                    del self.headers[u]
            seen = self.store.pop_seen(aid)
            if seen is None:              # first time: treat mail that is already there as read
                seen = set(live)
                self.store.set_pop_seen(aid, seen)
            elif not seen <= live:
                seen &= live
                self.store.set_pop_seen(aid, seen)

            def summary(num, uid):
                if uid not in self.headers:
                    try:
                        _, lines, _ = p.top(num, 0)
                    except poplib.error_proto:
                        _, lines, _ = p.retr(num)
                    raw = b"\r\n".join(lines)
                    self.headers[uid] = summarize(raw.split(b"\r\n\r\n", 1)[0], uid, sizes.get(num, 0))
                s = dict(self.headers[uid])
                s["seen"] = uid in seen
                return s

            ordered = list(reversed(pairs))   # newest first
            start = page * PAGE
            if query:
                ql = query.lower()
                hits = []
                for num, uid in ordered[:POP_SEARCH_LIMIT]:
                    s = summary(num, uid)
                    if ql in ("%s %s %s" % (s["subject"], s["from"], s["to"])).lower():
                        hits.append(s)
                return {"messages": hits[start:start + PAGE], "total": len(hits), "page": page,
                        "more": start + PAGE < len(hits), "unseen": None}
            msgs = [summary(n, u) for n, u in ordered[start:start + PAGE]]
            return {"messages": msgs, "total": len(ordered), "page": page,
                    "more": start + PAGE < len(ordered), "unseen": len(live - seen) if page == 0 else None}

        return self._with(op)

    def get_raw(self, uid):
        def op(p):
            for num, u in self._uidl(p):
                if u == uid:
                    _, lines, _ = p.retr(num)
                    return b"\r\n".join(lines) + b"\r\n"
            raise MailError("That message is no longer on the server.")

        raw = self._with(op)
        self.mark_seen([uid], True)
        return raw

    def mark_seen(self, uids, seen):
        aid = self.acct["id"]
        cur = self.store.pop_seen(aid) or set()
        new = (cur | set(uids)) if seen else (cur - set(uids))
        if new != cur:
            self.store.set_pop_seen(aid, new)

    def delete(self, uids):
        want = set(uids)

        def op(p):
            n = 0
            for num, u in self._uidl(p):
                if u in want:
                    p.dele(num)
                    n += 1
            return n

        n = self._with(op)
        for u in want:
            self.headers.pop(u, None)
        self.mark_seen(list(want), False)
        return n


# --------------------------------------------------------------------------- SMTP

def smtp_connect(a, password):
    host, port, sec = a["smtp_host"], int(a["smtp_port"]), a["smtp_security"]
    if sec == "ssl":
        s = smtplib.SMTP_SSL(host, port, context=new_ssl(host), timeout=NET_TIMEOUT)
        s.ehlo()
    else:
        s = smtplib.SMTP(host, port, timeout=NET_TIMEOUT)
        s.ehlo()
        if sec == "starttls":
            s.starttls(context=new_ssl(host))
            s.ehlo()
    user = a.get("smtp_username") or a["username"]
    if uses_oauth(a):
        code, resp = s.docmd("AUTH", "XOAUTH2 " + base64.b64encode(xoauth2(user, oauth_token(a))).decode("ascii"))
        if code == 334:              # error details follow; finish the exchange to read the result
            code, resp = s.docmd("")
        if code != 235:
            try:
                s.close()
            except Exception:
                pass
            raise LoginError("Microsoft refused sending (%s %s). Sign in with Microsoft again in Settings."
                             % (code, b2s(resp)), a["id"])
    elif s.has_extn("auth"):
        try:
            s.login(user, password)
        except smtplib.SMTPAuthenticationError as e:
            try:
                s.close()
            except Exception:
                pass
            raise LoginError(LOGIN_HINT.format("%s %s" % (e.smtp_code, b2s(e.smtp_error))), a["id"])
    return s


def one_line(v):
    return re.sub(r"[\r\n]+", " ", str(v or "")).strip()


def addr_field(v):
    """A To/Cc/Bcc field as typed; Outlook users often separate with ';'."""
    return re.sub(r"\s*;\s*", ", ", one_line(v)).strip(" ,")


def recipients_of(*fields):
    out = []
    for f in fields:
        f = addr_field(f)
        if not f:
            continue
        try:
            found = [a for _, a in email.utils.getaddresses([f]) if a and "@" in a]
        except Exception:
            found = []
        if not found:   # strict parser gave up: pick out anything that looks like an address
            found = re.findall(r"[^\s<>,;\"']+@[^\s<>,;\"']+", f)
        out.extend(x for x in found if x not in out)
    return out


def build_message(a, d, extra_atts):
    try:
        msg = EmailMessage()
        local, _, domain = a["email"].rpartition("@")
        msg["From"] = Address(display_name=a.get("display_name") or "", username=local, domain=domain)
        if addr_field(d.get("to")):
            msg["To"] = addr_field(d.get("to"))
        if addr_field(d.get("cc")):
            msg["Cc"] = addr_field(d.get("cc"))
        msg["Subject"] = one_line(d.get("subject"))
        msg["Date"] = email.utils.formatdate(localtime=True)
        msg["Message-ID"] = email.utils.make_msgid(domain=domain or None)
        if one_line(d.get("in_reply_to")):
            msg["In-Reply-To"] = one_line(d.get("in_reply_to"))
        if one_line(d.get("references")):
            msg["References"] = one_line(d.get("references"))
        msg.set_content(str(d.get("body") or "").replace("\r\n", "\n"))
        atts = []
        for att in d.get("attachments") or []:
            atts.append((str(att.get("name") or "attachment"), str(att.get("type") or ""),
                         base64.b64decode(att.get("data") or "")))
        atts.extend(extra_atts)
        for name, ctype, data in atts:
            ctype = ctype or mimetypes.guess_type(name)[0] or "application/octet-stream"
            if "/" not in ctype or ctype.startswith(("message/", "multipart/")):
                ctype = "application/octet-stream"
            main, sub = ctype.split("/", 1)
            msg.add_attachment(data, maintype=main, subtype=sub, filename=name)
        return msg
    except MailError:
        raise
    except Exception as e:
        raise MailError("Couldn't build the email: %s" % e)


# --------------------------------------------------------------------------- the hub

class Hub:
    """Holds accounts, in-memory passwords, open connections and a small message cache."""

    def __init__(self, store, port, config_dir):
        self.store, self.port, self.config_dir = store, port, config_dir
        self.lock = threading.RLock()
        self.passwords, self.sessions = {}, {}
        self.cache, self.cache_size = OrderedDict(), 0
        self.lan_server = self.lan_url = self.lan_error = None
        self.lan_ip = None
        self.fails = {}
        self.push = None

    # access code / sign-in
    @property
    def code(self):
        return self.store.data["code"]

    def cookie_token(self):
        return hmac.new(self.code.encode(), b"mailnex-session-v1", hashlib.sha256).hexdigest()

    def check_code(self, given):
        return hmac.compare_digest(norm_code(given).encode(), self.code.encode())

    def rotate_code(self):
        with self.store.lock:
            self.store.data["code"] = new_code()
            self.store.save()

    def blocked(self, ip):
        n, t0 = self.fails.get(ip, (0, time.time()))
        if time.time() - t0 > 600:
            self.fails.pop(ip, None)
            return False
        return n >= 10

    def note_fail(self, ip):
        now = time.time()
        n, t0 = self.fails.get(ip, (0, now))
        if now - t0 > 600:
            n, t0 = 0, now
        self.fails[ip] = (n + 1, t0)

    # accounts & connections
    def account(self, acct_id):
        a = self.store.get(acct_id or "")
        if not a:
            raise MailError("That account no longer exists.")
        return a

    def password(self, a):
        if uses_oauth(a):
            return "oauth"
        pw = self.passwords.get(a["id"]) or a.get("password")
        if not pw:
            raise NeedPassword(a["id"])
        return pw

    def session(self, a):
        with self.lock:
            s = self.sessions.get(a["id"])
            if s is None:
                pw = self.password(a)
                s = ImapSession(a, pw) if a["protocol"] == "imap" else PopSession(a, pw, self.store)
                self.sessions[a["id"]] = s
            return s

    def drop(self, acct_id, forget=False):
        with self.lock:
            s = self.sessions.pop(acct_id, None)
            if forget:
                self.passwords.pop(acct_id, None)
            for k in [k for k in self.cache if k[0] == acct_id]:
                self.cache_size -= len(self.cache.pop(k))
        if s:
            threading.Thread(target=s.close, daemon=True).start()

    def lock_all(self):
        for a in self.store.accounts():
            if not a.get("password"):
                self.drop(a["id"], forget=True)

    def public_accounts(self):
        out = []
        for a in self.store.accounts():
            has_pw = bool(a.get("password") or self.passwords.get(a["id"])) or (
                uses_oauth(a) and bool((a.get("oauth") or {}).get("refresh_token")))
            a.pop("password", None)
            if uses_oauth(a):
                a["signin"] = (a.get("oauth") or {}).get("provider") or "microsoft"
            a.pop("oauth", None)
            a["locked"] = not has_pw
            out.append(a)
        return out

    # message cache
    def cache_get(self, key):
        with self.lock:
            v = self.cache.get(key)
            if v is not None:
                self.cache.move_to_end(key)
            return v

    def cache_put(self, key, raw):
        with self.lock:
            old = self.cache.pop(key, None)
            if old is not None:
                self.cache_size -= len(old)
            self.cache[key] = raw
            self.cache_size += len(raw)
            while self.cache and (len(self.cache) > 40 or self.cache_size > 80 * 1024 * 1024):
                _, v = self.cache.popitem(last=False)
                self.cache_size -= len(v)

    def raw(self, a, folder, mid, use_cache=True):
        key = (a["id"], folder, str(mid))
        if use_cache:
            r = self.cache_get(key)
            if r is not None:
                return r
        s = self.session(a)
        r = s.get_raw(folder, mid) if a["protocol"] == "imap" else s.get_raw(str(mid))
        self.cache_put(key, r)
        return r

    # phone access
    def set_lan(self, on, persist=True):
        with self.lock:
            if on and not self.lan_server:
                ip = lan_ip()
                if not ip:
                    self.lan_error = "This computer doesn't seem to be on a Wi-Fi or local network."
                else:
                    try:
                        srv = make_server(ip, self.port)
                        threading.Thread(target=srv.serve_forever, daemon=True).start()
                        self.lan_server, self.lan_ip = srv, ip
                        self.lan_url, self.lan_error = "http://%s:%d/" % (ip, self.port), None
                    except OSError as e:
                        self.lan_error = "Couldn't open %s:%d for your phone (%s)." % (ip, self.port, e.strerror or e)
            elif not on and self.lan_server:
                srv = self.lan_server
                self.lan_server = self.lan_url = self.lan_ip = None
                threading.Thread(target=lambda: (srv.shutdown(), srv.server_close()), daemon=True).start()
            if persist:
                self.store.data["lan"] = bool(on)
                self.store.save()


def lan_ip():
    for target in ("10.255.255.255", "8.8.8.8"):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            try:
                s.connect((target, 1))   # UDP connect sends nothing; it just picks the right network card
                ip = s.getsockname()[0]
            finally:
                s.close()
            if ip and not ip.startswith("127.") and ip != "0.0.0.0":
                return ip
        except OSError:
            pass
    try:
        ip = socket.gethostbyname(socket.gethostname())
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    return None


HUB = None  # set in main()


# --------------------------------------------------------------------------- API routes

HOST_RE = re.compile(r"^[A-Za-z0-9.-]{1,253}$")
SECURITIES = ("ssl", "starttls", "none")


def clean_account(d, existing):
    a = {"id": existing["id"] if existing else uuid.uuid4().hex[:10]}
    a["display_name"] = one_line(d.get("display_name"))[:100]
    a["email"] = one_line(d.get("email"))
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", a["email"]):
        raise MailError("Enter a valid email address.")
    a["protocol"] = "pop" if d.get("protocol") == "pop" else "imap"

    def host(key, label):
        v = one_line(d.get(key)).lower()
        if not HOST_RE.match(v):
            raise MailError("Enter the %s server name (for example mail.example.com)." % label)
        return v

    def port(key, default):
        try:
            p = int(d.get(key) or default)
        except (TypeError, ValueError):
            raise MailError("Ports must be numbers.")
        if not 1 <= p <= 65535:
            raise MailError("Ports must be between 1 and 65535.")
        return p

    def sec(key):
        v = d.get(key)
        return v if v in SECURITIES else "ssl"

    a["in_host"] = host("in_host", "incoming")
    a["in_port"] = port("in_port", 993 if a["protocol"] == "imap" else 995)
    a["in_security"] = sec("in_security")
    a["username"] = one_line(d.get("username")) or a["email"]
    a["smtp_host"] = host("smtp_host", "outgoing (SMTP)")
    a["smtp_port"] = port("smtp_port", 465)
    a["smtp_security"] = sec("smtp_security")
    a["smtp_username"] = one_line(d.get("smtp_username"))
    a["save_sent"] = bool(d.get("save_sent", True))
    a["remember"] = bool(d.get("remember", False))
    a["signature"] = str(d.get("signature") or "")[:2000]
    return a


def test_account(a, pw):
    problems = []
    try:
        if a["protocol"] == "imap":
            s = ImapSession(a, pw)
            s._open()
            s.close()
        else:
            PopSession(a, pw, None)._open().quit()
    except Exception as e:
        problems.append("Receiving (%s): %s" % (a["protocol"].upper(), friendly(e, a["in_host"])))
    try:
        smtp_connect(a, pw).quit()
    except Exception as e:
        problems.append("Sending (SMTP): %s" % friendly(e, a["smtp_host"]))
    return problems


def r_info(h, qs, d):
    return {
        "version": VERSION,
        "accounts": HUB.public_accounts(),
        "lan": bool(HUB.lan_server),
        "lan_url": HUB.lan_url,
        "lan_error": HUB.lan_error,
        "code": show_code(HUB.code),
        "config": HUB.config_dir,
        "page_size": PAGE,
        "push": HUB.push.info() if HUB.push else None,
        "os": os.name,
        "ms_client_id": ms_client_id(),
        "electron": ELECTRON,
    }


def r_discover(h, qs, d):
    return discover(qs.get("email") or "")


def r_push_key(h, qs, d):
    sa = d.get("service_account")
    if isinstance(sa, str):
        try:
            sa = json.loads(sa)
        except ValueError:
            raise MailError("That isn't a valid JSON file.")
    if not isinstance(sa, dict) or sa.get("type") != "service_account":
        raise MailError("Choose the service-account key file from Firebase (Project settings > Service accounts > "
                        "Generate new private key). The google-services.json file is a different one.")
    HUB.push.set_key(sa)
    HUB.push.set_enabled(True)
    return r_info(h, qs, d)


def r_push_toggle(h, qs, d):
    if d.get("enabled") and not HUB.push.sender:
        raise MailError("Add your Firebase service-account key first.")
    HUB.push.set_enabled(bool(d.get("enabled")))
    return r_info(h, qs, d)


def r_push_test(h, qs, d):
    n = HUB.push.test()
    return {"ok": True, "sent": n}


def r_folders(h, qs, d):
    a = HUB.account(qs.get("acct"))
    if a["protocol"] == "pop":
        return {"folders": [{"name": "INBOX", "label": "Inbox", "role": "inbox", "depth": 0}]}
    return {"folders": HUB.session(a).list_folders(refresh=qs.get("refresh") == "1")}


def r_messages(h, qs, d):
    a = HUB.account(qs.get("acct"))
    try:
        page = max(0, int(qs.get("page") or 0))
    except ValueError:
        page = 0
    query = (qs.get("q") or "").strip()[:200]
    s = HUB.session(a)
    if a["protocol"] == "imap":
        return s.list_messages(qs.get("folder") or "INBOX", page, query)
    return s.list_messages(page, query)


def r_message(h, qs, d):
    a = HUB.account(qs.get("acct"))
    folder, mid = qs.get("folder") or "INBOX", qs.get("id") or ""
    raw = HUB.raw(a, folder, mid, use_cache=False)
    m = parse_message(raw)
    m.update({"id": mid, "folder": folder})
    return m


def r_attachment(h, qs, d):
    a = HUB.account(qs.get("acct"))
    raw = HUB.raw(a, qs.get("folder") or "INBOX", qs.get("id") or "")
    try:
        idx = int(qs.get("part"))
    except (TypeError, ValueError):
        raise MailError("Bad attachment number.")
    name, ctype, data = get_attachment(raw, idx)
    ascii_name = re.sub(r"[^A-Za-z0-9._ -]", "_", name) or "attachment"
    h.send_bytes(200, data, "application/octet-stream", [
        ("Content-Disposition", "attachment; filename=\"%s\"; filename*=UTF-8''%s" % (ascii_name, quote(name))),
        ("Content-Security-Policy", "sandbox"),
    ])
    return None


def r_save_account(h, qs, d):
    existing = HUB.store.get(d.get("id")) if d.get("id") else None
    a = clean_account(d, existing)
    if d.get("auth") == "oauth2":
        return save_oauth_account(a, d, existing)
    pw = d.get("password") or ""
    if not pw:
        pw = HUB.passwords.get(a["id"]) or (existing or {}).get("password") or ""
    if not pw:
        raise MailError("Enter your password (or app password).")
    if not d.get("skip_test"):
        problems = test_account(a, pw)
        if problems:
            return {"ok": False, "problems": problems}
    if a["remember"]:
        a["password"] = pw
    HUB.drop(a["id"], forget=True)
    HUB.passwords[a["id"]] = pw
    HUB.store.upsert(a)
    pub = dict(a)
    pub.pop("password", None)
    return {"ok": True, "account": pub}


def save_oauth_account(a, d, existing):
    state = str(d.get("oauth_state") or "")
    with OAUTH_LOCK:
        p = OAUTH_PENDING.get(state) if state else None
    if p and p.get("result"):
        o = p["result"]
    elif existing and existing.get("oauth"):
        o = existing["oauth"]
    else:
        raise MailError("Sign in with Microsoft first.")
    a["auth"] = "oauth2"
    a["oauth"] = {k: o.get(k) for k in ("provider", "client_id", "refresh_token", "access_token", "expires", "tid")}
    a["remember"] = True
    a.pop("password", None)
    if not d.get("skip_test"):
        problems = test_account(a, "oauth")
        if problems:
            return {"ok": False, "problems": problems}
    with OAUTH_LOCK:
        OAUTH_PENDING.pop(state, None)
    HUB.drop(a["id"], forget=True)
    HUB.store.upsert(a)
    pub = dict(a)
    pub.pop("oauth", None)
    pub["signin"] = "microsoft"
    return {"ok": True, "account": pub}


def r_oauth_start(h, qs, d):
    state, url = ms_oauth_start("http://localhost:%d/oauth" % HUB.port, one_line(qs.get("email"))[:200])
    return {"state": state, "url": url}


def r_oauth_result(h, qs, d):
    with OAUTH_LOCK:
        p = OAUTH_PENDING.get(qs.get("state") or "")
    if not p:
        return {"done": True, "error": "This sign-in has expired. Start it again."}
    if p.get("error"):
        return {"done": True, "error": p["error"]}
    r = p.get("result")
    if not r:
        return {"done": False}
    return {"done": True, "email": r["email"], "name": r["name"], "work": bool(r["tid"] and r["tid"] != MS_CONSUMER_TENANT)}


def r_ms_client(h, qs, d):
    cid = one_line(d.get("client_id")).strip()
    if cid and not re.match(r"^[0-9a-fA-F-]{36}$", cid):
        raise MailError("That doesn't look like a Microsoft app ID (it looks like 1a2b3c4d-1234-5678-9abc-1234567890ab).")
    with HUB.store.lock:
        HUB.store.data["ms_client_id"] = cid
        HUB.store.save()
    return r_info(h, qs, d)


OAUTH_DONE_HTML = """<!doctype html><html><head><meta charset="utf-8"><title>MailNex</title>
<style>body{font:16px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:flex;align-items:center;
justify-content:center;height:100vh;margin:0;background:#f4f7f2;color:#1d2330}div{background:#fff;padding:28px 34px;
border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.08);max-width:420px;text-align:center}h1{font-size:20px;margin:0 0 8px;
color:{{color}}}</style></head><body><div><h1>{{title}}</h1><p>{{text}}</p></div>
<script>setTimeout(function(){window.close()},{{delay}})</script></body></html>"""


def r_delete_account(h, qs, d):
    aid = d.get("id") or ""
    HUB.drop(aid, forget=True)
    HUB.store.remove(aid)
    return {"ok": True}


def r_unlock(h, qs, d):
    a = HUB.account(d.get("acct"))
    pw = str(d.get("password") or "")
    if not pw:
        raise MailError("Enter the password.")
    HUB.drop(a["id"], forget=True)
    if a["protocol"] == "imap":
        s = ImapSession(a, pw)
        s._open()
        s.close()
    else:
        PopSession(a, pw, None)._open().quit()
    HUB.passwords[a["id"]] = pw
    if d.get("remember"):
        a["password"], a["remember"] = pw, True
        HUB.store.upsert(a)
    return {"ok": True}


def r_lock(h, qs, d):
    HUB.lock_all()
    return {"ok": True}


def r_flag(h, qs, d):
    a = HUB.account(d.get("acct"))
    ids = [str(x) for x in d.get("ids") or []]
    s = HUB.session(a)
    if a["protocol"] == "imap":
        s.set_seen(d.get("folder") or "INBOX", ids, bool(d.get("seen")))
    else:
        s.mark_seen(ids, bool(d.get("seen")))
    return {"ok": True}


def r_delete(h, qs, d):
    a = HUB.account(d.get("acct"))
    ids = [str(x) for x in d.get("ids") or []]
    if not ids:
        raise MailError("Nothing selected.")
    s = HUB.session(a)
    if a["protocol"] == "imap":
        result = s.delete(d.get("folder") or "INBOX", ids)
    else:
        s.delete(ids)
        result = "deleted"
    return {"ok": True, "result": result}


def r_send(h, qs, d):
    a = HUB.account(d.get("acct"))
    pw = HUB.password(a)
    extra = []
    fwd = d.get("forward")
    if isinstance(fwd, dict) and fwd.get("id"):
        src = HUB.account(fwd.get("acct") or a["id"])
        extra = all_attachments(HUB.raw(src, fwd.get("folder") or "INBOX", str(fwd["id"])))
    msg = build_message(a, d, extra)
    recipients = recipients_of(d.get("to"), d.get("cc"), d.get("bcc"))
    if not recipients:
        raise MailError("Add at least one recipient.")
    s = smtp_connect(a, pw)
    try:
        refused = s.send_message(msg, from_addr=a["email"], to_addrs=recipients)
    finally:
        try:
            s.quit()
        except Exception:
            pass
    warning = None
    if refused:
        warning = "Sent, but these addresses were refused: %s" % ", ".join(refused)
    if addr_field(d.get("bcc")):
        msg["Bcc"] = addr_field(d.get("bcc"))
    saved = False
    if a["protocol"] == "imap" and a.get("save_sent", True):
        try:
            saved = HUB.session(a).append_sent(msg.as_bytes())
        except Exception as e:
            warning = (warning + "\n" if warning else "") + "Sent, but couldn't save a copy in Sent: %s" % friendly(e)
    return {"ok": True, "saved": saved, "warning": warning}


def r_phone(h, qs, d):
    HUB.set_lan(bool(d.get("enabled")))
    return r_info(h, qs, d)


def r_new_code(h, qs, d):
    HUB.rotate_code()
    h.extra_cookie = True
    return r_info(h, qs, d)


ROUTES = {
    ("GET", "/api/info"): r_info,
    ("GET", "/api/folders"): r_folders,
    ("GET", "/api/messages"): r_messages,
    ("GET", "/api/message"): r_message,
    ("GET", "/api/attachment"): r_attachment,
    ("POST", "/api/account/save"): r_save_account,
    ("POST", "/api/account/delete"): r_delete_account,
    ("POST", "/api/unlock"): r_unlock,
    ("POST", "/api/lock"): r_lock,
    ("POST", "/api/flag"): r_flag,
    ("POST", "/api/delete"): r_delete,
    ("POST", "/api/send"): r_send,
    ("POST", "/api/phone"): r_phone,
    ("POST", "/api/newcode"): r_new_code,
    ("GET", "/api/discover"): r_discover,
    ("GET", "/api/oauth/start"): r_oauth_start,
    ("GET", "/api/oauth/result"): r_oauth_result,
    ("POST", "/api/ms_client"): r_ms_client,
    ("POST", "/api/push/key"): r_push_key,
    ("POST", "/api/push/toggle"): r_push_toggle,
    ("POST", "/api/push/test"): r_push_test,
}


# --------------------------------------------------------------------------- HTTP server

def host_allowed(host_header):
    host = (host_header or "").strip()
    if host.startswith("["):
        name = host[1:host.find("]")] if "]" in host else host
    else:
        name = host.rsplit(":", 1)[0]
    name = name.lower()
    if name in ("localhost",) or name.endswith(".local"):
        return True
    try:
        ipaddress.ip_address(name)   # plain IP addresses can't be used for DNS-rebinding tricks
        return True
    except ValueError:
        return False


class Handler(BaseHTTPRequestHandler):
    server_version = "MailNex"
    sys_version = ""
    protocol_version = "HTTP/1.1"
    extra_cookie = False

    def log_message(self, fmt, *args):
        if DEBUG:
            sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    # -- helpers
    def send_bytes(self, code, body, ctype, headers=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        if self.extra_cookie:
            self.send_header("Set-Cookie", self.cookie_header())
        for k, v in headers or []:
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_json(self, obj, code=200):
        self.send_bytes(code, json.dumps(obj).encode("utf-8"), "application/json; charset=utf-8")

    def cookie_header(self):
        return "nx_session=%s; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000" % HUB.cookie_token()

    def authed(self):
        m = re.search(r"(?:^|;\s*)nx_session=([0-9a-f]+)", self.headers.get("Cookie", ""))
        return bool(m) and hmac.compare_digest(m.group(1), HUB.cookie_token())

    def client_ip(self):
        return self.client_address[0]

    # -- verbs
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if not host_allowed(self.headers.get("Host")):
            return self.send_bytes(403, b"Unexpected host name.", "text/plain")
        u = urlparse(self.path)
        qs = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path in ("/icon.png", "/favicon.ico"):
            return self.send_bytes(200, ICON_PNG, "image/png", [("Cache-Control", "max-age=86400")])
        if u.path == "/chime.ogg":
            return self.send_bytes(200, CHIME_OGG, "audio/ogg", [("Cache-Control", "max-age=86400")])
        if u.path == "/logo.png":
            return self.send_bytes(200, LOGO_PNG, "image/png", [("Cache-Control", "max-age=86400")])
        if u.path == "/manifest.json":
            return self.send_bytes(200, MANIFEST.encode(), "application/manifest+json")
        if u.path == "/oauth":
            try:
                p = ms_oauth_finish(qs.get("state"), qs.get("code"), qs.get("error"), qs.get("error_description"))
                ok = bool(p.get("result"))
                title, text = (("You're signed in", "Go back to MailNex to finish adding the account.") if ok
                               else ("Sign-in didn't finish", p.get("error") or "Try again in MailNex."))
            except MailError as e:
                ok, title, text = False, "Sign-in didn't finish", str(e)
            page = (OAUTH_DONE_HTML.replace("{{title}}", htmlmod.escape(title)).replace("{{text}}", htmlmod.escape(text))
                    .replace("{{color}}", "#1f7a10" if ok else "#b91c1c").replace("{{delay}}", "900" if ok else "60000"))
            return self.send_bytes(200, page.encode("utf-8"), "text/html; charset=utf-8",
                                   [("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'")])
        if u.path == "/":
            if "code" in qs:
                ip = self.client_ip()
                if HUB.blocked(ip):
                    return self.page(LOGIN_HTML.replace("{{msg}}", "Too many wrong codes. Wait 10 minutes and try again."), 429)
                if HUB.check_code(qs["code"]):
                    HUB.fails.pop(ip, None)
                    self.send_response(303)
                    self.send_header("Location", "/")
                    self.send_header("Set-Cookie", self.cookie_header())
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                HUB.note_fail(ip)
                time.sleep(0.7)
                return self.page(LOGIN_HTML.replace("{{msg}}", "That code isn't right. Check the MailNex window on your PC."), 401)
            if self.authed():
                return self.page(APP_HTML)
            return self.page(LOGIN_HTML.replace("{{msg}}", ""))
        if u.path.startswith("/api/"):
            if not self.authed():
                return self.send_json({"error": "Not signed in", "code": "auth"}, 401)
            return self.api("GET", u.path, qs, None)
        self.send_bytes(404, b"Not found", "text/plain")

    def do_POST(self):
        if not host_allowed(self.headers.get("Host")):
            return self.send_bytes(403, b"Unexpected host name.", "text/plain")
        u = urlparse(self.path)
        if not u.path.startswith("/api/"):
            return self.send_bytes(404, b"Not found", "text/plain")
        if not self.authed():
            return self.send_json({"error": "Not signed in", "code": "auth"}, 401)
        if self.headers.get("X-MailNex") != "1":
            return self.send_json({"error": "Missing header"}, 403)
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length > MAX_REQUEST:
            self.close_connection = True
            return self.send_json({"error": "That's too big. Attachments are limited to about 25 MB."}, 413)
        try:
            data = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            return self.send_json({"error": "Bad request"}, 400)
        self.api("POST", u.path, {}, data)

    def page(self, html_text, code=200):
        csp = ("default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
               "img-src * data: blob:; connect-src 'self'; frame-src 'self' about:; base-uri 'none'; "
               "form-action 'self'; frame-ancestors 'none'")
        self.send_bytes(code, html_text.encode("utf-8"), "text/html; charset=utf-8",
                        [("Content-Security-Policy", csp)])

    def api(self, method, path, qs, data):
        route = ROUTES.get((method, path))
        if not route:
            return self.send_json({"error": "Unknown action"}, 404)
        try:
            result = route(self, qs, data or {})
            if result is not None:
                self.send_json(result)
        except NeedPassword as e:
            self.send_json({"error": "Password needed", "code": "password_required", "acct": e.acct_id}, 401)
        except LoginError as e:
            HUB.drop(e.acct_id, forget=True)
            self.send_json({"error": str(e), "code": "login_failed", "acct": e.acct_id}, 401)
        except MailError as e:
            self.send_json({"error": str(e)}, 400)
        except Exception as e:
            if DEBUG:
                traceback.print_exc()
            self.send_json({"error": friendly(e)}, 502)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != "nt"   # on Windows this would let two copies share a port


def make_server(host, port):
    return Server((host, port), Handler)


# --------------------------------------------------------------------------- static assets

ICON_PNG_B64 = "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"
ICON_PNG = base64.b64decode(ICON_PNG_B64)
LOGO_PNG = base64.b64decode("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")
LOGO_SMALL_B64 = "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"
CHIME_OGG = base64.b64decode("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")
TK_ICON_B64 = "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"

MANIFEST = json.dumps({
    "name": APP, "short_name": "MailNex", "start_url": "/", "display": "standalone",
    "background_color": "#ffffff", "theme_color": "#2B9A17",
    "icons": [{"src": "/icon.png", "sizes": "192x192", "type": "image/png"}],
})

LOGIN_HTML = r"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/icon.png"><title>MailNex</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f5f6f8;color:#1d2330}
@media (prefers-color-scheme:dark){body{background:#16181d;color:#e8eaf0}.card{background:#1d2027!important}input{background:#16181d;color:#e8eaf0;border-color:#2c313b!important}}
.card{background:#fff;padding:28px;border-radius:18px;width:min(380px,90vw);box-shadow:0 8px 30px rgba(0,0,0,.08)}
h1{font-size:20px;margin:12px 0 4px}p{margin:0 0 16px;color:#6b7385;font-size:14px}
input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #d9dde5;border-radius:12px;font-size:18px;letter-spacing:.08em;text-align:center}
button{margin-top:12px;width:100%;padding:12px;border:0;border-radius:12px;background:#2B9A17;color:#fff;font-size:16px}
.err{color:#dc2626;font-size:14px;margin-top:10px;min-height:1em}
</style></head><body><form class="card" method="get" action="/">
<img src="/logo.png" alt="MailNex" style="width:100%;max-width:300px;display:block;margin:0 auto 8px">
<p>Enter the access code shown in MailNex on your computer (Settings &gt; Phone access).</p>
<input name="code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="xxxxx-xxxxx" autofocus>
<button type="submit">Open mail</button><div class="err">{{msg}}</div></form></body></html>"""

APP_HTML = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#2B9A17">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="manifest" href="/manifest.json">
<link rel="icon" href="/icon.png">
<link rel="apple-touch-icon" href="/icon.png">
<title>MailNex</title>
<style>
:root{--bg:#ffffff;--bg2:#f4f7f3;--bg3:#e8eee6;--card:#ffffff;--fg:#17201a;--fg2:#5d6a61;--line:#e3e9e1;
  --acc:#1f8f12;--acc-strong:#166b0c;--acc-tint:#e3f4dd;--accfg:#fff;--unread:#1f8f12;--danger:#d92d20;
  --shadow:0 12px 36px rgba(16,40,20,.16);--shadow-sm:0 1px 3px rgba(16,40,20,.08);--r:14px}
@media (prefers-color-scheme:dark){:root{--bg:#121613;--bg2:#171c18;--bg3:#232b25;--card:#1b211c;--fg:#e7efe8;--fg2:#9aab9e;
  --line:#2a332c;--acc:#4cc23a;--acc-strong:#7ddb6d;--acc-tint:#1f3a1d;--accfg:#08200a;--unread:#7ddb6d;--shadow:0 12px 36px rgba(0,0,0,.55)}}
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{font:15px/1.45 "Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,Roboto,"Noto Sans",sans-serif;background:var(--bg);color:var(--fg);
  -webkit-tap-highlight-color:transparent;overflow:hidden;-webkit-font-smoothing:antialiased}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
.hidden{display:none!important}
::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-thumb{background:var(--bg3);border-radius:10px;border:2px solid transparent;background-clip:padding-box}
::-webkit-scrollbar-thumb:hover{background:var(--fg2);background-clip:padding-box;border:2px solid transparent}
#app{display:grid;grid-template-columns:256px 380px 1fr;height:100vh;height:100dvh}
#side{background:var(--bg2);overflow:auto;display:flex;flex-direction:column}
#list{background:var(--bg);border-left:1px solid var(--line);border-right:1px solid var(--line);display:flex;flex-direction:column;min-width:0;min-height:0;position:relative}
#read{display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--bg2)}
.bar{display:flex;align-items:center;gap:4px;padding:8px 10px;min-height:58px;flex-shrink:0}
#list>.bar{border-bottom:1px solid var(--line)}
.bar h1{font-size:19px;font-weight:700;letter-spacing:-.01em;margin:0 8px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ib{background:none;border:0;padding:9px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;color:var(--fg2);gap:6px;transition:background .15s,color .15s}
.ib:hover{background:var(--bg3);color:var(--fg)}
.ib svg,.btn svg{width:20px;height:20px;flex-shrink:0}
.brand{padding:16px 14px 6px}
.brand div{background:#fff;border-radius:16px;padding:10px 12px;box-shadow:var(--shadow-sm)}
.brand img{width:100%;display:block}
.sec{font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.09em;color:var(--fg2);padding:16px 20px 6px}
.nav{list-style:none;margin:0;padding:0 10px}
.nav li{padding:8px 12px;border-radius:12px;cursor:pointer;display:flex;gap:10px;align-items:center;white-space:nowrap;min-width:0;margin:1px 0;transition:background .15s}
.nav li:hover{background:var(--bg3)}
.nav li.on{background:var(--acc-tint);color:var(--acc-strong);font-weight:650}
.nav li .lbl{overflow:hidden;text-overflow:ellipsis;flex:1}
.nav li .n{font-size:12px;font-weight:700;background:var(--acc);color:var(--accfg);border-radius:999px;padding:1px 8px;min-width:22px;text-align:center}
.nav li svg{width:18px;height:18px;opacity:.75;flex-shrink:0}
.nav li .av{width:26px;height:26px;font-size:12px}
.side-foot{margin-top:auto;padding:14px;display:flex;gap:8px}
.av{width:40px;height:40px;border-radius:50%;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:15px;letter-spacing:.02em;user-select:none}
.btn{border:1px solid var(--line);background:var(--card);padding:9px 16px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap;font-weight:550;transition:background .15s,filter .15s}
.btn:hover{background:var(--bg3)}
.btn.pri{background:var(--acc);border-color:var(--acc);color:var(--accfg)}
.btn.pri:hover{filter:brightness(1.07);background:var(--acc)}
.btn.ms{background:#2f2f2f;border-color:#2f2f2f;color:#fff;padding:11px 18px}
.btn.ms:hover{background:#444}
.btn.danger{color:var(--danger)}
.btn:disabled{opacity:.6;cursor:default}
#searchbar{padding:10px;border-bottom:1px solid var(--line);gap:6px}
input[type=text],input[type=email],input[type=password],input[type=number],select,textarea{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--card);outline:none;transition:border-color .15s,box-shadow .15s}
input:focus,select:focus,textarea:focus{border-color:var(--acc);box-shadow:0 0 0 3px var(--acc-tint)}
#msgs{list-style:none;margin:0;padding:0 0 96px;overflow:auto;flex:1;min-height:0}
.day{position:sticky;top:0;z-index:2;background:var(--bg);font-size:12px;font-weight:700;color:var(--acc-strong);padding:12px 18px 6px;letter-spacing:.02em}
.msg{padding:11px 14px 11px 16px;cursor:pointer;position:relative;display:flex;gap:12px;align-items:flex-start;border-radius:14px;margin:2px 8px;transition:background .12s}
.msg:hover{background:var(--bg2)}
.msg.on{background:var(--acc-tint)}
.msg .txt{flex:1;min-width:0}
.msg .r1{display:flex;gap:8px;align-items:center}
.msg .who{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:550}
.msg .when{font-size:12px;color:var(--fg2);white-space:nowrap}
.msg .r1 svg{width:14px;height:14px;color:var(--fg2)}
.msg .subj{color:var(--fg2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;font-size:14px}
.msg.unread .who{font-weight:750;color:var(--fg)}
.msg.unread .subj{font-weight:650;color:var(--fg)}
.msg.unread .when{color:var(--acc-strong);font-weight:700}
.msg.unread::after{content:"";position:absolute;right:14px;bottom:16px;width:9px;height:9px;border-radius:50%;background:var(--unread)}
.empty{padding:48px 24px;text-align:center;color:var(--fg2);white-space:pre-line}
.more{margin:14px auto;display:flex}
#fab{position:absolute;right:20px;bottom:calc(20px + env(safe-area-inset-bottom));height:56px;padding:0 22px;border-radius:18px;border:0;background:var(--acc);color:var(--accfg);
  box-shadow:var(--shadow);display:flex;align-items:center;gap:9px;font-weight:700;font-size:15.5px;transition:transform .15s,filter .15s}
#fab:hover{filter:brightness(1.07);transform:translateY(-1px)}
#fab svg{width:22px;height:22px}
#read>.bar{background:var(--bg2)}
.rcard{margin:0 14px 12px;background:var(--card);border-radius:18px;box-shadow:var(--shadow-sm);display:flex;flex-direction:column;min-height:0;flex:1;overflow:hidden}
.rhead{padding:18px 22px 14px;border-bottom:1px solid var(--line);flex-shrink:0;max-height:48%;overflow:auto}
.rhead h2{margin:0 0 14px;font-size:21px;font-weight:700;line-height:1.3;letter-spacing:-.01em;overflow-wrap:anywhere}
.sender{display:flex;gap:12px;align-items:center}
.sender .av{width:46px;height:46px;font-size:17px}
.sender .who{flex:1;min-width:0}
.sender .nm{font-weight:700;font-size:15.5px;overflow-wrap:anywhere}
.sender .when{font-size:12.5px;color:var(--fg2);white-space:nowrap;align-self:flex-start;padding-top:3px}
.addr{color:var(--fg2);font-size:13.5px;user-select:text;overflow-wrap:anywhere}
.addrline{display:flex;align-items:center;gap:2px;min-width:0}
.addrline .addr{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.cp{flex-shrink:0;border:0;background:none;color:var(--fg2);padding:3px 5px;border-radius:7px;vertical-align:middle;line-height:0;margin-left:2px}
.cp:hover{background:var(--bg3);color:var(--acc-strong)}
.cp svg{width:14px;height:14px}
.rcpt{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px;font-size:13px}
.rcpt>.lab{color:var(--fg2);font-weight:650;margin-right:2px;min-width:22px}
.pchip{display:inline-flex;align-items:center;gap:6px;background:var(--bg2);border:1px solid var(--line);border-radius:999px;padding:3px 4px 3px 11px;max-width:100%}
.pchip b{font-weight:600}
.pchip .addr{font-size:12.5px}
.atts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.att{border:1px solid var(--line);background:var(--bg);border-radius:12px;padding:7px 12px 7px 7px;font-size:13px;text-decoration:none;color:var(--fg);display:inline-flex;gap:9px;align-items:center;max-width:100%;transition:background .15s}
.att:hover{background:var(--bg2)}
.att .ext{width:34px;height:34px;border-radius:9px;color:#fff;font-size:10px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
.att span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px}
.att small{color:var(--fg2);display:block}
.imgbar{padding:9px 22px;font-size:13px;background:var(--bg2);border-bottom:1px solid var(--line);display:flex;align-items:center;gap:10px;flex-wrap:wrap;flex-shrink:0}
.imgbar .btn{padding:5px 12px}
#frame{flex:1;border:0;width:100%;background:#fff;min-height:0}
.placeholder{flex:1;display:flex;align-items:center;justify-content:center;color:var(--fg2);flex-direction:column;gap:12px}
.placeholder .ring{width:96px;height:96px;border-radius:50%;background:var(--acc-tint);display:flex;align-items:center;justify-content:center;color:var(--acc-strong)}
.placeholder svg{width:44px;height:44px}
.sheet{position:fixed;inset:0;background:rgba(10,20,12,.45);display:none;align-items:center;justify-content:center;z-index:30;backdrop-filter:blur(2px)}
.sheet.on{display:flex}
.panel{background:var(--bg);width:min(720px,94vw);height:min(88vh,880px);border-radius:22px;display:flex;flex-direction:column;box-shadow:var(--shadow);overflow:hidden}
.panel>.bar{border-bottom:1px solid var(--line)}
.panel .body{padding:18px 22px;overflow:auto;flex:1}
#pw .panel{height:auto;width:min(440px,92vw)}
.field{display:flex;flex-direction:column;gap:6px;margin-bottom:14px}
.field>label{font-size:13px;color:var(--fg2);font-weight:550}
.row{display:flex;gap:10px}
.row>*{flex:1;min-width:0}
.row>.narrow{flex:0 0 110px}
.hint{font-size:13.5px;color:var(--fg2);background:var(--bg2);border-radius:14px;padding:12px 14px;margin-bottom:14px;line-height:1.55}
.hint b{color:var(--fg)}
.hint.ok{background:var(--acc-tint);color:var(--acc-strong)}
.hint.ok b{color:var(--acc-strong)}
.hint.warn{background:#fff4e5;color:#7a4300}
.hint.warn b{color:#5c3200}
.hint.bad{background:#fdecec;color:#991b1b;white-space:pre-line}
.hint ol{margin:6px 0 0;padding-left:20px}
@media (prefers-color-scheme:dark){.hint.warn{background:#3a2a12;color:#ffd59a}.hint.warn b{color:#ffe4bd}.hint.bad{background:#3b1717;color:#fecaca}}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.chip{background:var(--bg3);border-radius:999px;padding:4px 4px 4px 12px;font-size:13px;display:inline-flex;align-items:center;gap:2px;max-width:100%}
.chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chip button{border:0;background:none;padding:2px 8px;color:var(--fg2);font-size:16px;line-height:1}
.cf{display:flex;align-items:center;gap:6px;border-bottom:1px solid var(--line)}
.cf>label{width:62px;color:var(--fg2);font-size:14px;flex-shrink:0}
.cf input,.cf select{border:0;border-radius:0;padding:12px 2px;background:transparent;box-shadow:none!important}
.cf .ib{font-size:13px}
#c-body{border:0;border-radius:0;padding:14px 2px;min-height:300px;resize:vertical;line-height:1.55;background:transparent;box-shadow:none!important}
#toast{position:fixed;left:50%;bottom:calc(28px + env(safe-area-inset-bottom));transform:translateX(-50%) translateY(20px);background:#17201a;color:#fff;padding:12px 18px;border-radius:14px;
  opacity:0;transition:.25s;z-index:60;max-width:min(92vw,560px);white-space:pre-line;pointer-events:none;font-size:14px;box-shadow:var(--shadow)}
#toast.on{opacity:1;transform:translateX(-50%) translateY(0)}
#toast.err{background:#b42318}
.acct-row{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}
.acct-row .grow{flex:1;min-width:0}
.acct-row .grow div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
details{margin:4px 0 14px}
details summary{cursor:pointer;color:var(--acc-strong);padding:6px 0;font-weight:600}
.check{display:flex;gap:10px;align-items:flex-start;margin-bottom:12px;font-size:14px;line-height:1.4}
.check input{margin-top:2px;width:18px;height:18px;flex-shrink:0;accent-color:var(--acc)}
.radio{display:flex;gap:8px;flex-direction:column;margin-bottom:12px}
.radio label{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:14px;padding:11px 13px;cursor:pointer;font-size:14px}
.radio label:has(input:checked){border-color:var(--acc);background:var(--acc-tint)}
.radio input{margin-top:3px;accent-color:var(--acc)}
.radio small{display:block;color:var(--fg2)}
.spin{width:26px;height:26px;border:3px solid var(--line);border-top-color:var(--acc);border-radius:50%;animation:sp .8s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}
.loading{display:flex;justify-content:center;padding:36px}
h3{margin:22px 0 10px;font-size:16px;font-weight:700}
code{background:var(--bg3);padding:1px 6px;border-radius:6px;font-size:13px}
.switch{display:flex;align-items:center;gap:10px;margin:8px 0 12px}
.meta{font-size:13px;color:var(--fg2);line-height:1.6;overflow-wrap:anywhere}
#scrim{display:none}
.mobile-only{display:none!important}
@media (max-width:1150px){#app{grid-template-columns:220px 340px 1fr}}
@media (max-width:860px){
  #app{grid-template-columns:1fr}
  .sender{flex-wrap:wrap}.sender .when{order:3;flex-basis:100%;padding:0 0 0 58px}
  #list{border:0}
  #side{position:fixed;top:0;bottom:0;left:0;width:84%;max-width:320px;z-index:20;transform:translateX(-102%);transition:transform .2s ease,visibility .2s;visibility:hidden;padding-top:env(safe-area-inset-top)}
  body.side #side{transform:none;visibility:visible;box-shadow:var(--shadow)}
  #scrim{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:19}
  body.side #scrim{display:block}
  #read{position:fixed;inset:0;z-index:10;display:none;padding-top:env(safe-area-inset-top)}
  body.reading #read{display:flex}
  .rcard{margin:0;border-radius:0;box-shadow:none}
  #list{padding-top:env(safe-area-inset-top)}
  .mobile-only{display:inline-flex!important}
  .desktop-only{display:none!important}
  .panel,#settings .panel,#compose .panel{width:100vw;height:100%;max-height:none;border-radius:0;padding-top:env(safe-area-inset-top)}
  .msg{margin:2px 6px}
  .bar .ib{padding:10px}
  .row.wrap{flex-wrap:wrap}
  .row.wrap>*{flex:1 1 100%}
  .row.wrap>.narrow{flex:1 1 40%}
}
</style>
</head>
<body>
<div id="app">
  <aside id="side">
    <div class="brand"><div><img src="/logo.png" alt="MailNex"></div></div>
    <div class="sec">Accounts</div>
    <ul class="nav" id="accts"></ul>
    <div class="sec">Folders</div>
    <ul class="nav" id="folders"></ul>
    <div class="side-foot">
      <button class="btn" id="b-settings" data-ic="sliders">Settings</button>
      <button class="btn" id="b-lock" data-ic="lock" title="Forget passwords that aren't saved"></button>
    </div>
  </aside>
  <section id="list">
    <div class="bar">
      <button class="ib mobile-only" id="b-menu" data-ic="menu" title="Menu"></button>
      <h1 id="title">Inbox</h1>
      <button class="ib" id="b-search" data-ic="search" title="Search (/)"></button>
      <button class="ib" id="b-refresh" data-ic="refresh" title="Check for new mail"></button>
    </div>
    <form id="searchbar" class="hidden" autocomplete="off">
      <div class="row" style="width:100%"><input type="text" id="q" placeholder="Search sender or subject" enterkeyhint="search"><button class="btn narrow" type="button" id="q-clear" style="flex:0 0 auto">Cancel</button></div>
    </form>
    <ul id="msgs"></ul>
    <button id="fab" title="New message (c)"><span data-ic="pen"></span>New</button>
  </section>
  <main id="read"></main>
</div>
<div id="scrim"></div>

<div class="sheet" id="compose"><div class="panel">
  <div class="bar">
    <button class="ib" id="c-close" data-ic="x" title="Close"></button>
    <h1 id="c-title">New message</h1>
    <button class="ib" id="c-attach" data-ic="clip" title="Attach files"></button>
    <button class="btn pri" id="c-send"><span data-ic="send"></span>Send</button>
  </div>
  <div class="body">
    <div class="cf" id="c-from-row"><label>From</label><select id="c-from"></select></div>
    <div class="cf"><label>To</label><input type="text" id="c-to" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="email"><button class="ib" type="button" id="c-ccbtn">Cc/Bcc</button></div>
    <div class="cf hidden" id="c-ccrow"><label>Cc</label><input type="text" id="c-cc" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="email"></div>
    <div class="cf hidden" id="c-bccrow"><label>Bcc</label><input type="text" id="c-bcc" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="email"></div>
    <div class="cf"><label>Subject</label><input type="text" id="c-subj"></div>
    <div class="chips" id="c-atts"></div>
    <textarea id="c-body" placeholder="Write your message"></textarea>
    <input type="file" id="c-file" multiple class="hidden">
  </div>
</div></div>

<div class="sheet" id="settings"><div class="panel">
  <div class="bar"><button class="ib" id="s-close" data-ic="x" title="Close"></button><h1 id="s-title">Settings</h1></div>
  <div class="body" id="s-body"></div>
</div></div>

<div class="sheet" id="pw"><div class="panel"><div class="body">
  <h3 style="margin-top:4px">Password for <span id="pw-who"></span></h3>
  <div class="hint">This password isn't saved on the computer, so MailNex asks for it once each time it starts.</div>
  <div class="field"><input type="password" id="pw-in" autocomplete="current-password" placeholder="Password or app password"></div>
  <label class="check"><input type="checkbox" id="pw-rem">Remember it on this computer</label>
  <div class="row"><button class="btn" id="pw-cancel">Cancel</button><button class="btn pri" id="pw-ok">Unlock</button></div>
</div></div></div>

<div id="toast"></div>

<script>
(() => {
'use strict';

const ICONS = {
  menu:'M3 6h18M3 12h18M3 18h18', search:'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0-13zM20 20l-4.8-4.8',
  refresh:'M20 11a8 8 0 1 0-2.4 5.7M20 4v7h-7', pen:'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  back:'M15 18l-6-6 6-6', x:'M6 6l12 12M18 6L6 18', plus:'M12 5v14M5 12h14',
  reply:'M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z',
  replyall:'M7 8V5L1 12l6 7v-3M13 9V5l-7 7 7 7v-4.1c4.5 0 7.5 1.4 9.5 4.6-.9-4.6-3.6-8.6-9.5-9.5z',
  forward:'M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z',
  trash:'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', mail:'M3 6h18v12H3zM3 7l9 6 9-6',
  clip:'M21 11l-8.6 8.6a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.6 8.6a2 2 0 0 1-2.9-2.9L15.4 7',
  send:'M4 12l16-8-6 16-3-7-7-1z', sliders:'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  lock:'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', folder:'M3 7v11h18V9h-9l-2-2z', inbox:'M3 13h5l1 3h6l1-3h5M5 5h14l2 8v6H3v-6z',
  user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-4 4.5-6 8-6s6.5 2 8 6', phone:'M8 3h8v18H8zM11 18h2',
  copy:'M9 9h11v11H9zM5 15H4V4h11v1', check:'M5 12.5l4.5 4.5L19 7.5', image:'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 2.5-2.5L20 17M15.5 9.5h.01'
};
const AV_COLORS = ['#1f8f12', '#0e7490', '#7c3aed', '#c2410c', '#be185d', '#4d7c0f', '#1d4ed8', '#a16207', '#0f766e', '#9333ea'];
function avatar(name, email) {
  const label = String(name || email || '?').replace(/["'<>]/g, '').trim();
  const words = label.split(/[\s._@-]+/).filter(w => /[\p{L}\p{N}]/u.test(w));
  const init = ((words[0] || '?')[0] + (words.length > 1 ? words[1][0] : '')).toUpperCase();
  let h = 0; for (const c of String(email || label).toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `<span class="av" style="background:${AV_COLORS[h % AV_COLORS.length]}" aria-hidden="true">${esc(init)}</span>`;
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (x) {} ta.remove();
  }
  toast('Copied ' + t);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-copy]');
  if (b) { e.preventDefault(); e.stopPropagation(); copyText(b.dataset.copy); }
});
const copyBtn = addr => addr ? `<button class="cp" type="button" data-copy="${esc(addr)}" title="Copy ${esc(addr)}">${ic('copy')}</button>` : '';
const blockImages = () => store.get('nx_blockimg') === '1';
function dayLabel(iso) {
  if (!iso) return 'Older';
  const d = new Date(iso); if (isNaN(d)) return 'Older';
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const dd = new Date(d); dd.setHours(0, 0, 0, 0);
  const days = Math.round((t - dd) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  if (d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth()) return 'Earlier this month';
  return d.toLocaleDateString([], d.getFullYear() === t.getFullYear() ? {month: 'long'} : {month: 'long', year: 'numeric'});
}
const EXT_COLORS = {PDF: '#c2412d', DOC: '#2f5fc4', DOCX: '#2f5fc4', XLS: '#1f8f12', XLSX: '#1f8f12', CSV: '#1f8f12', PPT: '#d9772b', PPTX: '#d9772b',
  ZIP: '#9a7a12', RAR: '#9a7a12', '7Z': '#9a7a12', JPG: '#0e7490', JPEG: '#0e7490', PNG: '#0e7490', GIF: '#0e7490', WEBP: '#0e7490', HEIC: '#0e7490',
  MP4: '#7c3aed', MOV: '#7c3aed', MP3: '#be185d', TXT: '#5d6a61'};
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
document.querySelectorAll('[data-ic]').forEach(el => el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)));

const $ = id => document.getElementById(id);
const enc = encodeURIComponent;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isMobile = () => matchMedia('(max-width:860px)').matches;
const store = {get(k){try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

const S = {info:null, accounts:[], acct:null, folders:[], folder:'INBOX', page:0, more:false, msgs:[], q:'',
           cur:null, curData:null, seq:0, atts:[], draft:{}, pwPrompt:null, dirty:false};

function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'on' + (err ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(() => t.className = err ? 'err' : '', err ? 7000 : 2600);
}

async function api(path, body) {
  const opt = {headers: {'X-MailNex': '1'}, credentials: 'same-origin'};
  if (body !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let r;
  try { r = await fetch(path, opt); }
  catch (e) { throw new Error("Can't reach MailNex. Is it still running on your computer?"); }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && j && j.code === 'auth') { location.reload(); throw new Error('Signed out'); }
  if (!r.ok) { const e = new Error((j && j.error) || ('Error ' + r.status)); e.code = j && j.code; e.acct = j && j.acct; throw e; }
  return j;
}

// Runs fn; if the server needs a password, asks for it once and retries.
async function guarded(fn, acctId) {
  try { return await fn(); }
  catch (e) {
    if (e.code !== 'password_required' && e.code !== 'login_failed') throw e;
    if (e.code === 'login_failed') toast(e.message, true);
    const ok = await askPassword(e.acct || acctId);
    if (!ok) { const c = new Error('Password needed to continue.'); c.cancelled = true; throw c; }
    return await fn();
  }
}

function askPassword(acctId) {
  if (S.pwPrompt) return S.pwPrompt;
  S.pwPrompt = new Promise(resolve => {
    const a = S.accounts.find(x => x.id === acctId);
    $('pw-who').textContent = a ? a.email : 'this account';
    $('pw-in').value = ''; $('pw-rem').checked = !!(a && a.remember);
    $('pw').classList.add('on'); setTimeout(() => $('pw-in').focus(), 60);
    const done = v => { $('pw').classList.remove('on'); S.pwPrompt = null; resolve(v); };
    $('pw-cancel').onclick = () => done(false);
    const go = async () => {
      const pw = $('pw-in').value; if (!pw) return;
      const b = $('pw-ok'); b.disabled = true; b.textContent = 'Checking…';
      try { await api('/api/unlock', {acct: acctId, password: pw, remember: $('pw-rem').checked}); await loadInfo(); done(true); }
      catch (e) { toast(e.message, true); }
      finally { b.disabled = false; b.textContent = 'Unlock'; }
    };
    $('pw-ok').onclick = go;
    $('pw-in').onkeydown = e => { if (e.key === 'Enter') go(); };
  });
  return S.pwPrompt;
}

// ---- back-button aware layers (phone back button closes the top layer)
const layers = [];
function openLayer(name, closeFn) {
  if (layers.some(l => l.name === name)) return;
  layers.push({name, closeFn});
  history.pushState({sm: layers.length}, '');
}
function closeLayer(name) {
  const i = layers.findIndex(l => l.name === name);
  if (i === -1) return false;
  if (i === layers.length - 1) history.back();
  else layers.splice(i, 1)[0].closeFn();
  return true;
}
addEventListener('popstate', () => { const l = layers.pop(); if (l) l.closeFn(); });

// ---- formatting
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString([], {month: 'short', day: 'numeric'});
  return d.toLocaleDateString([], {year: 'numeric', month: 'short', day: 'numeric'});
}
function fmtSize(n) {
  if (n < 1024) return n + ' B';
  if (n < 1048576) return Math.round(n / 1024) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
function linkify(s) { return s.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]]/g, u => `<a href="${u}">${u}</a>`); }
const fmtAddr = ([n, a]) => n ? `"${n.replace(/["\\]/g, '')}" <${a}>` : a;
const roleOf = name => (S.folders.find(f => f.name === name) || {}).role;

// ---- accounts & folders
async function loadInfo() {
  S.info = await api('/api/info');
  S.accounts = S.info.accounts;
  if (S.acct) S.acct = S.accounts.find(a => a.id === S.acct.id) || null;
  renderAccounts();
}

function renderAccounts() {
  const ul = $('accts'); ul.innerHTML = '';
  for (const a of S.accounts) {
    const li = document.createElement('li');
    li.className = S.acct && S.acct.id === a.id ? 'on' : '';
    li.innerHTML = `${a.locked ? ic('lock') : avatar(a.display_name, a.email)}<span class="lbl">${esc(a.display_name || a.email)}</span>`;
    li.title = a.email;
    li.onclick = () => { closeLayer('side'); if (!S.acct || S.acct.id !== a.id) selectAccount(a.id); };
    ul.appendChild(li);
  }
  if (!S.accounts.length) ul.innerHTML = '<li style="cursor:default;color:var(--fg2)">No accounts yet</li>';
}

function renderFolders() {
  const ul = $('folders'); ul.innerHTML = '';
  for (const f of S.folders) {
    const li = document.createElement('li');
    li.className = f.name === S.folder ? 'on' : '';
    li.style.paddingLeft = (10 + 14 * Math.min(f.depth || 0, 5)) + 'px';
    li.innerHTML = `${ic(f.role === 'inbox' ? 'inbox' : f.role === 'trash' ? 'trash' : f.role === 'sent' ? 'send' : 'folder')}<span class="lbl">${esc(f.label)}</span>${f.unseen ? `<span class="n">${f.unseen}</span>` : ''}`;
    li.onclick = () => { closeLayer('side'); selectFolder(f.name); };
    ul.appendChild(li);
  }
}

function updateTitle() {
  const f = S.folders.find(x => x.name === S.folder);
  const label = S.q ? `Search: ${S.q}` : (f ? f.label : 'Inbox');
  $('title').textContent = label;
  const inbox = S.folders.find(x => x.role === 'inbox');
  const n = inbox && inbox.unseen ? inbox.unseen : 0;
  document.title = (n ? `(${n}) ` : '') + (f ? f.label : 'Inbox') + ' – MailNex';
}

async function selectAccount(id) {
  S.acct = S.accounts.find(a => a.id === id) || S.accounts[0];
  if (!S.acct) return;
  store.set('nx_acct', S.acct.id);
  S.folder = 'INBOX'; S.folders = []; S.q = ''; $('searchbar').classList.add('hidden');
  renderAccounts(); renderFolders(); closeReader();
  $('msgs').innerHTML = '<div class="loading"><div class="spin"></div></div>';
  try { await guarded(loadFolders, S.acct.id); }
  catch (e) { $('msgs').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const inbox = S.folders.find(f => f.role === 'inbox');
  S.folder = inbox ? inbox.name : 'INBOX';
  renderFolders();
  await loadMessages(true);
}

async function loadFolders(refresh) {
  const r = await api(`/api/folders?acct=${enc(S.acct.id)}${refresh ? '&refresh=1' : ''}`);
  const old = Object.fromEntries(S.folders.map(f => [f.name, f.unseen]));
  S.folders = r.folders.map(f => Object.assign(f, {unseen: old[f.name]}));
  renderFolders(); updateTitle();
}

function selectFolder(name) {
  S.folder = name; S.q = ''; $('q').value = ''; $('searchbar').classList.add('hidden');
  renderFolders(); closeReader(); loadMessages(true);
}

// ---- message list
async function loadMessages(reset, silent) {
  if (!S.acct) return;
  if (reset) { S.page = 0; if (!silent) $('msgs').innerHTML = '<div class="loading"><div class="spin"></div></div>'; }
  const acct = S.acct, folder = S.folder, q = S.q, page = S.page, seq = ++S.seq;
  let r;
  try {
    r = await guarded(() => api(`/api/messages?acct=${enc(acct.id)}&folder=${enc(folder)}&page=${page}&q=${enc(q)}`), acct.id);
  } catch (e) {
    if (seq !== S.seq) return;
    if (reset && !silent) $('msgs').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
    else if (!silent) toast(e.message, true);
    if (!reset) { S.page = Math.max(0, S.page - 1); renderList(); }
    return;
  }
  if (seq !== S.seq) return;
  if (silent && reset) announceNew(acct, folder, S.msgs, r.messages);
  S.more = r.more;
  S.msgs = reset ? r.messages : S.msgs.concat(r.messages);
  if (r.unseen != null) { const f = S.folders.find(x => x.name === folder); if (f) { f.unseen = r.unseen; renderFolders(); } }
  renderList(); updateTitle();
}

function renderList() {
  const ul = $('msgs'), top = ul.scrollTop; ul.innerHTML = '';
  if (!S.msgs.length) {
    ul.innerHTML = `<div class="empty">${S.q ? 'No messages match your search.' : 'No messages here.'}${S.q && S.acct.protocol === 'pop' ? '\n(POP searches the newest 300 messages.)' : ''}</div>`;
    return;
  }
  const outgoing = ['sent', 'drafts'].includes(roleOf(S.folder));
  const frag = document.createDocumentFragment();
  let lastDay = null;
  for (const m of S.msgs) {
    const day = dayLabel(m.date);
    if (day !== lastDay) {
      const h = document.createElement('li'); h.className = 'day'; h.textContent = day;
      frag.appendChild(h); lastDay = day;
    }
    const li = document.createElement('li');
    li.className = 'msg' + (m.seen ? '' : ' unread') + (S.cur && S.cur.id === m.id ? ' on' : '');
    const who = outgoing ? 'To: ' + (m.to_name || m.to || '') : (m.from_name || m.from || '(unknown sender)');
    const avName = outgoing ? (m.to_name || m.to) : (m.from_name || m.from);
    li.innerHTML = `${avatar(avName, avName)}<div class="txt"><div class="r1"><span class="who">${esc(who)}</span>${m.attach ? ic('clip') : ''}<span class="when">${esc(fmtDate(m.date))}</span></div><div class="subj">${esc(m.subject || '(no subject)')}</div></div>`;
    li.onclick = () => openMessage(m);
    m._el = li;
    frag.appendChild(li);
  }
  ul.appendChild(frag);
  if (S.more) {
    const b = document.createElement('button');
    b.className = 'btn more'; b.textContent = 'Load older messages';
    b.onclick = () => { b.disabled = true; b.textContent = 'Loading…'; S.page++; loadMessages(false); };
    ul.appendChild(b);
  }
  ul.scrollTop = top;
}

function bumpUnseen(n) {
  const f = S.folders.find(x => x.name === S.folder);
  if (f && f.unseen != null) { f.unseen = Math.max(0, f.unseen + n); renderFolders(); updateTitle(); }
}

// ---- reading
function placeholder() {
  $('read').innerHTML = `<div class="placeholder"><div class="ring">${ic('mail')}</div><div>${S.accounts.length ? 'Select a message to read it' : 'Add an account to get started'}</div></div>`;
}

function closeReader() {
  S.cur = null; S.curData = null;
  for (const m of S.msgs) if (m._el) m._el.classList.remove('on');
  if (!closeLayer('read')) document.body.classList.remove('reading');
  placeholder();
}

async function openMessage(m) {
  S.cur = m; S.curData = null;
  for (const x of S.msgs) if (x._el) x._el.classList.toggle('on', x === m);
  if (isMobile()) { document.body.classList.add('reading'); openLayer('read', () => document.body.classList.remove('reading')); }
  $('read').innerHTML = `<div class="bar"><button class="ib mobile-only" id="r-back">${ic('back')}</button></div><div class="loading"><div class="spin"></div></div>`;
  $('r-back').onclick = () => closeLayer('read');
  const acct = S.acct, folder = S.folder;
  let d;
  try { d = await guarded(() => api(`/api/message?acct=${enc(acct.id)}&folder=${enc(folder)}&id=${enc(m.id)}`), acct.id); }
  catch (e) { if (S.cur === m) { const l = $('read').querySelector('.loading'); if (l) l.outerHTML = `<div class="empty">${esc(e.message)}</div>`; } return; }
  if (S.cur !== m) return;
  if (!m.seen) { m.seen = true; if (m._el) m._el.classList.remove('unread'); bumpUnseen(-1); }
  S.curData = d;
  renderMessage(d, !blockImages());
}

function people(list, raw) {
  if (list && list.length) return list.map(([n, a]) =>
    `<span class="pchip">${n ? `<b>${esc(n)}</b><span class="addr">${esc(a)}</span>` : `<span class="addr" style="color:var(--fg)">${esc(a)}</span>`}${copyBtn(a)}</span>`).join('');
  return `<span class="pchip"><span class="addr">${esc(raw || '')}</span></span>`;
}
function senderCard(d, date) {
  const f = (d.from_list && d.from_list[0]) || ['', d.from || ''];
  const name = f[0] || f[1] || '(unknown sender)';
  return `<div class="sender">${avatar(f[0], f[1])}<div class="who"><div class="nm">${esc(name)}</div>
    ${f[1] && f[1] !== name ? `<div class="addrline"><span class="addr">${esc(f[1])}</span>${copyBtn(f[1])}</div>` : (f[1] ? `<div class="addrline">${copyBtn(f[1])}</div>` : '')}</div>
    <div class="when">${esc(date)}</div></div>`;
}
function attHtml(d, a) {
  const ext = ((a.name || '').split('.').pop() || '').toUpperCase().slice(0, 4);
  const x = ext && ext !== (a.name || '').toUpperCase() ? ext : 'FILE';
  return `<a class="att" href="/api/attachment?acct=${enc(S.acct.id)}&folder=${enc(d.folder)}&id=${enc(d.id)}&part=${a.part}" download="${esc(a.name)}" title="Download ${esc(a.name)}">
    <span class="ext" style="background:${EXT_COLORS[x] || '#5d6a61'}">${esc(x)}</span><span>${esc(a.name)}<small>${fmtSize(a.size)}</small></span></a>`;
}

function buildDoc(d, loadImages) {
  const csp = loadImages
    ? "default-src 'none'; img-src * data: blob:; style-src 'unsafe-inline'; font-src data:"
    : "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:";
  const body = d.html != null ? d.html : `<div class="plain">${linkify(esc(d.text || ''))}</div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>html{color-scheme:light}body{margin:16px 18px;font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d2330;background:#fff;overflow-wrap:break-word}img{max-width:100%;height:auto}.plain{white-space:pre-wrap}pre{white-space:pre-wrap}blockquote{margin:0 0 0 .6em;padding-left:.8em;border-left:3px solid #cdd3dd;color:#4b5263}</style></head><body>${body}</body></html>`;
}

function renderMessage(d, loadImages) {
  const remote = d.html && /(?:src|background|srcset)\s*=\s*["']?\s*(?:https?:)?\/\/|url\(\s*["']?\s*(?:https?:)?\/\//i.test(d.html);
  const atts = d.attachments.map(a => attHtml(d, a)).join('');
  const date = d.date ? new Date(d.date).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'}) : (d.date_raw || '');
  $('read').innerHTML = `
    <div class="bar">
      <button class="ib mobile-only" id="r-back" title="Back">${ic('back')}</button>
      <div style="flex:1"></div>
      <button class="ib" id="r-reply" title="Reply (r)">${ic('reply')}</button>
      <button class="ib" id="r-all" title="Reply all (a)">${ic('replyall')}</button>
      <button class="ib" id="r-fwd" title="Forward (f)">${ic('forward')}</button>
      <button class="ib" id="r-unread" title="Mark as unread (u)">${ic('mail')}</button>
      <button class="ib" id="r-del" title="Delete (Del)">${ic('trash')}</button>
    </div>
    <div class="rcard"><div class="rhead">
      <h2>${esc(d.subject || '(no subject)')}</h2>
      ${senderCard(d, date)}
      ${d.to ? `<div class="rcpt"><span class="lab">To</span>${people(d.to_list, d.to)}</div>` : ''}
      ${d.cc ? `<div class="rcpt"><span class="lab">Cc</span>${people(d.cc_list, d.cc)}</div>` : ''}
      ${atts ? `<div class="atts">${atts}</div>` : ''}
    </div>
    ${remote && !loadImages ? `<div class="imgbar">${ic('image')}Pictures from the internet are blocked (Settings).<button class="btn" id="r-img">Show pictures</button></div>` : ''}
    <iframe id="frame" title="Message" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe></div>`;
  $('frame').srcdoc = buildDoc(d, loadImages);
  $('r-back').onclick = () => closeLayer('read');
  $('r-reply').onclick = () => reply(false);
  $('r-all').onclick = () => reply(true);
  $('r-fwd').onclick = forward;
  $('r-unread').onclick = markUnread;
  $('r-del').onclick = deleteCurrent;
  if ($('r-img')) $('r-img').onclick = () => renderMessage(d, true);
}

async function markUnread() {
  const m = S.cur; if (!m) return;
  try {
    await guarded(() => api('/api/flag', {acct: S.acct.id, folder: S.folder, ids: [m.id], seen: false}), S.acct.id);
    m.seen = false; if (m._el) m._el.classList.add('unread'); bumpUnseen(1); closeReader();
  } catch (e) { toast(e.message, true); }
}

async function deleteCurrent() {
  const m = S.cur; if (!m) return;
  const pop = S.acct.protocol === 'pop';
  const trash = S.folders.find(f => f.role === 'trash');
  const permanent = pop || !trash || trash.name === S.folder;
  if (permanent && !confirm(pop ? "Delete this message from the server? This can't be undone." : 'Delete this message permanently?')) return;
  try {
    const r = await guarded(() => api('/api/delete', {acct: S.acct.id, folder: S.folder, ids: [m.id]}), S.acct.id);
    const i = S.msgs.indexOf(m);
    S.msgs = S.msgs.filter(x => x !== m);
    if (!m.seen) bumpUnseen(-1);
    renderList();
    toast(r.result === 'trash' ? 'Moved to Trash' : 'Deleted');
    const next = !isMobile() && S.msgs[Math.min(i, S.msgs.length - 1)];
    if (next) openMessage(next); else closeReader();
  } catch (e) { toast(e.message, true); }
}

// ---- compose
function openCompose(o) {
  o = o || {};
  S.draft = o; S.atts = []; S.dirty = false;
  const sel = $('c-from');
  sel.innerHTML = S.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.display_name ? a.display_name + ' <' + a.email + '>' : a.email)}</option>`).join('');
  sel.value = (o.acctId || (S.acct && S.acct.id) || '');
  $('c-from-row').classList.toggle('hidden', S.accounts.length < 2);
  $('c-to').value = o.to || ''; $('c-cc').value = o.cc || ''; $('c-bcc').value = '';
  $('c-ccrow').classList.toggle('hidden', !o.cc); $('c-bccrow').classList.toggle('hidden', !o.cc);
  $('c-subj').value = o.subject || '';
  const acct = S.accounts.find(a => a.id === sel.value) || {};
  const sig = acct.signature ? '\n\n-- \n' + acct.signature : '';
  $('c-body').value = o.body != null ? o.body : sig;
  $('c-title').textContent = o.title || 'New message';
  renderAtts();
  $('compose').classList.add('on');
  openLayer('compose', () => $('compose').classList.remove('on'));
  setTimeout(() => {
    if (o.to) { const b = $('c-body'); b.focus(); b.setSelectionRange(0, 0); b.scrollTop = 0; }
    else $('c-to').focus();
  }, 80);
}

function closeCompose(force) {
  if (!force && S.dirty && !confirm('Discard this message?')) return;
  closeLayer('compose');
}

function quoteBlock(d) {
  const when = d.date ? new Date(d.date).toLocaleString() : (d.date_raw || '');
  const who = d.from_list && d.from_list[0] ? (d.from_list[0][0] || d.from_list[0][1]) : d.from;
  return `On ${when}, ${who} wrote:\n` + (d.quote_text || '').split('\n').map(l => '> ' + l).join('\n');
}

function reply(all) {
  const d = S.curData; if (!d) return;
  const me = (S.acct.email || '').toLowerCase();
  let rt = (d.reply_to_list && d.reply_to_list.length) ? d.reply_to_list : (d.from_list || []);
  if (rt.length && rt.every(p => p[1].toLowerCase() === me) && d.to_list && d.to_list.length) rt = d.to_list;  // replying to my own sent mail
  const seen = new Set(rt.map(p => p[1].toLowerCase()).concat([me]));
  const cc = [];
  if (all) for (const p of [...(d.to_list || []), ...(d.cc_list || [])]) {
    const k = p[1].toLowerCase(); if (!seen.has(k)) { seen.add(k); cc.push(fmtAddr(p)); }
  }
  const subj = /^re:/i.test(d.subject || '') ? d.subject : 'Re: ' + (d.subject || '');
  const sig = S.acct.signature ? '\n\n-- \n' + S.acct.signature : '';
  openCompose({title: all ? 'Reply all' : 'Reply', to: rt.map(fmtAddr).join(', '), cc: cc.join(', '), subject: subj,
               body: `\n${sig}\n\n${quoteBlock(d)}`, in_reply_to: d.message_id,
               references: ((d.references || '') + ' ' + (d.message_id || '')).trim()});
}

function forward() {
  const d = S.curData; if (!d) return;
  const subj = /^fwd?:/i.test(d.subject || '') ? d.subject : 'Fwd: ' + (d.subject || '');
  const sig = S.acct.signature ? '\n\n-- \n' + S.acct.signature : '';
  const head = ['---------- Forwarded message ----------', 'From: ' + d.from, 'Date: ' + (d.date_raw || ''),
                'Subject: ' + (d.subject || ''), 'To: ' + (d.to || '')].concat(d.cc ? ['Cc: ' + d.cc] : []).join('\n');
  openCompose({title: 'Forward', subject: subj, body: `\n${sig}\n\n${head}\n\n${d.quote_text || ''}`,
               forward: d.attachments.length ? {acct: S.acct.id, folder: d.folder, id: d.id, count: d.attachments.length} : null});
}

function renderAtts() {
  const box = $('c-atts'); box.innerHTML = '';
  const chip = (label, onRemove) => {
    const c = document.createElement('span'); c.className = 'chip';
    c.innerHTML = `<span>${esc(label)}</span><button type="button" title="Remove">×</button>`;
    c.querySelector('button').onclick = onRemove; box.appendChild(c);
  };
  if (S.draft.forward) chip(`${S.draft.forward.count} original attachment${S.draft.forward.count > 1 ? 's' : ''}`, () => { S.draft.forward = null; renderAtts(); });
  S.atts.forEach((a, i) => chip(`${a.name} · ${fmtSize(a.size)}`, () => { S.atts.splice(i, 1); renderAtts(); }));
}

function readB64(f) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
}

async function addFiles(files) {
  let total = S.atts.reduce((s, a) => s + a.size, 0);
  for (const f of files) {
    if (total + f.size > 25 * 1048576) { toast('Attachments are limited to 25 MB in total.', true); break; }
    try { S.atts.push({name: f.name, type: f.type || '', size: f.size, data: await readB64(f)}); total += f.size; S.dirty = true; }
    catch (e) { toast("Couldn't read " + f.name, true); }
  }
  renderAtts();
}

async function send() {
  const acctId = $('c-from').value;
  const p = {acct: acctId, to: $('c-to').value, cc: $('c-cc').value, bcc: $('c-bcc').value, subject: $('c-subj').value,
             body: $('c-body').value, attachments: S.atts.map(({name, type, data}) => ({name, type, data})),
             in_reply_to: S.draft.in_reply_to || '', references: S.draft.references || '', forward: S.draft.forward || null};
  if (!(p.to + p.cc + p.bcc).trim()) { toast('Add at least one recipient.', true); $('c-to').focus(); return; }
  if (!p.subject.trim() && !confirm('Send without a subject?')) return;
  const b = $('c-send'); b.disabled = true; b.lastChild.textContent = 'Sending…';
  try {
    const r = await guarded(() => api('/api/send', p), acctId);
    closeCompose(true);
    toast(r.warning || 'Sent', !!r.warning);
    if (roleOf(S.folder) === 'sent' && S.acct && S.acct.id === acctId) loadMessages(true, true);
  } catch (e) { if (!e.cancelled) toast(e.message, true); }
  finally { b.disabled = false; b.lastChild.textContent = 'Send'; }
}

// ---- settings
const PRESETS = {
  gmail: {name: 'Gmail', imap: ['imap.gmail.com', 993, 'ssl'], pop: ['pop.gmail.com', 995, 'ssl'], smtp: ['smtp.gmail.com', 465, 'ssl'], save_sent: false,
    note: 'Gmail needs an <b>app password</b>: turn on 2-Step Verification, then create one at <b>myaccount.google.com/apppasswords</b> and paste it below. For POP, also turn on POP in Gmail → Settings → Forwarding and POP/IMAP.'},
  yahoo: {name: 'Yahoo Mail', imap: ['imap.mail.yahoo.com', 993, 'ssl'], pop: ['pop.mail.yahoo.com', 995, 'ssl'], smtp: ['smtp.mail.yahoo.com', 465, 'ssl'], save_sent: true,
    note: 'Yahoo needs an <b>app password</b>: Yahoo Account → Account security → Generate app password.'},
  icloud: {name: 'iCloud Mail', imap: ['imap.mail.me.com', 993, 'ssl'], pop: null, smtp: ['smtp.mail.me.com', 587, 'starttls'], save_sent: true,
    note: 'iCloud needs an <b>app-specific password</b> from account.apple.com → Sign-In and Security. iCloud has no POP, so IMAP is used.'},
  aol: {name: 'AOL Mail', imap: ['imap.aol.com', 993, 'ssl'], pop: ['pop.aol.com', 995, 'ssl'], smtp: ['smtp.aol.com', 465, 'ssl'], save_sent: true,
    note: 'AOL needs an <b>app password</b>: AOL Account Security → Generate app password.'},
  zoho: {name: 'Zoho Mail', imap: ['imap.zoho.com', 993, 'ssl'], pop: ['pop.zoho.com', 995, 'ssl'], smtp: ['smtp.zoho.com', 465, 'ssl'], save_sent: true,
    note: 'Turn on IMAP/POP access in Zoho Mail settings first. If you use 2-factor sign-in, make an app-specific password. EU/India accounts use zoho.eu / zoho.in in the server names.'},
  gmx: {name: 'GMX', imap: ['imap.gmx.com', 993, 'ssl'], pop: ['pop.gmx.com', 995, 'ssl'], smtp: ['mail.gmx.com', 587, 'starttls'], save_sent: true,
    note: 'Turn on POP3/IMAP access in GMX settings first.'},
  yandex: {name: 'Yandex Mail', imap: ['imap.yandex.com', 993, 'ssl'], pop: ['pop.yandex.com', 995, 'ssl'], smtp: ['smtp.yandex.com', 465, 'ssl'], save_sent: true,
    note: 'Yandex needs an <b>app password</b> and mail-client access turned on in Yandex Mail settings.'},
  outlook: {name: 'Outlook / Hotmail / Live / Microsoft 365', oauth: 'microsoft', imap: ['outlook.office365.com', 993, 'ssl'], pop: ['outlook.office365.com', 995, 'ssl'], smtp: ['smtp-mail.outlook.com', 587, 'starttls'], save_sent: false,
    note: 'Microsoft accounts sign in on <b>Microsoft\'s own page</b> (no password is given to MailNex). Choose <b>Sign in with Microsoft</b>, then Test &amp; add.'},
  proton: {name: 'Proton Mail (with Proton Mail Bridge)', imap: ['127.0.0.1', 1143, 'starttls'], pop: null, smtp: ['127.0.0.1', 1025, 'starttls'], save_sent: false, bridge: true,
    note: 'Proton Mail works through <b>Proton Mail Bridge</b>, Proton\'s app for computers (paid Proton plans). <ol><li>Install and open Proton Mail Bridge, sign in.</li><li>Click your account \u2192 <b>Mailbox details</b> (IMAP/SMTP).</li><li>Copy the <b>username</b> and the <b>Bridge password</b> it shows (not your Proton password) into the boxes below.</li></ol>Keep Bridge running while you use MailNex. Phones can\'t use Proton this way: Proton doesn\'t allow other mail apps on phones.'},
  amelu: {name: 'Amelu', discover: true, imap: ['', 993, 'ssl'], pop: ['', 995, 'ssl'], smtp: ['', 465, 'ssl'], save_sent: true,
    note: 'MailNex finds your Amelu server settings from your domain automatically. If it can\'t, copy the IMAP and SMTP server names from your Amelu dashboard (app.amelu.org). Use your mailbox password.'},
  auto: {name: 'Find my settings automatically', discover: true, imap: ['', 993, 'ssl'], pop: ['', 995, 'ssl'], smtp: ['', 465, 'ssl'], save_sent: true,
    note: 'MailNex looks up the mail settings your domain publishes.'},
  custom: {name: 'Other / my own domain', imap: ['', 993, 'ssl'], pop: ['', 995, 'ssl'], smtp: ['', 465, 'ssl'], save_sent: true,
    note: 'Use the settings from your email provider or web host. For most web hosting (cPanel etc.) they are <b>mail.yourdomain.com</b> with ports 993 (IMAP), 995 (POP) and 465 (SMTP).'}
};
function presetFor(email) {
  const d = (email.split('@')[1] || '').toLowerCase();
  if (!d) return null;
  if (/^(gmail|googlemail)\.com$/.test(d)) return 'gmail';
  if (/^(yahoo|ymail|rocketmail)\./.test(d)) return 'yahoo';
  if (/^(icloud|me|mac)\.com$/.test(d)) return 'icloud';
  if (/^aol\./.test(d)) return 'aol';
  if (/^zoho(mail)?\./.test(d)) return 'zoho';
  if (/^gmx\./.test(d)) return 'gmx';
  if (/^yandex\./.test(d)) return 'yandex';
  if (/^(outlook|hotmail|live|msn|windowslive|passport)\./.test(d)) return 'outlook';
  if (/^(proton\.me|protonmail\.com|protonmail\.ch|pm\.me)$/.test(d)) return 'proton';
  return 'auto';
}

function openSettings(mode, acct) {
  if (!$('settings').classList.contains('on')) {
    $('settings').classList.add('on');
    openLayer('settings', () => $('settings').classList.remove('on'));
  }
  if (mode === 'form') renderAccountForm(acct); else renderSettings();
}

function renderSettings() {
  $('s-title').textContent = 'Settings';
  const I = S.info;
  $('s-body').innerHTML = `
    <h3 style="margin-top:0">Email accounts</h3>
    ${S.accounts.map(a => `<div class="acct-row">${avatar(a.display_name, a.email)}<div class="grow"><div><b>${esc(a.display_name || a.email)}</b></div><div class="meta">${esc(a.email)} · ${a.signin === 'microsoft' ? 'Microsoft sign-in' : a.protocol.toUpperCase() + ' · ' + esc(a.in_host)}</div></div><button class="btn" data-edit="${esc(a.id)}">Edit</button><button class="btn danger" data-del="${esc(a.id)}">Remove</button></div>`).join('') || '<p class="meta">No accounts yet.</p>'}
    <p><button class="btn pri" id="s-add">${ic('plus')}Add account</button></p>
    <h3>Pictures in emails</h3>
    <label class="check"><input type="checkbox" id="s-blockimg" ${blockImages() ? 'checked' : ''}><span>Block pictures from the internet<br><span class="meta">Off: pictures show automatically. On: MailNex asks first (senders can't see when you open their email).</span></span></label>
    <h3>Microsoft sign-in (Outlook, Hotmail)</h3>
    <div class="row" style="margin-bottom:6px"><input type="text" id="s-msid" value="${esc(I.ms_client_id || '')}" placeholder="Microsoft app ID (from App registrations)" spellcheck="false" autocapitalize="none"><button class="btn" id="s-msid-save" style="flex:0 0 auto">Save</button></div>
    <p class="meta" style="margin-top:0">${I.ms_client_id ? 'Microsoft sign-in is ready.' : 'Needed once to sign in Outlook and Hotmail accounts.'}</p>
    <h3>Phone access</h3>
    <label class="check"><input type="checkbox" id="s-lan" ${I.lan ? 'checked' : ''}>Let my phone open MailNex in its browser over this Wi-Fi</label>
    ${I.lan ? `<div class="hint">On your phone (same Wi-Fi), open <b>${esc(I.lan_url)}</b> in the browser and enter the access code <b>${esc(I.code)}</b>. Then choose <b>Add to Home screen</b> in the browser menu to get an app icon. Your computer has to be on and running MailNex. For the best phone experience, install MailNex for Android instead.</div>` : ''}
    ${I.lan_error ? `<div class="hint bad">${esc(I.lan_error)}</div>` : ''}
    <h3>Phone push (MailNex for Android)</h3>
    ${pushHtml(I.push)}
    <p><button class="btn" id="s-code">New access code</button> <span class="meta">signs out every other device</span></p>
    <p class="meta">MailNex ${esc(I.version)} · settings are stored on this computer in ${esc(I.config)}</p>`;
  $('s-add').onclick = () => renderAccountForm(null);
  $('s-blockimg').onchange = e => { store.set('nx_blockimg', e.target.checked ? '1' : '0'); toast(e.target.checked ? 'Pictures will be blocked' : 'Pictures will show automatically'); };
  $('s-msid-save').onclick = async () => {
    try { S.info = await api('/api/ms_client', {client_id: $('s-msid').value.trim()}); S.accounts = S.info.accounts; renderSettings(); toast(S.info.ms_client_id ? 'Microsoft sign-in is ready' : 'Microsoft app ID removed'); }
    catch (e) { toast(e.message, true); }
  };
  $('s-body').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => renderAccountForm(S.accounts.find(a => a.id === b.dataset.edit)));
  $('s-body').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const a = S.accounts.find(x => x.id === b.dataset.del);
    if (!confirm(`Remove ${a.email} from MailNex? (Your mail stays on the server.)`)) return;
    try { await api('/api/account/delete', {id: a.id}); await loadInfo(); toast('Account removed');
          if (S.acct && S.acct.id === a.id) { S.acct = null; S.msgs = []; S.folders = []; renderFolders(); $('msgs').innerHTML = ''; placeholder(); if (S.accounts[0]) selectAccount(S.accounts[0].id); }
          renderSettings(); }
    catch (e) { toast(e.message, true); }
  });
  $('s-lan').onchange = async e => {
    try { S.info = await api('/api/phone', {enabled: e.target.checked}); S.accounts = S.info.accounts; renderSettings(); }
    catch (err) { toast(err.message, true); }
  };
  bindPush();
  $('s-code').onclick = async () => {
    if (!confirm('Make a new access code? Phones and other browsers will need the new code.')) return;
    try { S.info = await api('/api/newcode', {}); renderSettings(); toast('New code: ' + S.info.code); } catch (e) { toast(e.message, true); }
  };
}

function pushHtml(P) {
  if (!P) return '';
  const intro = '<div class="hint">While this PC is on, MailNex checks your inboxes every minute and sends new-mail alerts to MailNex for Android instantly through your Firebase project. ' +
    'It needs a <b>service-account key</b>: Firebase console &gt; Project settings &gt; Service accounts &gt; <b>Generate new private key</b>. (Not the google-services.json file.) The key stays on this computer.</div>';
  const status = P.has_key
    ? `<label class="check"><input type="checkbox" id="p-on" ${P.enabled ? 'checked' : ''}>Send new-mail alerts to my phone (project <b>${esc(P.project)}</b>)</label>
       <p class="meta">${P.enabled ? (P.status === 'on' ? 'Running · ' + P.sent + ' alerts sent' : 'Starting…') : 'Off'}</p>
       ${P.error ? `<div class="hint bad">${esc(P.error)}</div>` : ''}
       <p><button class="btn" id="p-test">Send a test alert</button> <button class="btn" id="p-key">Replace key file</button></p>`
    : '<p><button class="btn pri" id="p-key">Choose service-account key file…</button></p>';
  return intro + status + '<input type="file" id="p-file" accept=".json,application/json" class="hidden">';
}

function bindPush() {
  const f = $('p-file'); if (!f) return;
  if ($('p-key')) $('p-key').onclick = () => f.click();
  f.onchange = async () => {
    const file = f.files[0]; if (!file) return;
    try {
      const text = await file.text();
      toast('Checking the key with Google…');
      S.info = await api('/api/push/key', {service_account: text});
      S.accounts = S.info.accounts; renderSettings(); toast('Phone push is on');
    } catch (e) { toast(e.message, true); }
    f.value = '';
  };
  if ($('p-on')) $('p-on').onchange = async e => {
    try { S.info = await api('/api/push/toggle', {enabled: e.target.checked}); renderSettings(); } catch (err) { toast(err.message, true); e.target.checked = !e.target.checked; }
  };
  if ($('p-test')) $('p-test').onclick = async () => {
    try { const r = await api('/api/push/test', {}); toast('Test alert sent to ' + r.sent + ' account' + (r.sent > 1 ? 's' : '') + '. Check your phone.'); }
    catch (e) { toast(e.message, true); }
  };
}

function secSelect(id, v) {
  return `<select id="${id}"><option value="ssl"${v === 'ssl' ? ' selected' : ''}>SSL/TLS</option><option value="starttls"${v === 'starttls' ? ' selected' : ''}>STARTTLS</option><option value="none"${v === 'none' ? ' selected' : ''}>None (unsafe)</option></select>`;
}

function renderAccountForm(a) {
  const edit = !!a;
  a = a || {protocol: 'imap', in_security: 'ssl', smtp_security: 'ssl', save_sent: true, remember: true};
  $('s-title').textContent = edit ? 'Edit account' : 'Add account';
  const presetKey = edit ? (a.signin === 'microsoft' ? 'outlook' : (a.in_host === '127.0.0.1' && +a.in_port === 1143 ? 'proton' : 'custom')) : '';
  let signedIn = null;           // {state, email, name} after Sign in with Microsoft
  $('s-body').innerHTML = `
    <div class="field"><label>Email provider</label><select id="f-preset"><option value="">Choose…</option>${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}"${k === presetKey ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    <div id="f-note"></div>
    <div class="field"><label>Email address</label><input type="email" id="f-email" value="${esc(a.email || '')}" autocomplete="email" autocapitalize="none" spellcheck="false"></div>
    <div class="field"><label>Your name (shown to people you email)</label><input type="text" id="f-name" value="${esc(a.display_name || '')}" autocomplete="name"></div>
    <div id="f-ms" class="hidden"></div>
    <div id="f-pw-box"><div class="field"><label id="f-pw-label">Password or app password</label><input type="password" id="f-pw" autocomplete="new-password" placeholder="${edit ? 'Leave empty to keep the current one' : ''}"></div>
    <label class="check"><input type="checkbox" id="f-rem" ${a.remember ? 'checked' : ''}><span>Remember the password on this computer<br><span class="meta">Saved in your user folder. Untick to type it each time MailNex starts.</span></span></label></div>
    <div class="radio">
      <label><input type="radio" name="f-proto" value="imap" ${a.protocol !== 'pop' ? 'checked' : ''}><span><b>IMAP</b> (recommended)<small>Mail stays on the server and stays in sync with your other devices and folders.</small></span></label>
      <label id="f-pop-opt"><input type="radio" name="f-proto" value="pop" ${a.protocol === 'pop' ? 'checked' : ''}><span><b>POP</b><small>Inbox only. Mail is read from the server and isn't synced between devices.</small></span></label>
    </div>
    <details id="f-adv" ${edit ? 'open' : ''}><summary>Server settings</summary>
      <div class="row wrap"><div class="field"><label>Incoming server</label><input type="text" id="f-in-host" value="${esc(a.in_host || '')}" autocapitalize="none" spellcheck="false"></div>
        <div class="field narrow"><label>Port</label><input type="number" id="f-in-port" value="${esc(a.in_port || 993)}"></div>
        <div class="field narrow"><label>Security</label>${secSelect('f-in-sec', a.in_security)}</div></div>
      <div class="field"><label>Username (usually your email address)</label><input type="text" id="f-user" value="${esc(a.username || '')}" autocapitalize="none" spellcheck="false"></div>
      <div class="row wrap"><div class="field"><label>Outgoing (SMTP) server</label><input type="text" id="f-smtp-host" value="${esc(a.smtp_host || '')}" autocapitalize="none" spellcheck="false"></div>
        <div class="field narrow"><label>Port</label><input type="number" id="f-smtp-port" value="${esc(a.smtp_port || 465)}"></div>
        <div class="field narrow"><label>Security</label>${secSelect('f-smtp-sec', a.smtp_security)}</div></div>
      <div class="field"><label>SMTP username (only if different)</label><input type="text" id="f-smtp-user" value="${esc(a.smtp_username || '')}" autocapitalize="none" spellcheck="false"></div>
      <label class="check"><input type="checkbox" id="f-sent" ${a.save_sent ? 'checked' : ''}><span>Save a copy of sent mail in the Sent folder (IMAP)<br><span class="meta">Turn off if you see sent mail twice. Gmail saves its own copy.</span></span></label>
      <div class="field"><label>Signature</label><textarea id="f-sig" rows="3">${esc(a.signature || '')}</textarea></div>
    </details>
    <div id="f-problems"></div>
    <div class="row"><button class="btn" id="f-cancel">Back</button><button class="btn pri" id="f-save">${edit ? 'Test & save' : 'Test & add'}</button></div>`;

  const v = id => $(id).value.trim();
  const proto = () => document.querySelector('input[name=f-proto]:checked').value;
  let preset = presetKey;

  function applyServers(onlyIncoming) {
    const p = PRESETS[preset]; if (!p || p.blocked) return;
    const inc = proto() === 'pop' ? p.pop : p.imap;
    if (inc) {
      if (inc[0]) $('f-in-host').value = inc[0];
      $('f-in-port').value = inc[1]; $('f-in-sec').value = inc[2];
    }
    if (onlyIncoming) return;
    if (p.smtp[0]) $('f-smtp-host').value = p.smtp[0];
    $('f-smtp-port').value = p.smtp[1]; $('f-smtp-sec').value = p.smtp[2];
    $('f-sent').checked = p.save_sent;
  }
  function guessCustomHosts() {
    if (preset !== 'custom') return;
    const d = (v('f-email').split('@')[1] || '').toLowerCase();
    if (!d) return;
    if (!v('f-in-host')) $('f-in-host').value = 'mail.' + d;
    if (!v('f-smtp-host')) $('f-smtp-host').value = 'mail.' + d;
  }
  function msBox() {
    const box = $('f-ms');
    if (!S.info.ms_client_id) {
      box.innerHTML = `<div class="hint warn"><b>Microsoft sign-in needs MailNex's Microsoft app ID.</b> It's made once when MailNex is registered with Microsoft (Azure portal \u2192 App registrations). Paste it here:</div>
        <div class="row" style="margin-bottom:14px"><input type="text" id="f-msid" placeholder="1a2b3c4d-1234-5678-9abc-1234567890ab" spellcheck="false" autocapitalize="none"><button class="btn" id="f-msid-save" style="flex:0 0 auto">Save</button></div>`;
      $('f-msid-save').onclick = async () => {
        try { S.info = await api('/api/ms_client', {client_id: $('f-msid').value.trim()}); S.accounts = S.info.accounts; msBox(); toast('Microsoft sign-in is ready'); }
        catch (e) { toast(e.message, true); }
      };
      return;
    }
    const who = signedIn ? signedIn.email : (edit && a.signin === 'microsoft' ? a.email : '');
    box.innerHTML = `${who ? `<div class="hint ok">${ic('check')} Signed in with Microsoft as <b>${esc(who)}</b>.</div>` : ''}
      <p style="margin:0 0 16px"><button class="btn ms" id="f-ms-go" type="button"><svg viewBox="0 0 21 21" width="18" height="18" aria-hidden="true"><path fill="#f25022" d="M0 0h10v10H0z"/><path fill="#7fba00" d="M11 0h10v10H11z"/><path fill="#00a4ef" d="M0 11h10v10H0z"/><path fill="#ffb900" d="M11 11h10v10H11z"/></svg>${who ? 'Sign in again' : 'Sign in with Microsoft'}</button></p>`;
    $('f-ms-go').onclick = msSignIn;
  }
  async function msSignIn() {
    let r;
    try { r = await api('/api/oauth/start?email=' + enc(v('f-email'))); }
    catch (e) { $('f-problems').innerHTML = `<div class="hint bad">${esc(e.message)}</div>`; return; }
    const w = window.open(r.url, 'mailnex-signin', 'width=520,height=720');
    if (!w) { toast('Allow pop-up windows for MailNex, then try again.', true); return; }
    $('f-ms-go').disabled = true; $('f-ms-go').lastChild.textContent = 'Waiting for Microsoft…';
    const t0 = Date.now();
    while (Date.now() - t0 < 15 * 60 * 1000) {
      await new Promise(res => setTimeout(res, 1200));
      if (!$('f-ms-go')) return;                          // form closed
      let res;
      try { res = await api('/api/oauth/result?state=' + enc(r.state)); } catch (e) { continue; }
      if (!res.done) continue;
      if (res.error) { $('f-problems').innerHTML = `<div class="hint bad">${esc(res.error)}</div>`; msBox(); return; }
      signedIn = {state: r.state, email: res.email, name: res.name};
      if (res.email) $('f-email').value = res.email;
      if (res.name && !v('f-name')) $('f-name').value = res.name;
      $('f-user').value = res.email || v('f-email');
      if (res.work) { $('f-smtp-host').value = 'smtp.office365.com'; }
      $('f-problems').innerHTML = '';
      msBox();
      return;
    }
    msBox();
  }
  function showNote() {
    const p = PRESETS[preset];
    $('f-note').innerHTML = p ? `<div class="hint ${p.blocked ? 'warn' : ''}">${p.note}</div>` : '';
    const oauth = !!(p && p.oauth);
    $('f-ms').classList.toggle('hidden', !oauth);
    $('f-pw-box').classList.toggle('hidden', oauth);
    $('f-pw-label').textContent = p && p.bridge ? 'Bridge password (from Proton Mail Bridge)' : 'Password or app password';
    if (oauth) msBox();
    const noPop = p && !p.blocked && !p.pop;
    $('f-pop-opt').classList.toggle('hidden', !!noPop);
    if (noPop) document.querySelector('input[name=f-proto][value=imap]').checked = true;
    if (preset === 'custom' || edit) $('f-adv').open = true;
  }
  let found = null;
  function fillFound() {
    if (!found) return;
    const inc = (proto() === 'pop' ? found.pop : found.imap) || found.imap || found.pop;
    if (!found.imap && found.pop) document.querySelector('input[name=f-proto][value=pop]').checked = true;
    $('f-in-host').value = inc.host; $('f-in-port').value = inc.port; $('f-in-sec').value = inc.security;
    const s = found.smtp || {host: inc.host, port: 465, security: 'ssl'};
    $('f-smtp-host').value = s.host; $('f-smtp-port').value = s.port; $('f-smtp-sec').value = s.security;
    if (found.username) $('f-user').value = found.username;
  }
  async function runDiscover() {
    const em = v('f-email');
    if (!em.includes('@')) { $('f-note').innerHTML = '<div class="hint">Enter your email address first.</div>'; return; }
    const dom = em.split('@')[1];
    $('f-note').innerHTML = `<div class="hint">Looking up the mail servers for <b>${esc(dom)}</b>…</div>`;
    try {
      const r = await api('/api/discover?email=' + enc(em));
      if (v('f-email') !== em) return;
      if (r.found) {
        found = r; fillFound();
        const inc = (proto() === 'pop' ? r.pop : r.imap) || r.imap || r.pop;
        $('f-note').innerHTML = `<div class="hint"><b>${esc(r.provider ? r.provider + ' mailbox found.' : 'Settings found.')}</b> Incoming: ${esc(inc.host)} · Outgoing: ${esc((r.smtp || inc).host)}. Enter your password, then Test &amp; add.</div>`;
      } else {
        found = null;
        if (!v('f-in-host')) $('f-in-host').value = 'mail.' + dom;
        if (!v('f-smtp-host')) $('f-smtp-host').value = 'mail.' + dom;
        $('f-adv').open = true;
        $('f-note').innerHTML = r.provider === 'Amelu'
          ? '<div class="hint warn"><b>Amelu mailbox found</b>, but your domain doesn\'t publish its server names. Copy the IMAP and SMTP server names from your Amelu dashboard (app.amelu.org) into Server settings below.</div>'
          : '<div class="hint warn">Couldn\'t find the settings automatically. Enter them under Server settings below (your provider lists them in its dashboard or help pages).</div>';
      }
    } catch (e) { $('f-note').innerHTML = `<div class="hint bad">${esc(e.message)}</div>`; }
  }
  $('f-preset').onchange = e => {
    preset = e.target.value; showNote(); applyServers(false);
    if (PRESETS[preset] && PRESETS[preset].discover) runDiscover(); else guessCustomHosts();
  };
  $('f-email').onchange = () => {
    if (edit) return;
    const k = presetFor(v('f-email'));
    if (k && (k !== preset || PRESETS[k].discover)) { preset = k; $('f-preset').value = k; showNote(); applyServers(false); }
    if (PRESETS[preset] && PRESETS[preset].discover) runDiscover(); else guessCustomHosts();
  };
  document.querySelectorAll('input[name=f-proto]').forEach(r => r.onchange = () => {
    if (found && PRESETS[preset] && PRESETS[preset].discover) fillFound();
    else if (preset && preset !== 'custom' && !(PRESETS[preset] || {}).discover) applyServers(true);
    else { const port = $('f-in-port'); if (proto() === 'pop' && (port.value === '993' || port.value === '143')) port.value = '995';
           if (proto() === 'imap' && (port.value === '995' || port.value === '110')) port.value = '993'; }
  });
  showNote();
  $('f-cancel').onclick = () => renderSettings();

  const save = async force => {
    const oauth = !!(PRESETS[preset] || {}).oauth;
    if (oauth && !signedIn && !(edit && a.signin === 'microsoft')) { $('f-problems').innerHTML = '<div class="hint bad">Choose Sign in with Microsoft first.</div>'; return; }
    const payload = {id: edit ? a.id : undefined, email: v('f-email'), display_name: v('f-name'), password: oauth ? '' : $('f-pw').value,
      auth: oauth ? 'oauth2' : undefined, oauth_state: signedIn ? signedIn.state : undefined,
      remember: $('f-rem').checked, protocol: proto(), in_host: v('f-in-host'), in_port: v('f-in-port'), in_security: $('f-in-sec').value,
      username: v('f-user') || v('f-email'), smtp_host: v('f-smtp-host'), smtp_port: v('f-smtp-port'), smtp_security: $('f-smtp-sec').value,
      smtp_username: v('f-smtp-user'), save_sent: $('f-sent').checked, signature: $('f-sig').value, skip_test: !!force};
    if (!payload.in_host || !payload.smtp_host) { $('f-adv').open = true; }
    const b = $('f-save'); b.disabled = true; b.textContent = force ? 'Saving…' : 'Testing…';
    $('f-problems').innerHTML = '';
    try {
      const r = await api('/api/account/save', payload);
      if (r.ok === false) {
        $('f-problems').innerHTML = `<div class="hint bad">${esc(r.problems.join('\n\n'))}</div><p><button class="btn" id="f-force">Save anyway</button></p>`;
        $('f-force').onclick = () => save(true);
        $('f-problems').scrollIntoView({behavior: 'smooth', block: 'center'});
        return;
      }
      await loadInfo();
      toast(edit ? 'Account updated' : 'Account added');
      closeLayer('settings');
      selectAccount(r.account.id);
    } catch (e) {
      $('f-problems').innerHTML = `<div class="hint bad">${esc(e.message)}</div>`;
    } finally { b.disabled = false; b.textContent = edit ? 'Test & save' : 'Test & add'; }
  };
  $('f-save').onclick = () => save(false);
}

// ---- wiring
$('b-menu').onclick = () => { document.body.classList.add('side'); openLayer('side', () => document.body.classList.remove('side')); };
$('scrim').onclick = () => closeLayer('side');
$('b-settings').onclick = () => { closeLayer('side'); openSettings(); };
$('s-close').onclick = () => closeLayer('settings');
$('b-lock').onclick = async () => { try { await api('/api/lock', {}); await loadInfo(); toast("Passwords that aren't saved were forgotten."); } catch (e) { toast(e.message, true); } };
$('b-refresh').onclick = async () => {
  if (!S.acct) return;
  if (S.acct.protocol === 'imap') guarded(() => loadFolders(true), S.acct.id).catch(() => {});
  loadMessages(true);
};
$('b-search').onclick = () => { const sb = $('searchbar'); sb.classList.toggle('hidden'); if (!sb.classList.contains('hidden')) $('q').focus(); };
$('searchbar').onsubmit = e => { e.preventDefault(); S.q = $('q').value.trim(); closeReader(); loadMessages(true); $('q').blur(); };
$('q-clear').onclick = () => { $('q').value = ''; $('searchbar').classList.add('hidden'); if (S.q) { S.q = ''; loadMessages(true); } };
$('fab').onclick = () => S.accounts.length ? openCompose() : openSettings('form');
$('c-close').onclick = () => closeCompose(false);
$('c-send').onclick = send;
$('c-attach').onclick = () => $('c-file').click();
$('c-file').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
$('c-ccbtn').onclick = () => { $('c-ccrow').classList.remove('hidden'); $('c-bccrow').classList.remove('hidden'); $('c-cc').focus(); };
['c-to', 'c-cc', 'c-bcc', 'c-subj', 'c-body'].forEach(id => $(id).addEventListener('input', () => S.dirty = true));
$('c-from').onchange = () => {};
$('compose').addEventListener('dragover', e => e.preventDefault());
$('compose').addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });

document.addEventListener('keydown', e => {
  const t = e.target, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
  if (e.key === 'Escape') {
    if ($('pw').classList.contains('on')) $('pw-cancel').click();
    else if ($('compose').classList.contains('on')) closeCompose(false);
    else if ($('settings').classList.contains('on')) closeLayer('settings');
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && $('compose').classList.contains('on')) { e.preventDefault(); send(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.sheet.on')) return;
  if (e.key === 'c') { e.preventDefault(); $('fab').click(); }
  else if (e.key === '/') { e.preventDefault(); $('searchbar').classList.remove('hidden'); $('q').focus(); }
  else if (S.curData && e.key === 'r') reply(false);
  else if (S.curData && e.key === 'a') reply(true);
  else if (S.curData && e.key === 'f') forward();
  else if (S.curData && e.key === 'u') markUnread();
  else if (S.curData && (e.key === 'Delete' || e.key === '#')) deleteCurrent();
  else if (e.key === 'j' || e.key === 'k') {
    const i = S.msgs.indexOf(S.cur), n = S.msgs[i + (e.key === 'j' ? 1 : -1)] || (i === -1 ? S.msgs[0] : null);
    if (n) { openMessage(n); if (n._el) n._el.scrollIntoView({block: 'nearest'}); }
  }
});

// new-mail chime + desktop notification (works while this window is open, even minimised)
const chime = new Audio('/chime.ogg');
function announceNew(acct, folder, before, after) {
  if (!before.length || (roleOf(folder) !== 'inbox' && folder !== 'INBOX')) return;
  const known = new Set(before.map(m => m.id));
  const fresh = after.filter(m => !m.seen && !known.has(m.id));
  if (!fresh.length) return;
  try { chime.currentTime = 0; chime.play().catch(() => {}); } catch (e) {}
  if ('Notification' in window && Notification.permission === 'granted') {
    const m = fresh[0];
    const n = new Notification(fresh.length > 1 ? fresh.length + ' new emails' : (m.from_name || 'New email'), {
      body: fresh.length > 1 ? fresh.slice(0, 4).map(x => (x.from_name || '') + ': ' + (x.subject || '')).join('\n') : (m.subject || '(no subject)'),
      icon: '/icon.png', tag: 'mailnex-' + acct.id});
    n.onclick = () => { if (window.mailnexApp) window.mailnexApp.show(); else window.focus(); n.close(); };
  }
}
document.addEventListener('click', () => {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}, {once: true});

// check for new mail every minute while MailNex is open
setInterval(() => {
  if (S.acct && S.page === 0 && !S.q && !document.querySelector('.sheet.on'))
    loadMessages(true, true);
}, 60000);

(async function init() {
  placeholder();
  try { await loadInfo(); }
  catch (e) { $('msgs').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (!S.accounts.length) {
    $('msgs').innerHTML = '<div class="empty">Welcome! Add your email account to get started.</div>';
    openSettings('form');
    return;
  }
  selectAccount(store.get('nx_acct') || S.accounts[0].id);
})();
})();
</script>
</body>
</html>
"""


# --------------------------------------------------------------------------- main

# ---------------------------------------------------------------------------
# MailNex extras: server discovery (Amelu etc.), Firebase phone push, Windows window.
# This block is inserted into nexmail.py (kept here separately only while building).
# ---------------------------------------------------------------------------

# ----------------------------------------------------------------- discovery

def http_get(url, accept=None, timeout=7):
    req = urllib.request.Request(url, headers={"Accept": accept or "*/*", "User-Agent": "MailNex/%s" % VERSION})
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=new_ssl()) as r:
            if r.status != 200:
                return None
            return r.read(300_000).decode("utf-8", "replace")
    except Exception:
        return None


def doh(name, rtype, typenum):
    """DNS over HTTPS (Google, then Cloudflare): returns the 'data' of matching answers."""
    qn = urllib.parse.quote(name)
    for ep in ("https://dns.google/resolve?name=%s&type=%s" % (qn, rtype),
               "https://cloudflare-dns.com/dns-query?name=%s&type=%s" % (qn, rtype)):
        body = http_get(ep, "application/dns-json")
        if body is None:
            continue
        try:
            answers = json.loads(body).get("Answer") or []
            return [str(a.get("data", "")) for a in answers if a.get("type") == typenum]
        except ValueError:
            continue
    return []


def srv_lookup(name, security):
    best = None
    for data in doh(name, "SRV", 33):
        p = data.split()
        if len(p) < 4:
            continue
        try:
            prio, port = int(p[0]), int(p[2])
        except ValueError:
            continue
        target = p[3].rstrip(".")
        if port <= 0 or not target:
            continue
        if best is None or prio < best[0]:
            best = (prio, {"host": target, "port": port, "security": security})
    return best[1] if best else None


def parse_autoconfig(xml_text, email_addr):
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return None
    local, _, domain = email_addr.partition("@")
    out = {"imap": None, "pop": None, "smtp": None, "username": None, "provider": None}
    prov = root.find(".//emailProvider")
    if prov is not None:
        dn = prov.findtext("displayName")
        out["provider"] = dn.strip() if dn else None
    for tag in ("incomingServer", "outgoingServer"):
        for s in root.iter(tag):
            kind = (s.get("type") or "").lower()
            key = {"imap": "imap", "pop3": "pop", "smtp": "smtp"}.get(kind)
            if not key or out[key]:
                continue
            host = (s.findtext("hostname") or "").strip()
            try:
                port = int((s.findtext("port") or "0").strip())
            except ValueError:
                port = 0
            if not host or port <= 0:
                continue
            sock = (s.findtext("socketType") or "").strip().upper()
            sec = "ssl" if sock == "SSL" else "starttls" if sock == "STARTTLS" else "none"
            out[key] = {"host": host, "port": port, "security": sec}
            user = (s.findtext("username") or "").strip()
            if user and key != "smtp" and not out["username"]:
                out["username"] = (user.replace("%EMAILADDRESS%", email_addr)
                                   .replace("%EMAILLOCALPART%", local).replace("%EMAILDOMAIN%", domain))
    if not out["imap"] and not out["pop"]:
        return None
    return out


def discover(email_addr):
    """Find mail server settings from an email address (autoconfig files, then DNS SRV records)."""
    email_addr = (email_addr or "").strip()
    domain = email_addr.rpartition("@")[2].lower()
    if not domain or "." not in domain:
        return {"found": False}
    mx = [d.split()[-1].rstrip(".").lower() for d in doh(domain, "MX", 15) if d.split()]
    provider = "Amelu" if any(h.endswith("amelu.org") for h in mx) else None
    enc = urllib.parse.quote(email_addr)
    for url in ("https://autoconfig.%s/mail/config-v1.1.xml?emailaddress=%s" % (domain, enc),
                "https://%s/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress=%s" % (domain, enc)):
        body = http_get(url, "application/xml")
        if body:
            found = parse_autoconfig(body, email_addr)
            if found:
                found["provider"] = provider or found.get("provider")
                found["found"] = True
                return found
    imap = srv_lookup("_imaps._tcp." + domain, "ssl") or srv_lookup("_imap._tcp." + domain, "starttls")
    pop = srv_lookup("_pop3s._tcp." + domain, "ssl") or srv_lookup("_pop3._tcp." + domain, "starttls")
    smtp = srv_lookup("_submissions._tcp." + domain, "ssl") or srv_lookup("_submission._tcp." + domain, "starttls")
    if imap or pop:
        return {"found": True, "imap": imap, "pop": pop, "smtp": smtp, "username": email_addr, "provider": provider}
    return {"found": False, "provider": provider}


# ----------------------------------------------------------------- Firebase push (FCM HTTP v1)

def push_topic(email_addr):
    """Must match Push.topicFor() in the Android app."""
    return "nx_" + hashlib.sha256(email_addr.strip().lower().encode("utf-8")).hexdigest()[:24]


def _der_read(buf, i):
    tag = buf[i]
    ln = buf[i + 1]
    i += 2
    if ln & 0x80:
        nb = ln & 0x7F
        ln = int.from_bytes(buf[i:i + nb], "big")
        i += nb
    return tag, buf[i:i + ln], i + ln


def _der_items(buf):
    out, i = [], 0
    while i < len(buf):
        tag, val, i = _der_read(buf, i)
        out.append((tag, val))
    return out


def rsa_key_from_pem(pem):
    """Read (n, d) from a PKCS#8 or PKCS#1 RSA private key in PEM form."""
    lines = [ln.strip() for ln in pem.strip().splitlines() if ln.strip() and not ln.startswith("-----")]
    der = base64.b64decode("".join(lines))
    _, body, _ = _der_read(der, 0)
    items = _der_items(body)
    if "BEGIN RSA PRIVATE KEY" not in pem:            # PKCS#8 wraps the RSA key in an OCTET STRING
        _, inner, _ = _der_read(items[2][1], 0)
        items = _der_items(inner)
    n = int.from_bytes(items[1][1], "big")
    d = int.from_bytes(items[3][1], "big")
    return n, d


def rs256_sign(data, n, d):
    k = (n.bit_length() + 7) // 8
    digest_info = bytes.fromhex("3031300d060960864801650304020105000420") + hashlib.sha256(data).digest()
    em = b"\x00\x01" + b"\xff" * (k - len(digest_info) - 3) + b"\x00" + digest_info
    return pow(int.from_bytes(em, "big"), d, n).to_bytes(k, "big")


def b64url(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode("ascii")


class FcmSender:
    SCOPE = "https://www.googleapis.com/auth/firebase.messaging"

    def __init__(self, service_account):
        sa = service_account
        for key in ("project_id", "private_key", "client_email"):
            if not sa.get(key):
                raise MailError("That file isn't a Firebase service-account key (missing %s)." % key)
        self.project = sa["project_id"]
        self.email = sa["client_email"]
        self.token_uri = sa.get("token_uri") or "https://oauth2.googleapis.com/token"
        try:
            self.n, self.d = rsa_key_from_pem(sa["private_key"])
        except Exception:
            raise MailError("Couldn't read the private key in that service-account file.")
        self.token, self.token_exp = None, 0
        self.lock = threading.Lock()

    def _access_token(self):
        with self.lock:
            if self.token and time.time() < self.token_exp - 120:
                return self.token
            now = int(time.time())
            head = b64url(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
            claims = b64url(json.dumps({"iss": self.email, "scope": self.SCOPE, "aud": self.token_uri,
                                        "iat": now, "exp": now + 3600}).encode())
            signing_input = (head + "." + claims).encode("ascii")
            jwt = head + "." + claims + "." + b64url(rs256_sign(signing_input, self.n, self.d))
            body = urllib.parse.urlencode({"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                                           "assertion": jwt}).encode()
            req = urllib.request.Request(self.token_uri, data=body,
                                         headers={"Content-Type": "application/x-www-form-urlencoded"})
            try:
                with urllib.request.urlopen(req, timeout=20, context=new_ssl()) as r:
                    data = json.loads(r.read().decode())
            except urllib.error.HTTPError as e:
                raise MailError("Google refused the service-account key (%s): %s"
                                % (e.code, e.read(300).decode("utf-8", "replace")))
            self.token = data["access_token"]
            self.token_exp = time.time() + int(data.get("expires_in", 3600))
            return self.token

    def send(self, topic, data):
        msg = {"message": {"topic": topic, "data": {k: str(v) for k, v in data.items()},
                           "android": {"priority": "high", "ttl": "86400s"}}}
        req = urllib.request.Request(
            "https://fcm.googleapis.com/v1/projects/%s/messages:send" % self.project,
            data=json.dumps(msg).encode("utf-8"),
            headers={"Authorization": "Bearer " + self._access_token(), "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20, context=new_ssl()) as r:
                return json.loads(r.read().decode()).get("name")
        except urllib.error.HTTPError as e:
            raise MailError("Firebase refused the push (%s): %s" % (e.code, e.read(300).decode("utf-8", "replace")))


class PushWatcher:
    """While the PC is on, checks every inbox and pushes new mail to the phone through Firebase."""

    def __init__(self, hub):
        self.hub = hub
        self.sender = None
        self.thread = None
        self.stop_event = threading.Event()
        self.sessions = {}
        self.status = "off"
        self.last_error = None
        self.sent_count = 0
        cfg = hub.store.data.get("push") or {}
        if cfg.get("service_account"):
            try:
                self.sender = FcmSender(cfg["service_account"])
            except MailError as e:
                self.last_error = str(e)

    @property
    def config(self):
        return self.hub.store.data.setdefault("push", {})

    def set_key(self, service_account):
        sender = FcmSender(service_account)
        sender._access_token()       # prove the key works before saving it
        self.sender = sender
        with self.hub.store.lock:
            self.config["service_account"] = service_account
            self.hub.store.save()

    def set_enabled(self, on):
        with self.hub.store.lock:
            self.config["enabled"] = bool(on)
            self.hub.store.save()
        self.restart()

    def restart(self):
        self.stop_event.set()
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=5)
        self.stop_event = threading.Event()
        if self.config.get("enabled") and self.sender:
            self.thread = threading.Thread(target=self._loop, args=(self.stop_event,), daemon=True)
            self.thread.start()
            self.status = "on"
        else:
            self.status = "off"

    def info(self):
        return {"enabled": bool(self.config.get("enabled")), "has_key": self.sender is not None,
                "project": self.sender.project if self.sender else None, "status": self.status,
                "error": self.last_error, "sent": self.sent_count,
                "interval": int(self.config.get("interval", 60))}

    def test(self):
        if not self.sender:
            raise MailError("Add your Firebase service-account key first.")
        accts = self.hub.store.accounts()
        if not accts:
            raise MailError("Add an email account first.")
        for a in accts:
            self.sender.send(push_topic(a["email"]), {"title": "MailNex", "body": "Test alert from your PC works.",
                                                      "account": a["email"]})
        return len(accts)

    # -- watching
    def _state(self, acct_id):
        return self.hub.store.data.setdefault("push_state", {}).setdefault(acct_id, {})

    def _loop(self, stop):
        while not stop.is_set():
            for a in self.hub.store.accounts():
                if stop.is_set():
                    break
                pw = self.hub.passwords.get(a["id"]) or a.get("password") or ("oauth" if uses_oauth(a) else None)
                if not pw:
                    continue
                try:
                    fresh = self._check(a, pw)
                    self.last_error = None
                    for item in fresh[-5:]:
                        self.sender.send(push_topic(a["email"]), dict(item, account=a["email"]))
                        self.sent_count += 1
                    if len(fresh) > 5:
                        self.sender.send(push_topic(a["email"]), {
                            "title": "%d new emails" % len(fresh), "body": a["email"], "account": a["email"]})
                except Exception as e:
                    self.last_error = "%s: %s" % (a["email"], friendly(e, a.get("in_host", "")))
                    s = self.sessions.pop(a["id"], None)
                    if s:
                        s.close()
            stop.wait(max(30, int(self.config.get("interval", 60))))
        for s in list(self.sessions.values()):
            s.close()
        self.sessions.clear()

    def _check(self, a, pw):
        st = self._state(a["id"])
        if a["protocol"] == "pop":
            return self._check_pop(a, pw, st)
        sess = self.sessions.get(a["id"])
        if sess is None or sess.password != pw:
            sess = ImapSession(a, pw)
            self.sessions[a["id"]] = sess

        def op(c):
            typ, _ = c.select(q("INBOX"), readonly=True)
            sess.selected = None
            if typ != "OK":
                return []
            validity = (c.response("UIDVALIDITY")[1] or [b"0"])[-1]
            validity = int(validity) if validity and validity.isdigit() else 0
            last = int(st.get("last", 0))
            if st.get("validity") != validity or last <= 0:
                typ, dat = c.uid("SEARCH", "ALL")
                uids = [int(x) for x in (dat[0] or b"").split()] if typ == "OK" else []
                st.update(validity=validity, last=max(uids) if uids else 1)
                self.hub.store.save()
                return []
            typ, dat = c.uid("SEARCH", "UID", "%d:*" % (last + 1))
            uids = sorted(u for u in (int(x) for x in (dat[0] or b"").split()) if u > last) if typ == "OK" else []
            if not uids:
                return []
            typ, fd = c.uid("FETCH", ",".join(map(str, uids[-20:])),
                            "(UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)])")
            out = []
            for meta, body in iter_fetch(fd):
                mu = re.search(rb"UID (\d+)", meta)
                if not mu or body is None or b"\\Seen" in meta:
                    continue
                s = summarize(body, int(mu.group(1)))
                out.append({"title": s["from_name"] or "New email", "body": s["subject"] or "(no subject)",
                            "uid": mu.group(1).decode()})
            st["last"] = max(uids)
            self.hub.store.save()
            return out

        return sess.run(op)

    def _check_pop(self, a, pw, st):
        sess = PopSession(a, pw, None)

        def op(p):
            pairs = sess._uidl(p)
            live = [u for _, u in pairs]
            if "known" not in st:
                st["known"] = live
                self.hub.store.save()
                return []
            known = set(st["known"])
            out = []
            for num, uid in pairs:
                if uid in known:
                    continue
                try:
                    _, lines, _ = p.top(num, 0)
                    s = summarize(b"\r\n".join(lines), uid)
                    out.append({"title": s["from_name"] or "New email", "body": s["subject"] or "(no subject)"})
                except Exception:
                    out.append({"title": "New email", "body": a["email"]})
            st["known"] = live
            self.hub.store.save()
            return out

        return sess._with(op)


# ----------------------------------------------------------------- Windows: app window + control panel

def find_app_browser():
    """Chrome or Edge can open MailNex in its own window (no tabs or address bar)."""
    if os.name != "nt":
        return None
    roots = [os.environ.get(k) for k in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")]
    rel = [r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe",
           r"BraveSoftware\Brave-Browser\Application\brave.exe"]
    for r in rel:
        for root in roots:
            if root:
                p = os.path.join(root, r)
                if os.path.exists(p):
                    return p
    return None


def find_firefox():
    if os.name != "nt":
        return None
    for k in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        root = os.environ.get(k)
        if root:
            p = os.path.join(root, "Mozilla Firefox", "firefox.exe")
            if os.path.exists(p):
                return p
    return None


def open_app_window(url):
    if sys.platform.startswith("linux") and linux_open_app_window(url):
        return
    exe = find_app_browser()
    if exe:
        try:
            subprocess.Popen([exe, "--app=" + url, "--window-size=1280,860"], close_fds=True)
            return
        except OSError:
            pass
    ff = find_firefox()
    if ff:
        try:
            subprocess.Popen([ff, "-new-window", url], close_fds=True)
            return
        except OSError:
            pass
    webbrowser.open(url)


def run_control_window(url_with_code, start_hidden=False):
    """Small MailNex control window: keeps the app running and opens the mail window."""
    try:
        import tkinter as tk
    except ImportError:
        return False
    root = tk.Tk(className="MailNex")
    root.title("MailNex")
    root.resizable(False, False)
    root.configure(bg="white")
    try:
        icon = tk.PhotoImage(data=ICON_PNG_B64)
        root.iconphoto(True, icon)
        ico = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mailnex.ico")
        if os.name == "nt" and os.path.isfile(ico):
            try:
                root.iconbitmap(default=ico)
            except Exception:
                pass
        logo = tk.PhotoImage(data=LOGO_SMALL_B64)
        tk.Label(root, image=logo, bg="white").pack(padx=24, pady=(18, 6))
        root._keep = (icon, logo)
    except Exception:
        tk.Label(root, text="MailNex", font=("Segoe UI", 20, "bold"), fg="#0B2A16", bg="white").pack(padx=24, pady=16)
    status = tk.StringVar()

    def refresh():
        lines = ["MailNex is running on this computer."]
        if HUB.lan_url:
            lines.append("Phone (same Wi-Fi): %s   code %s" % (HUB.lan_url, show_code(HUB.code)))
        if HUB.push and HUB.push.status == "on":
            lines.append("Phone push: on (%d alerts sent)" % HUB.push.sent_count)
        status.set("\n".join(lines))
        root.after(5000, refresh)

    tk.Label(root, textvariable=status, bg="white", fg="#33402F", justify="left",
             font=("Segoe UI", 10)).pack(padx=24, pady=(4, 12))
    row = tk.Frame(root, bg="white")
    row.pack(padx=24, pady=(0, 20))
    tk.Button(row, text="Open MailNex", command=lambda: open_app_window(url_with_code), bg="#2B9A17", fg="white",
              activebackground="#237D12", activeforeground="white", relief="flat", padx=18, pady=8,
              font=("Segoe UI", 10, "bold")).pack(side="left", padx=(0, 8))
    tk.Button(row, text="Hide", command=root.iconify, relief="flat", padx=14, pady=8,
              font=("Segoe UI", 10)).pack(side="left", padx=(0, 8))

    def quit_app():
        root.destroy()

    tk.Button(row, text="Quit", command=quit_app, relief="flat", padx=14, pady=8,
              font=("Segoe UI", 10)).pack(side="left")
    root.protocol("WM_DELETE_WINDOW", root.iconify)   # closing the window keeps mail alerts running
    refresh()
    if start_hidden:
        root.iconify()
    else:
        root.after(400, lambda: open_app_window(url_with_code))
    root.mainloop()
    return True


APP_ID = "com.urfrequency.mailnex"
LINUX_BROWSERS = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge",
                  "microsoft-edge-stable", "brave-browser", "brave", "vivaldi-stable", "vivaldi")
LINUX_FLATPAK_BROWSERS = ("com.google.Chrome", "org.chromium.Chromium", "com.microsoft.Edge", "com.brave.Browser")
BROWSER_PROFILE = None


def is_linux_desktop():
    return sys.platform.startswith("linux") and bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))


def linux_app_browser():
    """A Chrome-family browser command that can show MailNex as its own app window on Linux."""
    import shutil
    for name in LINUX_BROWSERS:
        p = shutil.which(name)
        if p:
            return [p], not os.path.realpath(p).startswith("/snap/")
    fp = shutil.which("flatpak")
    if fp:
        for app in LINUX_FLATPAK_BROWSERS:
            for root in ("/var/lib/flatpak/app", os.path.expanduser("~/.local/share/flatpak/app")):
                if os.path.isdir(os.path.join(root, app)):
                    return [fp, "run", app], False
    return None, False


def linux_open_app_window(url):
    cmd, own_profile = linux_app_browser()
    if cmd:
        args = cmd + ["--app=" + url, "--window-size=1280,860", "--no-first-run", "--no-default-browser-check"]
        if own_profile:
            # a separate profile gives MailNex its own window class (its own icon in the dock)
            profile = BROWSER_PROFILE or os.path.join(default_config_dir(), "browser")
            args += ["--user-data-dir=" + profile, "--class=MailNex"]
        try:
            subprocess.Popen(args, close_fds=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return True
        except OSError:
            pass
    return False


def linux_launch_command():
    """How the desktop should start this copy of MailNex (AppImage, installed package or plain script)."""
    import shutil
    appimage = os.environ.get("APPIMAGE")
    if appimage and os.path.isfile(appimage):
        return [appimage]
    installed = shutil.which("mailnex")
    if installed and os.path.realpath(installed).startswith(("/usr/", "/opt/")):
        return ["mailnex"]
    return [sys.executable, os.path.abspath(__file__)]


def desktop_exec(cmd):
    """Quote a command for the Exec= key of a .desktop file."""
    out = []
    for a in cmd:
        a = a.replace("%", "%%")
        if re.search(r"[\s\"'\\$`<>~|&;*?#()]", a):
            a = '"' + a.replace("\\", "\\\\").replace('"', '\\"').replace("`", "\\`").replace("$", "\\$") + '"'
        out.append(a)
    return " ".join(out)


def _write_if_changed(path, text):
    try:
        with open(path, "r", encoding="utf-8") as f:
            if f.read() == text:
                return
    except OSError:
        pass
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def linux_autostart_path():
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.join(base, "autostart", APP_ID + ".desktop")


def linux_set_autostart(on):
    path = linux_autostart_path()
    if not on:
        try:
            os.remove(path)
        except OSError:
            pass
        return
    _write_if_changed(path, "\n".join([
        "[Desktop Entry]", "Type=Application", "Name=MailNex", "Comment=Keeps MailNex running for new-mail alerts",
        "Exec=%s --background" % desktop_exec(linux_launch_command()), "Icon=mailnex", "Terminal=false",
        "NoDisplay=true", "X-GNOME-Autostart-enabled=true", ""]))


def linux_integrate_appimage():
    """Running as an AppImage: add MailNex to the applications menu (once per location of the file)."""
    appimage = os.environ.get("APPIMAGE")
    if not appimage or os.path.exists("/usr/share/applications/%s.desktop" % APP_ID):
        return
    try:
        data = os.environ.get("XDG_DATA_HOME") or os.path.join(os.path.expanduser("~"), ".local", "share")
        icon = os.path.join(data, "icons", "hicolor", "192x192", "apps", "mailnex.png")
        if not os.path.exists(icon):
            os.makedirs(os.path.dirname(icon), exist_ok=True)
            with open(icon, "wb") as f:
                f.write(base64.b64decode(ICON_PNG_B64))
        _write_if_changed(os.path.join(data, "applications", APP_ID + ".desktop"), "\n".join([
            "[Desktop Entry]", "Type=Application", "Name=MailNex", "GenericName=Email",
            "Comment=Your IMAP and POP email, calendar and contacts", "Exec=%s" % desktop_exec([appimage]),
            "Icon=mailnex", "Terminal=false", "Categories=Network;Email;", "Keywords=mail;email;imap;pop;smtp;",
            "StartupNotify=true", "StartupWMClass=" + APP_ID, ""]))
    except Exception:
        traceback.print_exc()


def linux_start_server(args, store):
    global HUB
    server = None
    for port in range(args.port, args.port + 15):
        try:
            server = make_server("127.0.0.1", port)
            break
        except OSError:
            continue
    if server is None:
        raise MailError("Couldn't find a free port near %d." % args.port)
    HUB = Hub(store, port, os.path.abspath(args.config))
    if args.lan or store.data.get("lan"):
        HUB.set_lan(True, persist=args.lan or store.data.get("lan"))
    HUB.push = PushWatcher(HUB)
    HUB.push.restart()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print("MailNex %s is running at http://127.0.0.1:%d/ (settings: %s)" % (VERSION, port, HUB.config_dir))
    sys.stdout.flush()
    return server, "http://127.0.0.1:%d/" % port


def run_linux_app(args, store):
    """MailNex as a native Linux app: a GTK window with WebKit, one copy at a time, alerts while hidden.
    Returns False (and does nothing) when GTK/WebKit for Python isn't installed."""
    # blank windows on VirtualBox/VMware/NVIDIA come from WebKit's DMA-BUF renderer
    os.environ.setdefault("WEBKIT_DISABLE_DMABUF_RENDERER", "1")
    try:
        import gi
        gi.require_version("Gtk", "3.0")
        gi.require_version("GdkPixbuf", "2.0")
        try:
            gi.require_version("WebKit2", "4.1")
        except ValueError:
            gi.require_version("WebKit2", "4.0")
        from gi.repository import GLib
        GLib.set_prgname(APP_ID)
        GLib.set_application_name("MailNex")
        from gi.repository import GdkPixbuf, Gio, Gtk, WebKit2
    except (ImportError, ValueError, RuntimeError) as e:
        if DEBUG:
            print("GTK/WebKit not available (%s); using a browser window instead." % e)
        return False

    class LinuxApp:
        def __init__(self):
            self.server = None
            self.url = None
            self.origin = None
            self.win = None
            self.view = None
            self.downloads = {}
            self.app = Gtk.Application(application_id=APP_ID, flags=Gio.ApplicationFlags.HANDLES_COMMAND_LINE)
            self.app.connect("startup", self.on_startup)
            self.app.connect("command-line", self.on_command_line)

        # -- settings
        def background_on(self):
            return bool(store.data.get("linux_background", True))

        def set_background(self, on):
            with store.lock:
                store.data["linux_background"] = bool(on)
                store.save()
            linux_set_autostart(on)
            if on:
                self.app.hold()
            else:
                self.app.release()

        def notify(self, title, body=None, nid=None, button=None):
            n = Gio.Notification.new(title)
            if body:
                n.set_body(body)
            n.set_icon(Gio.ThemedIcon.new("mailnex"))
            n.set_default_action("app.show")
            if button:
                n.add_button_with_target(button[0], button[1], button[2])
            self.app.send_notification(nid, n)

        # -- life cycle
        def on_startup(self, app):
            for name, cb, ptype in (("show", lambda *a: self.present(), None),
                                    ("quit", lambda *a: self.quit(), None),
                                    ("open-file", self.on_open_file, GLib.VariantType.new("s"))):
                act = Gio.SimpleAction.new(name, ptype)
                act.connect("activate", cb)
                app.add_action(act)
            app.set_accels_for_action("app.quit", ["<Primary>q"])
            # another MailNex (e.g. started with --console) already serving? use it
            try:
                with urllib.request.urlopen("http://127.0.0.1:%d/icon.png" % args.port, timeout=2) as r:
                    if r.headers.get("Server", "").startswith("MailNex"):
                        self.url = "http://127.0.0.1:%d/" % args.port
            except Exception:
                pass
            if not self.url:
                self.server, self.url = linux_start_server(args, store)
            self.origin = self.url.rstrip("/")
            linux_set_autostart(self.background_on())
            if self.background_on():
                app.hold()
            self.build_window()

        def on_command_line(self, app, cmdline):
            argv = cmdline.get_arguments() or []
            if "--background" not in argv and "--no-browser" not in argv:
                self.present()
            return 0

        def present(self):
            if self.win is None:
                self.build_window()
            self.win.show_all()
            self.win.present()

        def quit(self):
            self.app.quit()

        # -- window
        def build_window(self):
            if self.win is not None:
                return
            win = Gtk.ApplicationWindow(application=self.app)
            win.set_title("MailNex")
            win.set_default_size(1240, 840)
            try:
                theme = Gtk.IconTheme.get_default()
                if theme is not None and theme.has_icon("mailnex"):
                    win.set_icon_name("mailnex")
                else:
                    loader = GdkPixbuf.PixbufLoader.new_with_type("png")
                    loader.write(base64.b64decode(ICON_PNG_B64))
                    loader.close()
                    win.set_icon(loader.get_pixbuf())
            except Exception:
                pass

            bar = Gtk.HeaderBar()
            bar.set_show_close_button(True)
            bar.set_title("MailNex")
            menu = Gtk.Menu()
            keep = Gtk.CheckMenuItem(label="Keep running for new-mail alerts (starts at login)")
            keep.set_active(self.background_on())
            keep.connect("toggled", lambda item: self.set_background(item.get_active()))
            reload_item = Gtk.MenuItem(label="Reload")
            reload_item.connect("activate", lambda *a: self.view.reload())
            browser_item = Gtk.MenuItem(label="Open in web browser")
            browser_item.connect("activate", lambda *a: webbrowser.open(self.url + "?code=" + store.data["code"]))
            quit_item = Gtk.MenuItem(label="Quit MailNex")
            quit_item.connect("activate", lambda *a: self.quit())
            for item in (keep, Gtk.SeparatorMenuItem(), reload_item, browser_item, Gtk.SeparatorMenuItem(), quit_item):
                menu.append(item)
            menu.show_all()
            button = Gtk.MenuButton()
            button.set_popup(menu)
            button.set_image(Gtk.Image.new_from_icon_name("open-menu-symbolic", Gtk.IconSize.BUTTON))
            button.set_tooltip_text("Menu")
            bar.pack_end(button)
            win.set_titlebar(bar)

            cfg = os.path.abspath(args.config)
            try:
                dm = WebKit2.WebsiteDataManager(base_data_directory=os.path.join(cfg, "webview"),
                                                base_cache_directory=os.path.join(cfg, "webview-cache"))
                ctx = WebKit2.WebContext.new_with_website_data_manager(dm)
            except Exception:
                ctx = WebKit2.WebContext.get_default()
            ctx.connect("initialize-notification-permissions", self.on_init_permissions)
            ctx.connect("download-started", self.on_download)
            view = WebKit2.WebView.new_with_context(ctx)
            s = view.get_settings()
            s.set_media_playback_requires_user_gesture(False)     # the new-mail chime
            s.set_javascript_can_open_windows_automatically(False)
            s.set_enable_developer_extras(DEBUG)
            view.connect("permission-request", self.on_permission)
            view.connect("show-notification", self.on_show_notification)
            view.connect("decide-policy", self.on_policy)
            view.connect("create", self.on_create)
            win.add(view)
            win.connect("delete-event", self.on_close)
            self.win, self.view = win, view
            view.load_uri(self.url + "?code=" + store.data["code"])
            view.show()
            if os.environ.get("MAILNEX_SELFTEST"):          # used by the build checks
                GLib.timeout_add_seconds(6, self.selftest)

        def selftest(self):
            print("SELFTEST page=%s title=%s" % (self.view.get_uri(), self.view.get_title()))
            sys.stdout.flush()
            dl = self.view.download_uri(self.url + "icon.png")
            print("SELFTEST requested download: %s" % (dl is not None))
            sys.stdout.flush()
            return False

        def on_close(self, win, event):
            if not self.background_on():
                self.quit()
                return False
            win.hide()
            if not store.data.get("linux_close_tip"):
                with store.lock:
                    store.data["linux_close_tip"] = True
                    store.save()
                self.notify("MailNex is still running",
                            "You'll get new-mail alerts. To stop it, choose Quit MailNex from the ☰ menu.", "tip")
            return True

        # -- web page hooks
        def internal(self, uri):
            return bool(uri) and (uri == self.origin or uri.startswith(self.origin + "/") or uri.startswith(self.origin + "?"))

        def open_external(self, uri):
            if uri and not uri.startswith(("about:", "data:", "blob:", "javascript:")):
                try:
                    Gio.AppInfo.launch_default_for_uri(uri, None)
                except Exception:
                    webbrowser.open(uri)

        def on_policy(self, view, decision, kind):
            T = WebKit2.PolicyDecisionType
            if kind in (T.NAVIGATION_ACTION, T.NEW_WINDOW_ACTION):
                uri = decision.get_navigation_action().get_request().get_uri()
                if self.internal(uri):
                    if kind == T.NEW_WINDOW_ACTION:       # e.g. an attachment opened "in a new tab"
                        view.download_uri(uri)
                        decision.ignore()
                        return True
                    return False
                if kind == T.NEW_WINDOW_ACTION or (uri and uri.startswith(("http:", "https:", "mailto:", "tel:"))):
                    self.open_external(uri)
                    decision.ignore()
                    return True
                return False
            if kind == T.RESPONSE:
                resp = decision.get_response()
                if resp.get_suggested_filename() or not decision.is_mime_type_supported():
                    decision.download()
                    return True
            return False

        def on_create(self, view, action):
            self.open_external(action.get_request().get_uri())
            return None

        def on_init_permissions(self, ctx):
            ctx.initialize_notification_permissions([WebKit2.SecurityOrigin.new_for_uri(self.url)], [])

        def on_permission(self, view, request):
            if isinstance(request, WebKit2.NotificationPermissionRequest):
                request.allow()
            else:
                request.deny()
            return True

        def on_show_notification(self, view, n):
            self.notify(n.get_title() or "MailNex", n.get_body() or None)
            return True

        # -- downloads go to the Downloads folder
        def selftest_log(self, *parts):
            if os.environ.get("MAILNEX_SELFTEST"):
                print("SELFTEST " + " ".join(str(p) for p in parts))
                sys.stdout.flush()

        def on_download(self, ctx, download):
            self.selftest_log("download-started", download.get_request().get_uri())
            st = {"path": None, "failed": False}
            self.downloads[download] = st          # keeps the download object alive until it ends
            download.connect("decide-destination", self.on_destination, st)
            download.connect("failed", self.on_download_failed, st)
            download.connect("finished", self.on_download_finished, st)

        def on_destination(self, download, suggested, st):
            folder = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD) or os.path.join(os.path.expanduser("~"), "Downloads")
            os.makedirs(folder, exist_ok=True)
            name = re.sub(r'[\x00-\x1f/\\]+', "_", suggested or "attachment").strip(". ") or "attachment"
            stem, ext = os.path.splitext(name)
            path, n = os.path.join(folder, name), 1
            while os.path.exists(path):
                path = os.path.join(folder, "%s (%d)%s" % (stem, n, ext))
                n += 1
            st["path"] = path
            download.set_destination(GLib.filename_to_uri(path, None))
            self.selftest_log("destination", path)
            return True

        def on_download_failed(self, download, error, st):
            st["failed"] = True
            self.selftest_log("download-failed", getattr(error, "message", error))
            self.notify("Download failed", getattr(error, "message", None) or str(error), "download")

        def on_download_finished(self, download, st):
            self.downloads.pop(download, None)
            path = st.get("path")
            if st.get("failed") or not path:
                return
            if os.environ.get("MAILNEX_SELFTEST"):
                print("SELFTEST download=%s bytes=%d" % (path, os.path.getsize(path)))
                sys.stdout.flush()
            self.notify("Downloaded " + os.path.basename(path), "Saved in " + os.path.dirname(path), "download",
                        ("Open", "app.open-file", GLib.Variant.new_string(path)))

        def on_open_file(self, action, param):
            try:
                Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(param.get_string(), None), None)
            except Exception:
                pass

    la = LinuxApp()
    rc = 0
    try:
        rc = la.app.run([sys.argv[0]] + sys.argv[1:])
    finally:
        if la.server is not None:
            la.server.shutdown()
            la.server.server_close()
            if HUB is not None:
                for sess in list(HUB.sessions.values()):
                    try:
                        sess.close()
                    except Exception:
                        pass
    if rc:
        sys.exit(rc)
    return True


def windows_setup():
    """Taskbar identity and Tcl/Tk folders for the bundled Windows runtime."""
    if os.name != "nt":
        return
    try:
        import ctypes
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("urfrequency.MailNex")
    except Exception:
        pass
    tcl = os.path.join(sys.prefix, "tcl")
    if os.path.isdir(tcl) and not os.environ.get("TCL_LIBRARY"):
        for name in sorted(os.listdir(tcl)):
            full = os.path.join(tcl, name)
            if re.fullmatch(r"tcl\d+\.\d+", name) and os.path.isfile(os.path.join(full, "init.tcl")):
                os.environ["TCL_LIBRARY"] = full
            elif re.fullmatch(r"tk\d+\.\d+", name) and os.path.isfile(os.path.join(full, "tk.tcl")):
                os.environ["TK_LIBRARY"] = full


ELECTRON = False


def run_engine(args):
    """The MailNex app (Electron) starts this as its mail engine and talks to it over 127.0.0.1."""
    global HUB
    store = Store(args.config)
    server = None
    for port in range(args.port, args.port + 40):
        try:
            server = make_server("127.0.0.1", port)
            break
        except OSError:
            continue
    if server is None:
        print("MAILNEX_ERROR no free port near %d" % args.port)
        sys.stdout.flush()
        sys.exit(1)
    HUB = Hub(store, port, os.path.abspath(args.config))
    if store.data.get("lan"):
        HUB.set_lan(True, persist=True)
    HUB.push = PushWatcher(HUB)
    HUB.push.restart()
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def watch_parent():           # the app closes our stdin when it quits (or crashes)
        try:
            while sys.stdin.read(1024):
                pass
        except Exception:
            pass
        os._exit(0)
    if sys.stdin is not None and not sys.stdin.isatty():
        threading.Thread(target=watch_parent, daemon=True).start()
    print("MAILNEX_READY " + json.dumps({"port": port, "code": HUB.code, "version": VERSION,
                                         "config": HUB.config_dir}))
    sys.stdout.flush()
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        pass
    return 0


def main():
    global HUB, DEBUG
    if sys.version_info < (3, 8):
        print("MailNex needs Python 3.8 or newer (you have %s)." % sys.version.split()[0])
        sys.exit(1)
    frozen = getattr(sys, "frozen", False)
    if sys.stdout is None or sys.stderr is None:      # windowed .exe has no console
        try:
            os.makedirs(default_config_dir(), exist_ok=True)
            log = open(os.path.join(default_config_dir(), "nexmail.log"), "a", encoding="utf-8", buffering=1)
        except OSError:
            log = open(os.devnull, "w")
        sys.stdout = sys.stdout or log
        sys.stderr = sys.stderr or log
    try:
        sys.stdout.reconfigure(errors="replace")
    except Exception:
        pass
    windows_setup()

    ap = argparse.ArgumentParser(description="MailNex - your IMAP/POP mailboxes, no Microsoft.")
    ap.add_argument("--port", type=int, default=8025, help="port to listen on (default 8025)")
    ap.add_argument("--lan", action="store_true", help="let phones on the same Wi-Fi connect")
    ap.add_argument("--no-browser", action="store_true", help="don't open the browser automatically")
    ap.add_argument("--new-code", action="store_true", help="make a new access code (signs out all devices)")
    ap.add_argument("--config", default=default_config_dir(), help="folder for settings")
    ap.add_argument("--background", action="store_true", help="start hidden (used when starting with Windows or at login)")
    ap.add_argument("--console", action="store_true", help="no control window; just print the address")
    ap.add_argument("--debug", action="store_true", help="print requests and errors")
    ap.add_argument("--electron", action="store_true", help="run as the engine of the MailNex app (no window)")
    args = ap.parse_args()
    DEBUG = args.debug
    global ELECTRON
    ELECTRON = args.electron
    if args.electron:
        return run_engine(args)

    store = Store(args.config)
    if args.new_code:
        store.data["code"] = new_code()
        store.save()
    global BROWSER_PROFILE
    BROWSER_PROFILE = os.path.join(os.path.abspath(args.config), "browser")

    # Linux desktop: MailNex in its own native window (GTK + WebKit), one copy at a time
    if is_linux_desktop() and not args.console:
        linux_integrate_appimage()
        if run_linux_app(args, store):
            return

    # already running? just open its window
    try:
        with urllib.request.urlopen("http://127.0.0.1:%d/icon.png" % args.port, timeout=2) as r:
            if r.headers.get("Server", "").startswith("MailNex"):
                if not args.background:
                    open_app_window("http://127.0.0.1:%d/?code=%s" % (args.port, store.data["code"]))
                return
    except Exception:
        pass

    server, port = None, args.port
    for port in range(args.port, args.port + 15):
        try:
            server = make_server("127.0.0.1", port)
            break
        except OSError:
            continue
    if server is None:
        print("Couldn't find a free port near %d. Try: nexmail --port 9025" % args.port)
        sys.exit(1)

    HUB = Hub(store, port, os.path.abspath(args.config))
    if args.lan or store.data.get("lan"):
        HUB.set_lan(True, persist=args.lan or store.data.get("lan"))
    HUB.push = PushWatcher(HUB)
    HUB.push.restart()

    local = "http://127.0.0.1:%d/" % port
    line = "=" * 62
    print(line)
    print("  MailNex %s is running - keep this window open." % VERSION)
    print(line)
    print("  On this computer : %s" % local)
    if HUB.lan_url:
        print("  On your phone    : %s   (same Wi-Fi)" % HUB.lan_url)
    elif HUB.lan_error:
        print("  Phone access     : %s" % HUB.lan_error)
    print("  Access code      : %s" % show_code(HUB.code))
    print("  Settings folder  : %s" % HUB.config_dir)
    print("  Stop             : press Ctrl+C or close this window")
    print(line)
    if HUB.lan_url and os.name == "nt":
        print("  If Windows asks about the firewall, allow access on Private networks.")
    sys.stdout.flush()

    use_window = (frozen or os.name == "nt" or is_linux_desktop()) and not args.console
    if use_window:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            shown = run_control_window(local + "?code=" + HUB.code, start_hidden=args.background or args.no_browser)
        except Exception:
            traceback.print_exc()
            shown = False
        if not shown:          # no control window possible: keep running quietly
            if not (args.background or args.no_browser):
                open_app_window(local + "?code=" + HUB.code)
            try:
                threading.Event().wait()
            except KeyboardInterrupt:
                pass
    else:
        if not args.no_browser and not args.background:
            threading.Timer(0.6, lambda: open_app_window(local + "?code=" + HUB.code)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nStopping MailNex...")
    try:
        if use_window:
            server.shutdown()
    finally:
        server.server_close()
        for s in list(HUB.sessions.values()):
            try:
                s.close()
            except Exception:
                pass


if __name__ == "__main__":
    main()

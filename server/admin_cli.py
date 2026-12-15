"""Owner accounts and database upkeep, run on the server:

    sudo returngifts-admin create-admin      # first owner login
    sudo returngifts-admin reset-password    # forgot the password
    sudo returngifts-admin list-admins
    sudo returngifts-admin migrate           # run by deploy.sh
"""
import argparse
import getpass
import os
import sys

from werkzeug.security import generate_password_hash

import db

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.abspath(os.environ.get("GIFT_DATA_DIR", os.path.join(HERE, "data")))
DB_PATH = os.path.join(DATA_DIR, "shop.db")


def ask_password(args):
    if args.password_stdin:
        pw = sys.stdin.readline().rstrip("\n")
    else:
        pw = getpass.getpass("New password (min 8 characters): ")
        if getpass.getpass("Type it again: ") != pw:
            sys.exit("The two passwords don't match. Nothing was changed.")
    if len(pw) < 8:
        sys.exit("Password must be at least 8 characters. Nothing was changed.")
    return pw


def main():
    ap = argparse.ArgumentParser(description="Return gift shop admin tools")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("create-admin", "reset-password"):
        p = sub.add_parser(name)
        p.add_argument("username", nargs="?", help="login name (default: owner)")
        p.add_argument("--password-stdin", action="store_true", help="read the password from standard input")
    sub.add_parser("list-admins")
    sub.add_parser("migrate")
    args = ap.parse_args()

    os.makedirs(DATA_DIR, exist_ok=True)
    conn = db.connect(DB_PATH)
    db.migrate(conn)

    if args.cmd == "migrate":
        print("Database is up to date (version %d)." % conn.execute("PRAGMA user_version").fetchone()[0])
        return
    if args.cmd == "list-admins":
        rows = conn.execute("SELECT username FROM admins ORDER BY id").fetchall()
        print("\n".join(r["username"] for r in rows) or "No admin logins yet. Create one with: create-admin")
        return

    username = (args.username or input("Username [owner]: ").strip() or "owner").lower()
    exists = conn.execute("SELECT 1 FROM admins WHERE username=?", (username,)).fetchone()
    if args.cmd == "create-admin" and exists:
        sys.exit(f"'{username}' already exists. Use reset-password to change its password.")
    if args.cmd == "reset-password" and not exists:
        sys.exit(f"No login called '{username}'. Existing logins: " +
                 (", ".join(r["username"] for r in conn.execute("SELECT username FROM admins")) or "none"))
    pw_hash = generate_password_hash(ask_password(args))
    if exists:
        conn.execute("UPDATE admins SET pw_hash=? WHERE username=?", (pw_hash, username))
        conn.execute("DELETE FROM throttle WHERE key LIKE 'login:%'")
        print(f"Password changed for '{username}'.")
    else:
        conn.execute("INSERT INTO admins (username, pw_hash, created_at) VALUES (?,?,?)", (username, pw_hash, db.now()))
        print(f"Admin login '{username}' created. Log in at http://YOUR-SERVER/admin/")


if __name__ == "__main__":
    main()

"""Forgot your app password? Run on the computer:  npm run auth:reset
This turns the app login OFF (your journal data is not touched). Then create a new login in Settings."""
import sqlite3

from .config import db_path

if __name__ == "__main__":
    path = db_path()
    if not path.exists():
        print("No database found yet, so there is no login to reset.")
    else:
        con = sqlite3.connect(path)
        n = con.execute("DELETE FROM app_settings WHERE key IN ('auth.username','auth.hash')").rowcount
        con.commit()
        con.close()
        print("Login turned OFF. You can open the app normally now." if n else "No login was set.")

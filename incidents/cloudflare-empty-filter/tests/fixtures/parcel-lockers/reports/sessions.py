import json
import os
import urllib.request

import psycopg


def active_ids():
    with urllib.request.urlopen(os.environ["SESSIONS_API"] + "/active") as res:
        return json.load(res).get("ids", [])


def main():
    active = active_ids()
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        conn.execute("DELETE FROM sessions WHERE NOT (id = ANY(%s))", (active,))


if __name__ == "__main__":
    main()

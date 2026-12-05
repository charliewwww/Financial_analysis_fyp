import sqlite3
import sys

DB = r"C:\Users\User\Financial_analysis_fyp\backend\dev.db"
SINCE = "2026-11-27 15:01"
TICKERS = ("AAPL", "MS", "MSFT")

con = sqlite3.connect(DB)
tables = [r[0] for r in con.execute("select name from sqlite_master where type='table'")]
run_tables = []
for table in tables:
    cols = [c[1] for c in con.execute(f"pragma table_info({table})")]
    if "ticker" in cols and "status" in cols and "created_at" in cols:
        run_tables.append((table, cols))
        print(table, cols)

if "--delete" not in sys.argv:
    for table, cols in run_tables:
        rows = con.execute(
            f"select ticker, status, created_at from {table} "
            f"where replace(created_at, 'T', ' ') >= ? and ticker in (?, ?, ?)",
            (SINCE, *TICKERS),
        ).fetchall()
        print(table, len(rows), rows[:3])
    sys.exit(0)

for table, cols in run_tables:
    cur = con.execute(
        f"delete from {table} where replace(created_at, 'T', ' ') >= ? and ticker in (?, ?, ?)",
        (SINCE, *TICKERS),
    )
    print("deleted", table, cur.rowcount)
con.commit()

import sqlite3

db = sqlite3.connect("db.sqlite")
cursor = db.cursor()
with open("schema.sql") as f:
    cursor.executescript(f.read())
db.commit()
db.close()

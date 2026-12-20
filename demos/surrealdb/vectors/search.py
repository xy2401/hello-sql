"""Run exact SurrealQL cosine search through the SQL endpoint of a private server."""
from base64 import b64encode
import json
from movie_probe import batches, measure, movies, request


def sql(statement):
    headers = {
        "surreal-ns": "demo", "surreal-db": "course", "Accept": "application/json",
        "Content-Type": "text/plain",
        "Authorization": "Basic " + b64encode(b"demo:temporary").decode(),
    }
    results = request("POST", "http://db:8000/sql", statement.encode(), headers)
    for result in results:
        if result["status"] != "OK":
            raise RuntimeError(str(result["result"])[:400])
    return results[-1]["result"]


rows = movies()
sql("DEFINE TABLE movies SCHEMALESS;")
for batch in batches(rows, 32):
    docs = [dict(film=r.film, year=r.year, embedding=r.vector) for r in batch]
    sql("INSERT INTO movies " + json.dumps(docs) + " RETURN NONE;")


def search(query, minimum):
    where = f"film != {query.film}"
    if minimum:
        where += f" AND year >= {minimum}"
    hits = sql(f"""
        LET $q = {json.dumps(query.vector)};
        SELECT film, year, vector::similarity::cosine(embedding, $q) AS similarity
        FROM movies WHERE {where} ORDER BY similarity DESC, film ASC LIMIT 24;
    """)
    return [(h["film"], h["year"], (1 + h["similarity"]) / 2) for h in hits]


count = sql("SELECT count() AS n FROM movies GROUP ALL;")[0]["n"]
measure(rows, count, {"cosine": search})

"""Valkey Search with unquantized float32 movie embeddings."""
from movie_probe import measure, movies
from resp_search import SearchClient

rows = movies()
db = SearchClient()
try:
    count = db.load(rows)
    # The bundled Valkey Search module orders KNN hits by distance directly.
    measure(rows, count, {
        "flat": lambda q, y: db.search("flat", q, y),
        "hnsw": lambda q, y: db.search("hnsw", q, y, " EF_RUNTIME 64"),
    })
finally:
    db.close()

"""Valkey Search on one private server. Use full float32 inputs without quantization."""
from movie_probe import measure, movies
from resp_search import SearchClient


# Start each backfill only after HSET has finished, and wait for it before
# scheduling the next index. No measured query races an index build.
def indexes(db):
    for method in ("FLAT", "HNSW"):
        options = ["TYPE", "FLOAT32", "DIM", 2048, "DISTANCE_METRIC", "COSINE"]
        if method == "HNSW":
            options += ["M", 16, "EF_CONSTRUCTION", 100]
        db.call("FT.CREATE", method.lower(), "ON", "HASH", "PREFIX", 1, "movie:",
                "SCHEMA", "film", "NUMERIC", "year", "NUMERIC",
                "v", "VECTOR", method, len(options), *options)
        yield method.lower()


rows = movies()
db = SearchClient()
try:
    count = db.load(rows, indexes(db))
    measure(rows, count, {
        "flat": lambda q, y: db.search("flat", q, y),
        "hnsw": lambda q, y: db.search("hnsw", q, y, " EF_RUNTIME 64"),
    })
finally:
    db.close()

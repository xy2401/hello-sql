"""Valkey Search on one private server. Use full float32 inputs without quantization."""
from movie_probe import measure, movies
from resp_search import SearchClient

rows = movies()
db = SearchClient()
try:
    for method in ("FLAT", "HNSW"):
        options = ["TYPE", "FLOAT32", "DIM", 2048, "DISTANCE_METRIC", "COSINE"]
        if method == "HNSW":
            options += ["M", 16, "EF_CONSTRUCTION", 100]
        db.call("FT.CREATE", method.lower(), "ON", "HASH", "PREFIX", 1, "movie:",
                "SCHEMA", "film", "NUMERIC", "year", "NUMERIC",
                "v", "VECTOR", method, len(options), *options)

    count = db.load(rows, ["flat", "hnsw"])
    measure(rows, count, {
        "flat": lambda q, y: db.search("flat", q, y),
        "hnsw": lambda q, y: db.search("hnsw", q, y, " EF_RUNTIME 64"),
    })
finally:
    db.close()

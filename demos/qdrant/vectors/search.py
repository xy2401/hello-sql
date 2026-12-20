"""Exact scan and indexed search over the same payload-filtered collection."""
import time
from movie_probe import batches, measure, movies, request

base = "http://db:6333/collections/movies"


def call(method, path, body=None):
    result = request(method, base + path, body)
    if result["status"] != "ok":
        raise RuntimeError(result)
    return result["result"]


rows = movies()
call("PUT", "", {
    "vectors": {"size": 2048, "distance": "Cosine"},
    "hnsw_config": {"m": 16, "ef_construct": 100, "full_scan_threshold": 10},
    "optimizers_config": {"indexing_threshold": 256, "default_segment_number": 1},
})
for field in ("film", "year"):
    call("PUT", "/index?wait=true", {"field_name": field, "field_schema": "integer"})
for batch in batches(rows):
    points = [{"id": r.row, "vector": r.vector, "payload": {"film": r.film, "year": r.year}}
              for r in batch]
    call("PUT", "/points?wait=true", {"points": points})

deadline = time.monotonic() + 90
while True:
    state = call("GET", "")
    if state["status"] == "green" and state["indexed_vectors_count"] > 0:
        break
    if time.monotonic() > deadline:
        raise RuntimeError("No indexed segment became ready")
    time.sleep(1)


def search(query, minimum, exact):
    where = {"must_not": [{"key": "film", "match": {"value": query.film}}]}
    if minimum:
        where["must"] = [{"key": "year", "range": {"gte": minimum}}]
    body = {"query": query.vector, "limit": 24, "with_payload": True, "filter": where,
            "params": {"exact": exact, "hnsw_ef": 48}}
    hits = call("POST", "/points/query", body)["points"]
    return [(h["payload"]["film"], h["payload"]["year"], (1 + h["score"]) / 2)
            for h in hits]


count = call("POST", "/points/count", {"exact": True})["count"]
measure(rows, count, {
    "exact": lambda q, y: search(q, y, True),
    "hnsw": lambda q, y: search(q, y, False),
}, indexed=state["indexed_vectors_count"])

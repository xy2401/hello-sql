"""Common HTTP index setup for the Elasticsearch and OpenSearch recipes."""
import json
from movie_probe import batches, measure, movies, request

INDEX = "http://db:9200/movies"


def run(field, settings, exact, ann):
    rows = movies()
    request("PUT", INDEX, {
        "settings": {"number_of_shards": 1, "number_of_replicas": 0,
                     "refresh_interval": "-1", **settings},
        "mappings": {"properties": {"film": {"type": "integer"}, "year": {"type": "integer"},
                                    "embedding": field}},
    })
    for batch in batches(rows):
        lines = []
        for row in batch:
            lines.append(json.dumps({"index": {"_id": str(row.row)}}))
            lines.append(json.dumps({"film": row.film, "year": row.year, "embedding": row.vector},
                                    allow_nan=False, separators=(",", ":")))
        response = request("POST", INDEX + "/_bulk", ("\n".join(lines) + "\n").encode(),
                           {"Content-Type": "application/x-ndjson"})
        if response["errors"]:
            raise RuntimeError(next(item["index"]["error"] for item in response["items"]
                                    if "error" in item["index"]))
    for path in ("/_refresh", "/_forcemerge?max_num_segments=1", "/_refresh"):
        if request("POST", INDEX + path, timeout=90)["_shards"]["failed"]:
            raise RuntimeError(f"Shard failure during {path}")
    count = request("GET", INDEX + "/_count")["count"]

    def search(build, query, minimum):
        scope = {"bool": {"filter": [{"range": {"year": {"gte": minimum}}}],
                          "must_not": [{"term": {"film": query.film}}]}}
        clause, divisor = build(query.vector, scope)
        result = request("POST", INDEX + "/_search?request_cache=false", {
            "size": 24, "_source": ["film", "year"], "query": clause,
        })
        if result["timed_out"] or result["_shards"]["failed"]:
            raise RuntimeError("Incomplete movie search")
        return [(hit["_source"]["film"], hit["_source"]["year"], hit["_score"] / divisor)
                for hit in result["hits"]["hits"]]

    measure(rows, count, {
        "exact": lambda q, y: search(exact, q, y),
        "hnsw": lambda q, y: search(ann, q, y),
    })

import json
import urllib.request

def request(method, path, body=None):
    payload = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + path, data=payload, method=method,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as response:
        result = json.load(response)
    if result["status"] != "ok":
        raise RuntimeError(result)
    return result["result"]


BASE = "http://db:6333/collections/course_vectors"
request("PUT", "", {"vectors": {"size": 2, "distance": "Cosine"}})
request("PUT", "/index?wait=true", {"field_name": "kind", "field_schema": "keyword"})
points = [
    {"id": 1, "vector": [1, 0], "payload": {"kind": "book"}},
    {"id": 2, "vector": [0.8, 0.6], "payload": {"kind": "video"}},
    {"id": 3, "vector": [0, 1], "payload": {"kind": "book"}},
]
request("PUT", "/points?wait=true", {"points": points})
books = {"must": [{"key": "kind", "match": {"value": "book"}}]}
query = {"query": [1, 0], "limit": 2, "with_payload": True, "params": {"exact": True}}
for name, params in [("all", query), ("books", dict(query, filter=books))]:
    hits = request("POST", "/points/query", params)["points"]
    print(name, [(hit["id"], round(hit["score"], 3), hit["payload"]["kind"]) for hit in hits])
request("POST", "/points/payload?wait=true", {"payload": {"kind": "book"}, "points": [2]})
count = request("POST", "/points/count", {"exact": True, "filter": books})
print("books after update", count["count"])

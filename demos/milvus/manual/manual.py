import json
import urllib.request

def request(method, path, body=None):
    payload = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + path, data=payload, method=method,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as response:
        result = json.load(response)
    if result["code"] != 0:
        raise RuntimeError(result)
    return result["data"]


BASE = "http://db:19530/v2/vectordb/"
collection = {"collectionName": "course_vectors"}
schema = {
    "autoId": False,
    "enableDynamicField": False,
    "fields": [
        {"fieldName": "id", "dataType": "Int64", "isPrimary": True},
        {"fieldName": "kind", "dataType": "VarChar", "elementTypeParams": {"max_length": "16"}},
        {"fieldName": "embedding", "dataType": "FloatVector", "elementTypeParams": {"dim": "2"}},
    ],
}
indexes = [{"fieldName": "embedding", "indexName": "cosine", "metricType": "COSINE",
            "params": {"index_type": "FLAT"}}]
request("POST", "collections/create", dict(collection, schema=schema, indexParams=indexes))
request("POST", "collections/load", collection)
rows = [
    {"id": 1, "embedding": [1.0, 0.0], "kind": "book"},
    {"id": 2, "embedding": [0.8, 0.6], "kind": "video"},
    {"id": 3, "embedding": [0.0, 1.0], "kind": "book"},
]
request("POST", "entities/insert", dict(collection, data=rows))
for name, condition in [("all", ""), ("books", 'kind == "book"')]:
    params = dict(collection, annsField="embedding", data=[[1.0, 0.0]], filter=condition,
                  limit=2, outputFields=["kind"], consistencyLevel="Strong")
    hits = request("POST", "entities/search", params)
    print(name, [(int(h["id"]), round(float(h["distance"]), 3), h["kind"]) for h in hits])
request("POST", "entities/upsert", dict(collection, data=[dict(rows[1], kind="book")]))
result = request("POST", "entities/get", dict(collection, id=[2], outputFields=["kind"], consistencyLevel="Strong"))
print("updated", int(result[0]["id"]), result[0]["kind"])

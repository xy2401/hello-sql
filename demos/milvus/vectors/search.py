"""FLAT with strong consistency. Scalar filtering precedes nearest-neighbor search."""
from movie_probe import batches, measure, movies, request


def call(path, **args):
    data = request("POST", "http://db:19530/v2/vectordb/" + path,
                   dict(collectionName="movie_vectors", **args))
    if data["code"] != 0:
        raise RuntimeError(data)
    return data["data"]


rows = movies()
schema = {"autoId": False, "enableDynamicField": False, "fields": [
    {"fieldName": "id", "dataType": "Int64", "isPrimary": True},
    {"fieldName": "film", "dataType": "Int64"},
    {"fieldName": "year", "dataType": "Int64"},
    {"fieldName": "embedding", "dataType": "FloatVector", "elementTypeParams": {"dim": "2048"}},
]}
indexes = [{"fieldName": "embedding", "indexName": "cosine", "metricType": "COSINE",
            "params": {"index_type": "FLAT"}}]
call("collections/create", schema=schema, indexParams=indexes)
call("collections/load")
for batch in batches(rows):
    call("entities/insert", data=[dict(id=r.row, film=r.film, year=r.year, embedding=r.vector)
                                  for r in batch])


def search(query, minimum):
    condition = f"film != {query.film}"
    if minimum:
        condition += f" and year >= {minimum}"
    hits = call("entities/search", annsField="embedding", data=[query.vector],
                filter=condition, limit=24, outputFields=["film", "year"],
                consistencyLevel="Strong")
    return [(int(h["film"]), int(h["year"]), (1 + h["distance"]) / 2) for h in hits]


count = call("entities/query", filter="", outputFields=["count(*)"], consistencyLevel="Strong")
measure(rows, int(count[0]["count(*)"]), {"flat": search})

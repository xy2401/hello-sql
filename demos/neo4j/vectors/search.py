"""Compare Cypher cosine scores and post-filtered vector index candidates."""
from movie_probe import batches, measure, movies, request


def cypher(statement, **params):
    response = request("POST", "http://db:7474/db/neo4j/tx/commit", {
        "statements": [{"statement": statement, "parameters": params}]
    }, timeout=75)
    if response["errors"]:
        raise RuntimeError(str(response["errors"])[:600])
    return [entry["row"] for entry in response["results"][0]["data"]]


rows = movies()
for batch in batches(rows):
    cypher("""UNWIND $batch AS doc
              CREATE (:Movie {id:doc.id, film:doc.film, year:doc.year, embedding:doc.v})""",
           batch=[{"id": r.row, "film": r.film, "year": r.year, "v": r.vector} for r in batch])
count = cypher("MATCH (m:Movie) RETURN count(m)")[0][0]
cypher("""CREATE VECTOR INDEX neighbors FOR (m:Movie) ON (m.embedding)
          OPTIONS {indexConfig: {`vector.dimensions`:2048, `vector.similarity_function`:'cosine',
                                 `vector.quantization.enabled`:false}}""")
cypher("CALL db.awaitIndex('neighbors', 60)")
exact = """MATCH (m:Movie) WHERE m.year >= $minimum AND m.film <> $seed
           RETURN m.film, m.year, max(vector.similarity.cosine(m.embedding, $q)) AS score
           ORDER BY score DESC, m.film LIMIT 5"""
# This version filters the retrieved candidates. Keep that difference visible.
ann = """CALL db.index.vector.queryNodes('neighbors', 120, $q) YIELD node AS m, score
         WHERE m.year >= $minimum AND m.film <> $seed
         RETURN m.film, m.year, max(score) AS best
         ORDER BY best DESC, m.film LIMIT 5"""
measure(rows, count, {
    "cosine": lambda q, y: cypher(exact, q=q.vector, minimum=y, seed=q.film),
    "hnsw": lambda q, y: cypher(ann, q=q.vector, minimum=y, seed=q.film),
})

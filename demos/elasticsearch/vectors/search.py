"""One shard with full-precision HNSW, explicit cosine scoring and prefilters."""
from search_http import run


def exact(vector, scope):
    # Painless requires nonnegative scores. Undo the 1 + cosine shift by halving.
    return {"script_score": {"query": scope, "script": {
        "source": "cosineSimilarity(params.q, 'embedding') + 1.0", "params": {"q": vector},
    }}}, 2


def ann(vector, scope):
    return {"knn": {"field": "embedding", "query_vector": vector, "k": 24,
                    "num_candidates": 120, "filter": scope}}, 1


run({"type": "dense_vector", "dims": 2048, "element_type": "float", "similarity": "cosine",
     "index": True, "index_options": {"type": "hnsw", "m": 16, "ef_construction": 100}},
    {}, exact, ann)

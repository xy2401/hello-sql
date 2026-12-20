"""OpenSearch k-NN scoring script and Faiss HNSW with the same cosine space."""
from search_http import run


def exact(vector, scope):
    return {"script_score": {"query": scope, "script": {
        "source": "knn_score", "lang": "knn", "params": {
            "field": "embedding", "query_value": vector, "space_type": "cosinesimil",
        },
    }}}, 1


def ann(vector, scope):
    return {"knn": {"embedding": {"vector": vector, "k": 24, "filter": scope,
                                  "method_parameters": {"ef_search": 120}}}}, 1


run({"type": "knn_vector", "dimension": 2048, "data_type": "float",
     "method": {"name": "hnsw", "engine": "faiss", "space_type": "cosinesimil",
                "parameters": {"m": 16, "ef_construction": 100}}},
    {"index.knn": True}, exact, ann)

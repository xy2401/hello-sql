"""Cassandra 5.0. The shipped cqlsh bootstrap sets up its bundled driver."""
import runpy
import time
from movie_probe import measure, movies

runpy.run_path("/opt/cassandra/bin/cqlsh.py", run_name="driver_bootstrap")
from cassandra.cluster import Cluster
from cassandra.concurrent import execute_concurrent_with_args

rows = movies()
cluster = Cluster(["127.0.0.1"], protocol_version=5)
try:
    session = cluster.connect()
    session.default_timeout = 45
    session.execute("CREATE KEYSPACE cinema WITH replication = "
                    "{'class':'SimpleStrategy','replication_factor':1}")
    session.set_keyspace("cinema")
    session.execute("""CREATE TABLE movies (
        doc_id int PRIMARY KEY, film int, released int, embedding vector<float,2048>
    )""")
    insert = session.prepare("INSERT INTO movies (doc_id, film, released, embedding) VALUES (?,?,?,?)")
    execute_concurrent_with_args(session, insert,
        [(r.row, r.film, r.year, r.vector) for r in rows], concurrency=16, raise_on_first_error=True)
    count = session.execute("SELECT count(*) AS n FROM movies").one().n
    session.execute("CREATE INDEX by_year ON movies(released) USING 'sai'")
    session.execute("""CREATE INDEX by_vector ON movies(embedding) USING 'sai'
        WITH OPTIONS = {'similarity_function':'COSINE'}""")
    deadline = time.monotonic() + 65
    while True:
        indexes = session.execute("SELECT index_name, is_queryable FROM system_views.sai_column_indexes "
                                  "WHERE keyspace_name = 'cinema'")
        if {row.index_name for row in indexes if row.is_queryable} == {"by_year", "by_vector"}:
            break
        if time.monotonic() > deadline:
            raise TimeoutError("SAI indexes are not queryable")
        time.sleep(0.5)

    # All coordinates are scored by Cassandra. Remove the seed before taking
    # the best score for each film. ANN selects candidate documents first.
    base = """SELECT film, released, similarity_cosine(embedding, ?) AS score
              FROM movies WHERE released >= ?"""
    full = session.prepare(base)
    ann = session.prepare(base + " ORDER BY embedding ANN OF ? LIMIT 24")

    def search(query, minimum, approximate):
        args = (query.vector, minimum)
        hits = session.execute(ann, args + (query.vector,)) if approximate else session.execute(full, args)
        return [(r.film, r.released, r.score) for r in hits if r.film != query.film]

    measure(rows, count, {
        "cosine": lambda q, y: search(q, y, False),
        "sai": lambda q, y: search(q, y, True),
    })
finally:
    cluster.shutdown()

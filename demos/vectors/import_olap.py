"""The bundled single-node BE accepts Stream Load directly on its internal port."""
from base64 import b64encode
import http.client
import json
import subprocess

subprocess.run(["mysql", "-h127.0.0.1", "-P9030", "-uroot"], input=b"""
CREATE DATABASE course;
USE course;
CREATE TABLE movies (
  doc_id INT NOT NULL,
  film INT NOT NULL,
  released INT NOT NULL,
  embedding ARRAY<FLOAT> NOT NULL
)
DUPLICATE KEY(doc_id)
DISTRIBUTED BY HASH(doc_id) BUCKETS 1
PROPERTIES ("replication_num"="1");
""", check=True)

headers = {
    "Authorization": "Basic " + b64encode(b"root:").decode(),
    "format": "json", "strip_outer_array": "true", "max_filter_ratio": "0",
    "Content-Type": "application/json",
}


def load(chunk):
    conn = http.client.HTTPConnection("127.0.0.1", 8040, timeout=45)
    try:
        conn.request("PUT", "/api/course/movies/_stream_load",
                     body=b"[" + b",".join(chunk) + b"]", headers=headers)
        response = conn.getresponse()
        data = json.load(response)
        if data.get("Status") != "Success" or int(data["NumberLoadedRows"]) != len(chunk):
            raise RuntimeError(data)
    finally:
        conn.close()


batch = []
with open("/dataset/movies.psv", "rb") as table:
    for line in table:
        doc, film, year, vector = line.rstrip().split(b"|")
        batch.append(b'{"doc_id":%s,"film":%s,"released":%s,"embedding":%s}' %
                     (doc, film, year, vector))
        if len(batch) == 256:
            load(batch)
            batch.clear()
if batch:
    load(batch)

"""Small RESP2 client for the Redis and Valkey movie recipes."""
import socket
import struct
import time

from movie_probe import batches


class SearchClient:
    def __init__(self):
        self.connection = socket.create_connection(("db", 6379), timeout=30)
        self.stream = self.connection.makefile("rb")

    def close(self):
        self.stream.close()
        self.connection.close()

    def reply(self):
        marker = self.stream.read(1)
        line = self.stream.readline()
        if not line.endswith(b"\r\n"):
            raise RuntimeError("Incomplete RESP reply")
        data = line[:-2]
        if marker == b"-":
            raise RuntimeError(data.decode(errors="replace"))
        if marker == b"+":
            return data
        if marker == b":":
            return int(data)
        length = int(data)
        if length == -1:
            return None
        if marker == b"$":
            value = self.stream.read(length)
            if len(value) != length or self.stream.read(2) != b"\r\n":
                raise RuntimeError("Truncated bulk string")
            return value
        if marker == b"*":
            return [self.reply() for _ in range(length)]
        raise RuntimeError("Unexpected RESP reply")

    def send(self, *args):
        message = [b"*%d\r\n" % len(args)]
        for arg in args:
            value = arg if isinstance(arg, bytes) else str(arg).encode()
            message.extend((b"$%d\r\n" % len(value), value, b"\r\n"))
        self.connection.sendall(b"".join(message))

    def call(self, *args):
        self.send(*args)
        return self.reply()

    def load(self, rows):
        for batch in batches(rows):
            for row in batch:
                self.send("HSET", f"movie:{row.row}", "film", row.film, "year", row.year,
                          "v", struct.pack("<2048f", *row.vector))
            for _ in batch:
                if self.reply() != 3:
                    raise ValueError("Expected a new hash with three fields")
        # Backfill one index at a time on a complete, stable set of hashes.
        for method in ("FLAT", "HNSW"):
            options = ["TYPE", "FLOAT32", "DIM", 2048, "DISTANCE_METRIC", "COSINE"]
            if method == "HNSW":
                options += ["M", 16, "EF_CONSTRUCTION", 100]
            self.call("FT.CREATE", method.lower(), "ON", "HASH", "PREFIX", 1, "movie:",
                      "SCHEMA", "film", "NUMERIC", "year", "NUMERIC",
                      "v", "VECTOR", method, len(options), *options)
            index = method.lower()
            deadline = time.monotonic() + 90
            while True:
                values = self.call("FT.INFO", index)
                info = dict(zip(values[::2], values[1::2]))
                if int(info[b"num_docs"]) == len(rows) and int(info.get(b"indexing", 0)) == 0:
                    break
                if time.monotonic() >= deadline:
                    raise TimeoutError(f"{index}: indexed {info.get(b'num_docs')}")
                time.sleep(0.25)
        return self.call("DBSIZE")

    def search(self, index, query, minimum, options="", *, order=()):
        condition = f"(@year:[{minimum} +inf] -@film:[{query.film} {query.film}])"
        expr = condition + f"=>[KNN 24 @v $q{options} AS dist]"
        hits = self.call("FT.SEARCH", index, expr,
                         "PARAMS", 2, "q", struct.pack("<2048f", *query.vector),
                         *order, "RETURN", 3, "film", "year", "dist",
                         "LIMIT", 0, 24, "DIALECT", 2)
        result = []
        for values in hits[2::2]:
            fields = dict(zip(values[::2], values[1::2]))
            result.append((int(fields[b"film"]), int(fields[b"year"]),
                           1 - float(fields[b"dist"]) / 2))
        return result

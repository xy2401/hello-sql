#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>
#include <rocksdb/db.h>
#include <rocksdb/version.h>
#include <rocksdb/write_batch.h>

void check(const rocksdb::Status& status) {
  if (!status.ok()) throw std::runtime_error(status.ToString());
}

int main(int argc, char** argv) {
  if (argc == 2 && std::string(argv[1]) == "--version") {
    std::cout << "RocksDB " << rocksdb::GetRocksVersionAsString() << '\n';
    return 0;
  }
  rocksdb::Options options;
  options.create_if_missing = true;
  options.error_if_exists = true;
  rocksdb::DB* handle = nullptr;
  check(rocksdb::DB::Open(options, "/tmp/events-db", &handle));
  std::unique_ptr<rocksdb::DB> db(handle);
  rocksdb::WriteOptions sync;
  sync.sync = true;
  check(db->Put(sync, "evt:07:001", "paid"));
  auto append = [&](const std::string& key, const std::string& state) {
    rocksdb::WriteBatch batch;
    check(batch.Put(key, state));
    check(batch.Put("latest:07", key));
    check(db->Write(sync, &batch));
  };
  append("evt:07:002", "shipped");
  rocksdb::ReadOptions before;
  before.snapshot = db->GetSnapshot();
  if (!before.snapshot) throw std::runtime_error("Snapshot unavailable");
  append("evt:07:003", "delivered");
  std::string key, state;
  check(db->Get(before, "latest:07", &key));
  db->ReleaseSnapshot(before.snapshot);
  std::cout << "snapshot " << key << '\n';
  rocksdb::ReadOptions now;
  check(db->Get(now, "latest:07", &key));
  check(db->Get(now, key, &state));
  std::cout << "current " << key << " " << state << '\n';
  std::unique_ptr<rocksdb::Iterator> it(db->NewIterator(now));
  int events = 0, total = 0;
  for (it->SeekToFirst(); it->Valid(); it->Next()) {
    if (it->key().starts_with("evt:07:")) {
      std::cout << it->key().ToString() << " " << it->value().ToString() << '\n';
      ++events;
    }
    ++total;
  }
  check(it->status());
  std::cout << "events " << events << " keys " << total << '\n';
}

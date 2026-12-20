import java.io.File;
import java.util.Map;
import org.iq80.leveldb.*;
import static org.fusesource.leveldbjni.JniDBFactory.*;

class Reading {
  public static void main(String[] args) throws Exception {
    if (args.length == 1 && args[0].equals("--version")) {
      System.out.println("LevelDB JNI " + VERSION);
      return;
    }
    File directory = new File("/tmp/reading-db");
    Options options = new Options().createIfMissing(true).errorIfExists(true);
    WriteOptions sync = new WriteOptions().sync(true);
    try (DB db = factory.open(directory, options)) {
      System.out.println("provider " + db.getClass().getName());
      db.put(bytes("user:01:001"), bytes("SQL"), sync);
      try (WriteBatch batch = db.createWriteBatch()) {
        batch.put(bytes("user:01:002"), bytes("JOIN"));
        batch.put(bytes("user:01:010"), bytes("CTE"));
        batch.put(bytes("user:02:003"), bytes("JSON"));
        batch.delete(bytes("user:01:001"));
        db.write(batch, sync);
      }
      int count = 0;
      try (DBIterator it = db.iterator()) {
        String prefix = "user:01:";
        for (it.seek(bytes(prefix)); it.hasNext();) {
          Map.Entry<byte[], byte[]> row = it.next();
          String key = asString(row.getKey());
          if (!key.startsWith(prefix)) break;
          System.out.println(key + " " + asString(row.getValue()));
          count++;
        }
      }
      System.out.println("count " + count);
    }
    options.createIfMissing(false).errorIfExists(false);
    try (DB db = factory.open(directory, options)) {
      System.out.println("reopened " + asString(db.get(bytes("user:01:002"))));
      System.out.println("removed " + (db.get(bytes("user:01:001")) == null));
      System.out.println("other " + asString(db.get(bytes("user:02:003"))));
    }
  }
}

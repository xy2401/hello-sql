// 在 Dedicated Web Worker 中获取 OPFS FileSystemSyncAccessHandle 同步写入、刷盘、校验并清理页文件
async function query() {
  const workerSource = `
    self.onmessage = async () => {
      const t0 = performance.now();
      const root = await navigator.storage.getDirectory();
      const fileHandle = await root.getFileHandle('opfs-wal-demo.bin', { create: true });
      const access = await fileHandle.createSyncAccessHandle();
      try {
        access.truncate(0);
        const payload = JSON.stringify({ magic: 'OPFS_WAL_V1', page_no: 1, checksum: 'a94f2c', rows: 4 });
        const encoded = new TextEncoder().encode(payload);
        const writtenBytes = access.write(encoded, { at: 0 });
        access.flush();
        const fileSize = access.getSize();
        const readBuf = new Uint8Array(fileSize);
        access.read(readBuf, { at: 0 });
        const decoded = JSON.parse(new TextDecoder().decode(readBuf));
        access.close();
        await root.removeEntry('opfs-wal-demo.bin');
        self.postMessage({
          ok: true,
          worker_sync_io_ms: Number((performance.now() - t0).toFixed(3)),
          written_bytes: writtenBytes,
          persisted_size: fileSize,
          roundtrip_header: decoded,
        });
      } catch (err) {
        try { access.close(); } catch {}
        self.postMessage({ ok: false, error: String(err) });
      }
    };
  `;

  const blobUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  try {
    const workerResult = await new Promise((resolve, reject) => {
      const worker = new Worker(blobUrl);
      worker.onmessage = e => { worker.terminate(); resolve(e.data); };
      worker.onerror = e => { worker.terminate(); reject(new Error(e.message)); };
      worker.postMessage('run');
    });
    const estimate = await navigator.storage.estimate();
    return [{
      secure_context: window.isSecureContext,
      opfs_sync_handle_ok: workerResult.ok,
      written_bytes: workerResult.written_bytes,
      worker_sync_io_ms: workerResult.worker_sync_io_ms,
      roundtrip_magic: workerResult.roundtrip_header?.magic,
      origin_quota_available: typeof estimate.quota === 'number' && estimate.quota > 0,
    }];
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

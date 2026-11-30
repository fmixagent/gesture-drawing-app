// Local files dropped on the web version have no persistent path or URL, so their content
// is kept in IndexedDB and the board JSON only stores a 'blobId' reference to it.

const DB_NAME = 'reference-board-app';
const DB_VERSION = 1;
const STORE_NAME = 'boardImages';

let dbPromise: Promise<IDBDatabase> | null = null;

const openDb = (): Promise<IDBDatabase> => {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
};

const runRequest = async <T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = operation(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const saveImage = async (blobId: string, file: Blob): Promise<void> => {
  await runRequest('readwrite', (store) => store.put(file, blobId));
};

const getImage = (blobId: string): Promise<Blob | undefined> =>
  runRequest<Blob | undefined>('readonly', (store) => store.get(blobId));

// Removes every stored image not referenced by the given blob ids
const pruneUnreferencedImages = async (referencedBlobIds: string[]): Promise<void> => {
  const referencedIds = new Set(referencedBlobIds);
  const storedIds = await runRequest('readonly', (store) => store.getAllKeys());
  const unreferencedIds = storedIds.filter((id) => !referencedIds.has(id as string));
  await Promise.all(
    unreferencedIds.map((id) => runRequest('readwrite', (store) => store.delete(id)))
  );
};

const boardImageStore = {
  saveImage,
  getImage,
  pruneUnreferencedImages,
};

export default boardImageStore;

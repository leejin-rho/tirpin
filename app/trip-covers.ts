const storeName = "covers";

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("tirpin-media", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withCover<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const library = await openLibrary();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = library.transaction(storeName, mode);
      const request = run(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error("Cover storage aborted"));
    });
  } finally {
    library.close();
  }
}

export function readTripCover(id: string): Promise<Blob | undefined> {
  return withCover("readonly", (store) => store.get(id));
}

export function writeTripCover(id: string, file: Blob) {
  return withCover("readwrite", (store) => store.put(file, id));
}

export function deleteTripCover(id: string) {
  return withCover("readwrite", (store) => store.delete(id));
}

(() => {
  const databaseName = "teacher-ai-local";
  const storeName = "records";
  let databasePromise;

  function openDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(new Error("This browser does not support local IndexedDB storage."));
    }

    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore(storeName, { keyPath: "key" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("Could not open local storage."));
      });
    }
    return databasePromise;
  }

  async function get(key) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction(storeName, "readonly").objectStore(storeName).get(key);
      request.onsuccess = () => resolve(request.result?.value);
      request.onerror = () => reject(request.error || new Error("Could not read local data."));
    });
  }

  async function set(key, value) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      transaction.objectStore(storeName).put({ key, value });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("Could not save local data."));
      transaction.onabort = () => reject(transaction.error || new Error("Saving local data was interrupted."));
    });
  }

  window.TeacherAI = window.TeacherAI || {};
  window.TeacherAI.localStore = { get, set };
})();

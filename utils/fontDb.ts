
const DB_NAME = 'EzImpo_Resource_DB';
const STORE_NAME = 'fonts';
const LIB_STORE_NAME = 'libraries';
const TEMP_STORE_NAME = 'temp_chunks'; // New store for export chunks
const DB_VERSION = 4; 

/**
 * 데이터베이스를 안전하게 열고, 3초 이내에 열리지 않으면 거부(Reject)합니다.
 */
export const openFontDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    // 타임아웃 설정 (3초 이상 응답 없으면 중단)
    const timeout = setTimeout(() => {
      reject(new Error("데이터베이스 연결 시간 초과. 다른 탭을 모두 닫고 새로고침 해주세요."));
    }, 3000);

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = request.result;
      console.log(`[IndexedDB] Upgrading to v${DB_VERSION}...`);
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      if (!db.objectStoreNames.contains(LIB_STORE_NAME)) db.createObjectStore(LIB_STORE_NAME);
      if (!db.objectStoreNames.contains(TEMP_STORE_NAME)) db.createObjectStore(TEMP_STORE_NAME);
    };

    request.onsuccess = () => {
      clearTimeout(timeout);
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        console.warn("[IndexedDB] Version change detected, closing connection.");
      };
      resolve(db);
    };

    request.onerror = () => {
      clearTimeout(timeout);
      reject(request.error);
    };

    request.onblocked = () => {
      clearTimeout(timeout);
      console.error("[IndexedDB] Upgrade blocked.");
      reject(new Error("다른 탭에서 앱이 실행 중이라 DB 업데이트가 차단되었습니다."));
    };
  });
};

/**
 * DB를 완전히 삭제하고 페이지를 새로고침합니다 (긴급 복구용)
 */
export const resetFullDB = async () => {
  return new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => {
      console.log("DB deleted successfully");
      window.location.reload();
      resolve();
    };
    req.onerror = () => reject(new Error("DB 삭제 실패"));
    req.onblocked = () => {
      alert("다른 탭이 열려 있어 삭제가 차단되었습니다. 모든 EzImpo 창을 닫고 다시 시도해 주세요.");
      reject(new Error("DB 삭제 차단됨"));
    };
  });
};

const getStoreKey = (fontId: string, type: 'regular' | 'bold' | 'italic') => {
    return type === 'regular' ? fontId : `${fontId}_${type}`;
};

/**
 * 트랜잭션을 더 견고하게 수행합니다.
 */
const performTransaction = async (storeName: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<any> => {
  const db = await openFontDB();
  return new Promise((resolve, reject) => {
    try {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = action(store);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(new Error("Transaction Aborted")); };
    } catch (e) {
      db.close();
      reject(e);
    }
  });
};

export const saveFontLocal = (fontId: string, data: ArrayBuffer, type: 'regular' | 'bold' | 'italic' = 'regular') => {
  return performTransaction(STORE_NAME, 'readwrite', (store) => store.put(data, getStoreKey(fontId, type)));
};

export const loadFontLocal = (fontId: string, type: 'regular' | 'bold' | 'italic' = 'regular') => {
  return performTransaction(STORE_NAME, 'readonly', (store) => store.get(getStoreKey(fontId, type)));
};

export const deleteFontLocal = (fontId: string, type: 'regular' | 'bold' | 'italic' = 'regular') => {
  return performTransaction(STORE_NAME, 'readwrite', (store) => store.delete(getStoreKey(fontId, type)));
};

export const saveLibraryLocal = (libId: string, data: ArrayBuffer) => {
  return performTransaction(LIB_STORE_NAME, 'readwrite', (store) => store.put(data, libId));
};

export const loadLibraryLocal = (libId: string) => {
  return performTransaction(LIB_STORE_NAME, 'readonly', (store) => store.get(libId));
};

export const deleteLibraryLocal = (libId: string) => {
  return performTransaction(LIB_STORE_NAME, 'readwrite', (store) => store.delete(libId));
};

// Functions for handling temporary PDF chunks during web export
export const saveTempChunk = (id: string, data: Uint8Array) => {
  return performTransaction(TEMP_STORE_NAME, 'readwrite', (store) => store.put(data, id));
};

export const loadTempChunk = (id: string): Promise<Uint8Array | undefined> => {
  return performTransaction(TEMP_STORE_NAME, 'readonly', (store) => store.get(id));
};

export const clearTempChunks = () => {
  return performTransaction(TEMP_STORE_NAME, 'readwrite', (store) => store.clear());
};

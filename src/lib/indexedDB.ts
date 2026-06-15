import { 
  UserProfile, 
  ChatSession, 
  ChatMessage, 
  AppDocument, 
  Note, 
  Quiz, 
  SyncQueueItem, 
  AppSettings 
} from "../types";

const DB_NAME = "saarthi_ai_pwa";
const DB_VERSION = 1;

export class LocalDB {
  private static instance: LocalDB;
  private db: IDBDatabase | null = null;

  private constructor() {}

  public static getInstance(): LocalDB {
    if (!LocalDB.instance) {
      LocalDB.instance = new LocalDB();
    }
    return LocalDB.instance;
  }

  public init(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = request.result;
        
        // Settings store (K-V)
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings");
        }
        
        // Profiles store
        if (!db.objectStoreNames.contains("profile")) {
          db.createObjectStore("profile", { keyPath: "userId" });
        }

        // Chats store
        if (!db.objectStoreNames.contains("chats")) {
          const store = db.createObjectStore("chats", { keyPath: "id" });
          store.createIndex("userId", "userId", { unique: false });
        }

        // Messages store
        if (!db.objectStoreNames.contains("messages")) {
          const store = db.createObjectStore("messages", { keyPath: "id" });
          store.createIndex("chatId", "chatId", { unique: false });
          store.createIndex("userId", "userId", { unique: false });
        }

        // Documents store
        if (!db.objectStoreNames.contains("documents")) {
          const store = db.createObjectStore("documents", { keyPath: "id" });
          store.createIndex("userId", "userId", { unique: false });
        }

        // Notes store
        if (!db.objectStoreNames.contains("notes")) {
          const store = db.createObjectStore("notes", { keyPath: "id" });
          store.createIndex("userId", "userId", { unique: false });
        }

        // Quizzes store
        if (!db.objectStoreNames.contains("quizzes")) {
          const store = db.createObjectStore("quizzes", { keyPath: "id" });
          store.createIndex("userId", "userId", { unique: false });
        }

        // Sync Queue store
        if (!db.objectStoreNames.contains("syncQueue")) {
          const store = db.createObjectStore("syncQueue", { keyPath: "id" });
          store.createIndex("userId", "userId", { unique: false });
        }
      };

      request.onsuccess = () => {
        this.db = request.result;
        resolve(request.result);
      };

      request.onerror = (event) => {
        console.error("IndexedDB load failed:", request.error);
        reject(request.error);
      };
    });
  }

  // Generic Operations wrapper
  private async getStore(storeName: string, mode: IDBTransactionMode = "readonly"): Promise<IDBObjectStore> {
    const db = await this.init();
    const transaction = db.transaction(storeName, mode);
    return transaction.objectStore(storeName);
  }

  // --- SETTINGS OPERATIONS ---
  public async getSettings(): Promise<AppSettings | null> {
    try {
      const store = await this.getStore("settings", "readonly");
      return new Promise((resolve) => {
        const req = store.get("user_settings");
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  public async saveSettings(settings: AppSettings): Promise<void> {
    const store = await this.getStore("settings", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(settings, "user_settings");
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- PROFILE OPERATIONS ---
  public async getProfile(userId: string): Promise<UserProfile | null> {
    const store = await this.getStore("profile", "readonly");
    return new Promise((resolve) => {
      const req = store.get(userId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  public async saveProfile(profile: UserProfile): Promise<void> {
    const store = await this.getStore("profile", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(profile);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- CHAT OPERATIONS ---
  public async getChats(userId: string): Promise<ChatSession[]> {
    const store = await this.getStore("chats", "readonly");
    const index = store.index("userId");
    return new Promise((resolve) => {
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const sorted = (req.result || []).sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
        resolve(sorted);
      };
      req.onerror = () => resolve([]);
    });
  }

  public async saveChat(chat: ChatSession): Promise<void> {
    const store = await this.getStore("chats", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(chat);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async deleteChat(chatId: string): Promise<void> {
    // Delete chat and also delete all its messages
    const chatStore = await this.getStore("chats", "readwrite");
    await new Promise<void>((resolve, reject) => {
      const req = chatStore.delete(chatId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    const msgStore = await this.getStore("messages", "readwrite");
    const index = msgStore.index("chatId");
    const messages = await new Promise<ChatMessage[]>((resolve) => {
      const req = index.getAll(chatId);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });

    for (const msg of messages) {
      await new Promise<void>((resolve) => {
        const dReq = msgStore.delete(msg.id);
        dReq.onsuccess = () => resolve();
        dReq.onerror = () => resolve();
      });
    }
  }

  // --- MESSAGE OPERATIONS ---
  public async getMessages(chatId: string): Promise<ChatMessage[]> {
    const store = await this.getStore("messages", "readonly");
    const index = store.index("chatId");
    return new Promise((resolve) => {
      const req = index.getAll(chatId);
      req.onsuccess = () => {
        const sorted = (req.result || []).sort(
          (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
        resolve(sorted);
      };
      req.onerror = () => resolve([]);
    });
  }

  public async saveMessage(message: ChatMessage): Promise<void> {
    const store = await this.getStore("messages", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(message);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- DOCUMENT OPERATIONS ---
  public async getDocuments(userId: string): Promise<AppDocument[]> {
    const store = await this.getStore("documents", "readonly");
    const index = store.index("userId");
    return new Promise((resolve) => {
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const sorted = (req.result || []).sort(
          (a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime()
        );
        resolve(sorted);
      };
      req.onerror = () => resolve([]);
    });
  }

  public async getDocument(docId: string): Promise<AppDocument | null> {
    const store = await this.getStore("documents", "readonly");
    return new Promise((resolve) => {
      const req = store.get(docId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  public async saveDocument(doc: AppDocument): Promise<void> {
    const store = await this.getStore("documents", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(doc);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async deleteDocument(docId: string): Promise<void> {
    const store = await this.getStore("documents", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.delete(docId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- STUDY NOTES OPERATIONS ---
  public async getNotes(userId: string): Promise<Note[]> {
    const store = await this.getStore("notes", "readonly");
    const index = store.index("userId");
    return new Promise((resolve) => {
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const sorted = (req.result || []).sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
        resolve(sorted);
      };
      req.onerror = () => resolve([]);
    });
  }

  public async saveNote(note: Note): Promise<void> {
    const store = await this.getStore("notes", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(note);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async deleteNote(noteId: string): Promise<void> {
    const store = await this.getStore("notes", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.delete(noteId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- QUIZZES OPERATIONS ---
  public async getQuizzes(userId: string): Promise<Quiz[]> {
    const store = await this.getStore("quizzes", "readonly");
    const index = store.index("userId");
    return new Promise((resolve) => {
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const sorted = (req.result || []).sort((a, b) => {
          const tA = a.completedAt ? new Date(a.completedAt).getTime() : 0;
          const tB = b.completedAt ? new Date(b.completedAt).getTime() : 0;
          return tB - tA;
        });
        resolve(sorted);
      };
      req.onerror = () => resolve([]);
    });
  }

  public async saveQuiz(quiz: Quiz): Promise<void> {
    const store = await this.getStore("quizzes", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(quiz);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async deleteQuiz(quizId: string): Promise<void> {
    const store = await this.getStore("quizzes", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.delete(quizId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- SYNC QUEUE OPERATIONS ---
  public async getSyncQueue(userId: string): Promise<SyncQueueItem[]> {
    const store = await this.getStore("syncQueue", "readonly");
    const index = store.index("userId");
    return new Promise((resolve) => {
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const sorted = (req.result || []).sort(
          (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
        resolve(sorted);
      };
      req.onerror = () => resolve([]);
    });
  }

  public async addToSyncQueue(item: SyncQueueItem): Promise<void> {
    const store = await this.getStore("syncQueue", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async removeFromSyncQueue(id: string): Promise<void> {
    const store = await this.getStore("syncQueue", "readwrite");
    return new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async clearAll(): Promise<void> {
    const db = await this.init();
    const stores = ["settings", "profile", "chats", "messages", "documents", "notes", "quizzes", "syncQueue"];
    const transaction = db.transaction(stores, "readwrite");
    
    for (const name of stores) {
      transaction.objectStore(name).clear();
    }

    return new Promise((resolve) => {
      transaction.oncomplete = () => resolve();
    });
  }
}
export const localDB = LocalDB.getInstance();

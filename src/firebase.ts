import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, doc, setDoc, getDoc, deleteDoc, onSnapshot, collection, getDocs } from "firebase/firestore";
import { getAuth, signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider, signOut } from "firebase/auth";

const BASE_URL = "https://kvdb.io/ca1d468857a44e1383c9";

const firebaseProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const firebaseApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const firebaseAppId = import.meta.env.VITE_FIREBASE_APP_ID;

const chatFirebaseProjectId = import.meta.env.VITE_CHAT_FIREBASE_PROJECT_ID;
const chatFirebaseApiKey = import.meta.env.VITE_CHAT_FIREBASE_API_KEY;
const chatFirebaseAppId = import.meta.env.VITE_CHAT_FIREBASE_APP_ID;

const isFirebaseConfigured = 
  firebaseProjectId && firebaseProjectId !== "YOUR_FIREBASE_PROJECT_ID" &&
  firebaseApiKey && firebaseApiKey !== "YOUR_FIREBASE_API_KEY" &&
  firebaseAppId && firebaseAppId !== "YOUR_FIREBASE_APP_ID";

const isChatFirebaseConfigured =
  chatFirebaseProjectId && chatFirebaseProjectId !== "YOUR_CHAT_FIREBASE_PROJECT_ID" &&
  chatFirebaseApiKey && chatFirebaseApiKey !== "YOUR_CHAT_FIREBASE_API_KEY" &&
  chatFirebaseAppId && chatFirebaseAppId !== "YOUR_CHAT_FIREBASE_APP_ID";

let db: any = null;
let chatDb: any = null;
let auth: any = null;

if (isFirebaseConfigured) {
  try {
    const firebaseConfig = {
      apiKey: firebaseApiKey,
      authDomain: `${firebaseProjectId}.firebaseapp.com`,
      projectId: firebaseProjectId,
      appId: firebaseAppId,
    };
    const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    db = getFirestore(app);
    auth = getAuth(app);
    console.log("Firebase Firestore and Auth initialized successfully.");
  } catch (error) {
    console.error("Firebase initialization failed:", error);
  }
} else {
  console.warn("Firebase configuration is missing or holds placeholders in .env. Falling back to kvdb.io REST sync.");
}

if (isChatFirebaseConfigured) {
  try {
    const chatFirebaseConfig = {
      apiKey: chatFirebaseApiKey,
      authDomain: `${chatFirebaseProjectId}.firebaseapp.com`,
      projectId: chatFirebaseProjectId,
      appId: chatFirebaseAppId,
    };
    const chatApp = initializeApp(chatFirebaseConfig, "chatApp");
    chatDb = getFirestore(chatApp);
    console.log("Chat Firebase Firestore initialized successfully.");
  } catch (error) {
    console.error("Chat Firebase initialization failed:", error);
  }
} else {
  console.warn("Chat Firebase configuration is missing. Falling back to kvdb.io chat endpoints.");
}

export const cloudSync = {
  isFirebaseEnabled: !!db,

  async pushTrip(tripCode: string, data: any): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "trips", uppercaseCode);
        await setDoc(docRef, data);
        console.log(`Successfully pushed trip ${uppercaseCode} to Firestore.`);
        return true;
      } catch (error) {
        console.error("Error pushing trip to Firestore:", error);
        return false;
      }
    } else {
      // Fallback: kvdb.io PUT request
      try {
        const response = await fetch(`${BASE_URL}/trip_${uppercaseCode}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        
        // Update trips_index for dev dashboard
        try {
          const indexRes = await fetch(`${BASE_URL}/trips_index`, { cache: "no-store" });
          let index = [];
          if (indexRes.ok) {
            index = await indexRes.json();
          }
          if (!index.includes(uppercaseCode)) {
            index.push(uppercaseCode);
            await fetch(`${BASE_URL}/trips_index`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(index),
            });
          }
        } catch(e) {
          console.error("Failed to update trips_index", e);
        }

        console.log(`Successfully pushed trip ${uppercaseCode} to kvdb.io.`);
        return true;
      } catch (error) {
        console.error("Error pushing trip to kvdb.io:", error);
        return false;
      }
    }
  },

  async getAllTrips(): Promise<any[]> {
    if (db) {
      try {
        const querySnapshot = await getDocs(collection(db, "trips"));
        const trips: any[] = [];
        querySnapshot.forEach((doc) => {
          trips.push({ code: doc.id, ...doc.data() });
        });
        return trips;
      } catch (error) {
        console.error("Error fetching all trips from Firestore:", error);
        return [];
      }
    } else {
      try {
        const indexRes = await fetch(`${BASE_URL}/trips_index`, { cache: "no-store" });
        if (!indexRes.ok) return [];
        const tripCodes: string[] = await indexRes.json();
        
        const trips: any[] = [];
        for (const code of tripCodes) {
          try {
            const tripRes = await fetch(`${BASE_URL}/trip_${code}`, { cache: "no-store" });
            if (tripRes.ok) {
              const data = await tripRes.json();
              trips.push({ code, ...data });
            }
          } catch (e) {}
        }
        return trips;
      } catch (error) {
        console.error("Error fetching all trips from kvdb.io:", error);
        return [];
      }
    }
  },

  async pullTrip(tripCode: string): Promise<any | null> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "trips", uppercaseCode);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          console.log(`Successfully pulled trip ${uppercaseCode} from Firestore.`);
          return docSnap.data();
        } else {
          console.log(`Trip ${uppercaseCode} does not exist in Firestore.`);
          return null;
        }
      } catch (error) {
        console.error("Error pulling trip from Firestore:", error);
        return null;
      }
    } else {
      // Fallback: kvdb.io GET request
      try {
        const response = await fetch(`${BASE_URL}/trip_${uppercaseCode}`, { cache: "no-store" });
        if (response.status === 404) {
          console.log(`Trip ${uppercaseCode} not found in kvdb.io.`);
          return null;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        console.log(`Successfully pulled trip ${uppercaseCode} from kvdb.io.`);
        return data;
      } catch (error) {
        console.error("Error pulling trip from kvdb.io:", error);
        return null;
      }
    }
  },

  async deleteTrip(tripCode: string): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "trips", uppercaseCode);
        await deleteDoc(docRef);
        console.log(`Successfully deleted trip ${uppercaseCode} from Firestore.`);
        return true;
      } catch (error) {
        console.error("Error deleting trip from Firestore:", error);
        return false;
      }
    } else {
      // Fallback: kvdb.io DELETE request
      try {
        const response = await fetch(`${BASE_URL}/trip_${uppercaseCode}`, {
          method: "DELETE",
        });
        if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
        
        // Remove from trips_index for dev dashboard
        try {
          const indexRes = await fetch(`${BASE_URL}/trips_index`, { cache: "no-store" });
          if (indexRes.ok) {
            let index: string[] = await indexRes.json();
            index = index.filter(code => code !== uppercaseCode);
            await fetch(`${BASE_URL}/trips_index`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(index),
            });
          }
        } catch (e) {
          console.error("Failed to update trips_index on delete", e);
        }

        console.log(`Successfully deleted trip ${uppercaseCode} from kvdb.io.`);
        return true;
      } catch (error) {
        console.error("Error deleting trip from kvdb.io:", error);
        return false;
      }
    }
  },

  async registerUser(email: string, name: string, passwordHash: string): Promise<boolean> {
    const cleanEmail = email.trim().toLowerCase();
    const userData = { email: cleanEmail, name, passwordHash, createdAt: Date.now() };
    if (db) {
      try {
        const docRef = doc(db, "users", cleanEmail);
        await setDoc(docRef, userData);
        console.log(`Successfully registered user ${cleanEmail} in Firestore.`);
        return true;
      } catch (error) {
        console.error("Error registering user in Firestore, trying kvdb.io fallback:", error);
        return await this.registerKvdbUser(cleanEmail, userData);
      }
    } else {
      return await this.registerKvdbUser(cleanEmail, userData);
    }
  },

  async registerKvdbUser(cleanEmail: string, userData: any): Promise<boolean> {
    try {
      const response = await fetch(`${BASE_URL}/user_${cleanEmail}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userData),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      console.log(`Successfully registered user ${cleanEmail} in kvdb.io.`);
      return true;
    } catch (error) {
      console.error("Error registering user in kvdb.io:", error);
      return false;
    }
  },

  async getUser(email: string): Promise<any | null> {
    const cleanEmail = email.trim().toLowerCase();
    if (db) {
      try {
        const docRef = doc(db, "users", cleanEmail);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          console.log(`Successfully fetched user ${cleanEmail} from Firestore.`);
          return docSnap.data();
        }
        // If not found in Firestore, check if they were registered in kvdb.io
        return await this.fetchKvdbUser(cleanEmail);
      } catch (error) {
        console.error("Error fetching user from Firestore, trying kvdb.io fallback:", error);
        return await this.fetchKvdbUser(cleanEmail);
      }
    } else {
      return await this.fetchKvdbUser(cleanEmail);
    }
  },

  async fetchKvdbUser(cleanEmail: string): Promise<any | null> {
    try {
      const response = await fetch(`${BASE_URL}/user_${cleanEmail}`, { cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        console.log(`Successfully fetched user ${cleanEmail} from kvdb.io.`);
        return data;
      }
      return null;
    } catch (error) {
      console.error("Error fetching user from kvdb.io:", error);
      return null;
    }
  },

  async signInWithGoogle(): Promise<any | null> {
    if (!auth) {
      throw new Error("Firebase Auth is not configured. Google Sign-In is unavailable.");
    }
    const provider = new GoogleAuthProvider();
    
    // Check if mobile device
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    if (isMobile) {
      console.log("Mobile device detected, using signInWithRedirect.");
      await signInWithRedirect(auth, provider);
      return null;
    } else {
      console.log("Desktop device detected, using signInWithPopup.");
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      if (user) {
        const email = user.email || "";
        const name = user.displayName || email.split("@")[0];
        // Check if user already registered in Firestore
        let existingUser = await this.getUser(email);
        if (!existingUser) {
          // Register automatically
          await this.registerUser(email, name, "google-authenticated-user");
        }
        return { email, name };
      }
      return null;
    }
  },

  async handleRedirectResult(): Promise<any | null> {
    if (!auth) return null;
    try {
      const result = await getRedirectResult(auth);
      if (result && result.user) {
        const user = result.user;
        const email = user.email || "";
        const name = user.displayName || email.split("@")[0];
        let existingUser = await this.getUser(email);
        if (!existingUser) {
          await this.registerUser(email, name, "google-authenticated-user");
        }
        return { email, name };
      }
      return null;
    } catch (error) {
      console.error("Error handling redirect result:", error);
      throw error;
    }
  },

  async signOutFirebase(): Promise<void> {
    if (auth) {
      await signOut(auth);
    }
  },

  subscribeToTrip(tripCode: string, onUpdate: (data: any) => void): () => void {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "trips", uppercaseCode);
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            onUpdate(docSnap.data());
          } else {
            onUpdate(null);
          }
        });
        return unsubscribe;
      } catch (error) {
        console.error("Error subscribing to Firestore:", error);
        return () => {};
      }
    } else {
      let isCancelled = false;
      const poll = async () => {
        if (isCancelled) return;
        try {
          const response = await fetch(`${BASE_URL}/trip_${uppercaseCode}?t=${Date.now()}`, { cache: "no-store" });
          if (response.status === 404) {
             onUpdate(null);
          } else if (response.ok) {
             const data = await response.json();
             onUpdate(data);
          }
        } catch (error) {
          console.error("Error polling from kvdb.io:", error);
        }
        if (!isCancelled) {
          setTimeout(poll, 6000);
        }
      };
      poll();
      return () => {
        isCancelled = true;
      };
    }
  },

  async pushChat(tripCode: string, chatData: any): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (chatDb) {
      try {
        const docRef = doc(chatDb, "chats", uppercaseCode);
        await setDoc(docRef, { messages: chatData });
        return true;
      } catch (error) {
        console.error("Error pushing chat to Firestore:", error);
        return false;
      }
    } else {
      try {
        const response = await fetch(`${BASE_URL}/chat_${uppercaseCode}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ messages: chatData }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return true;
      } catch (error) {
        console.error("Error pushing chat to kvdb.io:", error);
        return false;
      }
    }
  },

  subscribeToChat(tripCode: string, onUpdate: (chatData: any) => void): () => void {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (chatDb) {
      try {
        const docRef = doc(chatDb, "chats", uppercaseCode);
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            onUpdate(docSnap.data().messages);
          } else {
            onUpdate([]);
          }
        });
        return unsubscribe;
      } catch (error) {
        console.error("Error subscribing to chat Firestore:", error);
        return () => {};
      }
    } else {
      let isCancelled = false;
      const poll = async () => {
        if (isCancelled) return;
        try {
          const response = await fetch(`${BASE_URL}/chat_${uppercaseCode}?t=${Date.now()}`, { cache: "no-store" });
          if (response.status === 404) {
             onUpdate([]);
          } else if (response.ok) {
             const data = await response.json();
             onUpdate(data.messages || []);
          }
        } catch (error) {
          console.error("Error polling chat from kvdb.io:", error);
        }
        if (!isCancelled) {
          setTimeout(poll, 4000);
        }
      };
      poll();
      return () => {
        isCancelled = true;
      };
    }
  },

  async pushMemories(tripCode: string, memoriesData: any[]): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    try {
      const response = await fetch(`${BASE_URL}/memories_${uppercaseCode}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ memories: memoriesData }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return true;
    } catch (error) {
      console.error("Error pushing memories to kvdb.io:", error);
      return false;
    }
  },

  subscribeToMemories(tripCode: string, onUpdate: (memoriesData: any[]) => void): () => void {
    const uppercaseCode = tripCode.trim().toUpperCase();
    let isCancelled = false;
    const poll = async () => {
      if (isCancelled) return;
      try {
        const response = await fetch(`${BASE_URL}/memories_${uppercaseCode}?t=${Date.now()}`, { cache: "no-store" });
        if (response.status === 404) {
           onUpdate([]);
        } else if (response.ok) {
           const data = await response.json();
           onUpdate(data.memories || []);
        }
      } catch (error) {
        console.error("Error polling memories from kvdb.io:", error);
      }
      if (!isCancelled) {
        setTimeout(poll, 5000); // Poll every 5 seconds
      }
    };
    poll();
    return () => {
      isCancelled = true;
    };
  },

  async pushMemoryFolders(tripCode: string, folders: any[]): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "memories_folders", uppercaseCode);
        await setDoc(docRef, { folders });
        console.log(`Successfully pushed memory folders for ${uppercaseCode} to Firestore.`);
        return true;
      } catch (error) {
        console.error("Error pushing memory folders to Firestore:", error);
        return false;
      }
    } else {
      try {
        const response = await fetch(`${BASE_URL}/memories_folders_${uppercaseCode}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ folders }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return true;
      } catch (error) {
        console.error("Error pushing memory folders to kvdb.io:", error);
        return false;
      }
    }
  },

  subscribeToMemoryFolders(tripCode: string, onUpdate: (folders: any[]) => void): () => void {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "memories_folders", uppercaseCode);
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            onUpdate(docSnap.data().folders || []);
          } else {
            onUpdate([]);
          }
        });
        return unsubscribe;
      } catch (error) {
        console.error("Error subscribing to memory folders in Firestore:", error);
        return () => {};
      }
    } else {
      let isCancelled = false;
      const poll = async () => {
        if (isCancelled) return;
        try {
          const response = await fetch(`${BASE_URL}/memories_folders_${uppercaseCode}?t=${Date.now()}`, { cache: "no-store" });
          if (response.status === 404) {
             onUpdate([]);
          } else if (response.ok) {
             const data = await response.json();
             onUpdate(data.folders || []);
          }
        } catch (error) {
          console.error("Error polling memory folders from kvdb.io:", error);
        }
        if (!isCancelled) {
          setTimeout(poll, 5000); // Poll every 5 seconds
        }
      };
      poll();
      return () => {
        isCancelled = true;
      };
    }
  },

  async pushFolderMemories(tripCode: string, folderName: string, memories: any[]): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    const safeFolderName = encodeURIComponent(folderName.trim());
    if (db) {
      try {
        const docRef = doc(db, "memories_photos", `${uppercaseCode}_${safeFolderName}`);
        await setDoc(docRef, { memories });
        console.log(`Successfully pushed memories for folder ${folderName} to Firestore.`);
        return true;
      } catch (error) {
        console.error(`Error pushing photos for folder ${folderName} to Firestore:`, error);
        return false;
      }
    } else {
      try {
        const response = await fetch(`${BASE_URL}/memories_photos_${uppercaseCode}_${safeFolderName}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ memories }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return true;
      } catch (error) {
        console.error(`Error pushing photos for folder ${folderName} to kvdb.io:`, error);
        return false;
      }
    }
  },

  subscribeToFolderMemories(tripCode: string, folderName: string, onUpdate: (memories: any[]) => void): () => void {
    const uppercaseCode = tripCode.trim().toUpperCase();
    const safeFolderName = encodeURIComponent(folderName.trim());
    if (db) {
      try {
        const docRef = doc(db, "memories_photos", `${uppercaseCode}_${safeFolderName}`);
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            onUpdate(docSnap.data().memories || []);
          } else {
            onUpdate([]);
          }
        });
        return unsubscribe;
      } catch (error) {
        console.error(`Error subscribing to folder ${folderName} photos in Firestore:`, error);
        return () => {};
      }
    } else {
      let isCancelled = false;
      const poll = async () => {
        if (isCancelled) return;
        try {
          const response = await fetch(`${BASE_URL}/memories_photos_${uppercaseCode}_${safeFolderName}?t=${Date.now()}`, { cache: "no-store" });
          if (response.status === 404) {
             onUpdate([]);
          } else if (response.ok) {
             const data = await response.json();
             onUpdate(data.memories || []);
          }
        } catch (error) {
          console.error(`Error polling photos for folder ${folderName} from kvdb.io:`, error);
        }
        if (!isCancelled) {
          setTimeout(poll, 5000); // Poll every 5 seconds
        }
      };
      poll();
      return () => {
        isCancelled = true;
      };
    }
  },

  async deleteFolderMemories(tripCode: string, folderName: string): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    const safeFolderName = encodeURIComponent(folderName.trim());
    if (db) {
      try {
        const docRef = doc(db, "memories_photos", `${uppercaseCode}_${safeFolderName}`);
        await deleteDoc(docRef);
        console.log(`Successfully deleted folder ${folderName} photos from Firestore.`);
        return true;
      } catch (error) {
        console.error(`Error deleting folder ${folderName} photos from Firestore:`, error);
        return false;
      }
    } else {
      try {
        const response = await fetch(`${BASE_URL}/memories_photos_${uppercaseCode}_${safeFolderName}`, {
          method: "DELETE"
        });
        if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status}`);
        return true;
      } catch (error) {
        console.error(`Error deleting folder ${folderName} photos from kvdb.io:`, error);
        return false;
      }
    }
  },

  async getFolderMemories(tripCode: string, folderName: string): Promise<any[]> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    const safeFolderName = encodeURIComponent(folderName.trim());
    if (db) {
      try {
        const docRef = doc(db, "memories_photos", `${uppercaseCode}_${safeFolderName}`);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          return docSnap.data().memories || [];
        }
        return [];
      } catch (error) {
        console.error(`Error getting folder ${folderName} photos from Firestore:`, error);
        return [];
      }
    } else {
      try {
        const response = await fetch(`${BASE_URL}/memories_photos_${uppercaseCode}_${safeFolderName}`, { cache: "no-store" });
        if (response.ok) {
          const data = await response.json();
          return data.memories || [];
        }
        return [];
      } catch (error) {
        console.error(`Error getting folder ${folderName} photos from kvdb.io:`, error);
        return [];
      }
    }
  },

  async pushBingoState(tripCode: string, state: any): Promise<boolean> {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "bingo_games", uppercaseCode);
        await setDoc(docRef, state);
        console.log(`Successfully pushed Bingo state for ${uppercaseCode} to Firestore.`);
        return true;
      } catch (error) {
        console.error("Error pushing Bingo state to Firestore:", error);
        return false;
      }
    } else {
      try {
        const response = await fetch(`${BASE_URL}/bingo_${uppercaseCode}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(state),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return true;
      } catch (error) {
        console.error("Error pushing Bingo state to kvdb.io:", error);
        return false;
      }
    }
  },

  subscribeToBingoState(tripCode: string, onUpdate: (state: any) => void): () => void {
    const uppercaseCode = tripCode.trim().toUpperCase();
    if (db) {
      try {
        const docRef = doc(db, "bingo_games", uppercaseCode);
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            onUpdate(docSnap.data());
          } else {
            onUpdate(null);
          }
        });
        return unsubscribe;
      } catch (error) {
        console.error("Error subscribing to Bingo state in Firestore:", error);
        return () => {};
      }
    } else {
      let isCancelled = false;
      const poll = async () => {
        if (isCancelled) return;
        try {
          const response = await fetch(`${BASE_URL}/bingo_${uppercaseCode}?t=${Date.now()}`, { cache: "no-store" });
          if (response.status === 404) {
             onUpdate(null);
          } else if (response.ok) {
             const data = await response.json();
             onUpdate(data);
          }
        } catch (error) {
          console.error("Error polling Bingo state from kvdb.io:", error);
        }
        if (!isCancelled) {
          setTimeout(poll, 4000); // Poll every 4 seconds
        }
      };
      poll();
      return () => {
        isCancelled = true;
      };
    }
  }
};

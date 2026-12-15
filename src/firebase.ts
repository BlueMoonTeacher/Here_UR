import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { getStorage, connectStorageEmulator } from 'firebase/storage'
import config from './firebase-web.json'

const local = import.meta.env.DEV && import.meta.env.VITE_EMULATORS === 'true'
const app = initializeApp(
  local
    ? {
        projectId: 'demo-here-ur',
        apiKey: 'emulator-only',
        appId: 'demo-here-ur',
        authDomain: 'demo-here-ur.firebaseapp.com',
        storageBucket: 'demo-here-ur.firebasestorage.app',
      }
    : config,
)
export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)
if (local) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9198', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8188)
  connectStorageEmulator(storage, '127.0.0.1', 9299)
}

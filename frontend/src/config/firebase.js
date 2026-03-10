import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

// Firebase configuration
// Replace with your Firebase project config from Firebase Console
const firebaseConfig = {
    apiKey: "AIzaSyDxekGwLgdDqeLYn4GPzLvzzrwM33It-6k",
    authDomain: "printqueue-330f0.firebaseapp.com",
    projectId: "printqueue-330f0",
    storageBucket: "printqueue-330f0.firebasestorage.app",
    messagingSenderId: "575294972693",
    appId: "1:575294972693:web:63d0209a9cea489d633f1c",
    measurementId: "G-6ZZYLRJ2T1"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// Force account selection every time
googleProvider.setCustomParameters({
    prompt: 'select_account'
});

export { auth, googleProvider };
export default app;

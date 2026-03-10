const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

let firebaseApp;

try {
    const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;

    if (serviceAccountPath && fs.existsSync(path.resolve(serviceAccountPath))) {
        // Initialize with service account JSON file
        const serviceAccount = require(path.resolve(serviceAccountPath));
        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
        });
        console.log('✅ Firebase Admin initialized with service account file');
    } else if (process.env.FIREBASE_PROJECT_ID) {
        // Initialize with individual environment variables
        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert({
                projectId: process.env.FIREBASE_PROJECT_ID,
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
            }),
        });
        console.log('✅ Firebase Admin initialized with env variables');
    } else {
        // Initialize with application default credentials
        firebaseApp = admin.initializeApp();
        console.log('✅ Firebase Admin initialized with default credentials');
    }
} catch (error) {
    console.error('❌ Firebase Admin initialization error:', error.message);
    // Initialize without credentials for development
    if (!admin.apps.length) {
        firebaseApp = admin.initializeApp();
    }
}

module.exports = admin;

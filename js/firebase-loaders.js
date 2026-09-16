// ============================================
// PGN UTD — firebase-loaders.js
// Shared Firebase data loaders for public pages
// ============================================

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, getDocs, query, where, getDoc, doc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB4MaSbpYbFVcnLjhGAg4T0y3UYMktwUUE",
  authDomain: "pgn-utd-portal.firebaseapp.com",
  projectId: "pgn-utd-portal",
  storageBucket: "pgn-utd-portal.firebasestorage.app",
  messagingSenderId: "770209804962",
  appId: "1:770209804962:web:eaa0e54fc2e26c88589dfb",
  measurementId: "G-3BT7LNXGEQ"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app);

// These chapter classes predate the Firestore-backed admin panel. Keep them in
// the public lineage until their records are migrated into Firestore. A class
// with the same name in Firestore replaces its fallback automatically.
const legacyClasses = [
  { id: 'legacy-founding', name: 'Founding members', semester: 'Founding', createdAt: 1, members: [], isFallback: true },
  { id: 'legacy-alpha', name: 'Alpha Class', semester: 'Fall 2024', createdAt: 2, members: [], isFallback: true },
  { id: 'legacy-beta', name: 'Beta Class', semester: 'Spring 2025', createdAt: 3, members: [], isFallback: true },
  { id: 'legacy-gamma', name: 'Gamma Class', semester: 'Fall 2025', createdAt: 4, members: [], isFallback: true },
  { id: 'legacy-delta', name: 'Delta Class', semester: 'Spring 2026', createdAt: 5, members: [], isFallback: true }
];

/**
 * Load lineage data (classes + brothers) for display
 */
export async function loadLineageData() {
  try {
    const classesSnap = await getDocs(collection(db, 'classes'));
    const brothersSnap = await getDocs(collection(db, 'brothers'));

    const brothers = {};
    brothersSnap.forEach(doc => {
      const brother = doc.data();
      if (!brothers[brother.classId]) {
        brothers[brother.classId] = [];
      }
      brothers[brother.classId].push({
        id: doc.id,
        name: brother.name || 'Unnamed member',
        major: brother.major || '',
        status: brother.status || 'active'
      });
    });

    const classes = [];
    classesSnap.forEach(doc => {
      const cls = doc.data();
      classes.push({
        id: doc.id,
        name: cls.name || 'Unnamed Class',
        semester: cls.semester || '',
        createdAt: cls.createdAt,
        isFallback: false,
        members: (brothers[doc.id] || []).sort((a, b) => a.name.localeCompare(b.name))
      });
    });

    const databaseNames = new Set(classes.map(cls => cls.name.trim().toLowerCase()));
    const allClasses = [
      ...legacyClasses.filter(cls => !databaseNames.has(cls.name.toLowerCase())),
      ...classes
    ];

    return allClasses.sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() || new Date(a.createdAt || 0).getTime() || 0;
      const bTime = b.createdAt?.toMillis?.() || new Date(b.createdAt || 0).getTime() || 0;
      return aTime - bTime;
    });
  } catch (error) {
    console.error('Load lineage error:', error);
    return [];
  }
}

/**
 * Load portal directory (active brothers)
 */
export async function loadPortalDirectory() {
  try {
    const brothersSnap = await getDocs(query(
      collection(db, 'brothers'),
      where('status', '==', 'active')
    ));

    const classesSnap = await getDocs(collection(db, 'classes'));
    const classNames = {};
    classesSnap.forEach(classDoc => {
      classNames[classDoc.id] = classDoc.data().name || 'Unknown Class';
    });

    const classes = {};

    for (const brotherDoc of brothersSnap.docs) {
      const brother = brotherDoc.data();
      const className = classNames[brother.classId] || 'Unknown Class';
      if (!classes[className]) {
        classes[className] = [];
      }
      classes[className].push({
        name: brother.name,
        email: brother.email,
        major: brother.major
      });
    }

    return classes;
  } catch (error) {
    console.error('Load portal directory error:', error);
    return {};
  }
}

/**
 * Load exec board members
 */
export async function loadExecBoard() {
  try {
    const execSnap = await getDocs(collection(db, 'brothers'));

    const positionOrder = ['President', 'VP Internal', 'VP External', 'VP Communications', 'VP Membership', 'VP Finance'];
    const exec = [];

    for (const doc of execSnap.docs) {
      const brother = doc.data();
      if (!brother.execRole) continue;
      exec.push({
        name: brother.name,
        role: brother.execRole,
        major: brother.major,
        photoUrl: brother.photoUrl,
        bio: brother.execBio || '',
        order: positionOrder.indexOf(brother.execRole)
      });
    }

    return exec.sort((a, b) => a.order - b.order);
  } catch (error) {
    console.error('Load exec board error:', error);
    return [];
  }
}

/**
 * Load public recruiting events and the current recruitment status.
 */
export async function loadRecruitmentEvents() {
  try {
    const [eventsSnap, statusDoc] = await Promise.all([
      getDocs(collection(db, 'recruitment_events')),
      getDoc(doc(db, 'settings', 'recruitment'))
    ]);
    const events = eventsSnap.docs
      .map(eventDoc => ({ id: eventDoc.id, ...eventDoc.data() }))
      .sort((a, b) => `${a.date || ''}T${a.time || ''}`.localeCompare(`${b.date || ''}T${b.time || ''}`));
    return {
      events,
      recruitmentEnded: statusDoc.exists() && statusDoc.data().ended === true
    };
  } catch (error) {
    console.error('Load recruitment events error:', error);
    return { events: [], recruitmentEnded: false };
  }
}

/**
 * Load portal settings (Google Drive link)
 */
export async function loadPortalSettings() {
  try {
    const settingsSnap = await getDoc(doc(db, 'settings', 'portal'));
    if (settingsSnap.exists()) {
      return settingsSnap.data();
    }
    return {};
  } catch (error) {
    console.error('Load settings error:', error);
    return {};
  }
}

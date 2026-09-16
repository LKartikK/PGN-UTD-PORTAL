// ============================================
// PGN UTD — admin.js
// Exec Admin Panel for managing brothers, classes, and exec board
// ============================================

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc, query, where, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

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
const auth = getAuth(app);

// The Brothers Portal already provides the session logout control. Keep the
// admin-page logout only when admin.html is opened as a standalone page.
if (window.self !== window.top) {
  document.querySelector('.admin-logout-btn')?.remove();
}

let currentEditingBrotherId = null;
let currentEditingEventId = null;
let currentUser = { isExec: false };
let selectedClassFilter = null;
let membershipSyncPromise = null;
let driveLinksCache = [];

const DEFAULT_DRIVE_LINKS = [
  { id: 'big-little', title: 'Big Little Photos', url: 'https://drive.google.com/drive/folders/1SXuIsqk8LYlLmCPspnfKwzLvvCsegu9M' },
  { id: 'more-big-little', title: 'More Big Little Photos', url: 'https://drive.google.com/drive/folders/1MgrnxkqXL9UNCgzJBjrlDdnlQq5RgnRe' }
];

const LEGACY_CLASSES = [
  { id: 'legacy-founding', name: 'Founding members', semester: 'Founding', order: 1 },
  { id: 'legacy-alpha', name: 'Alpha Class', semester: 'Fall 2024', order: 2 },
  { id: 'legacy-beta', name: 'Beta Class', semester: 'Spring 2025', order: 3 },
  { id: 'legacy-gamma', name: 'Gamma Class', semester: 'Fall 2025', order: 4 },
  { id: 'legacy-delta', name: 'Delta Class', semester: 'Spring 2026', order: 5 }
];

const INITIAL_EXEC_BOARD = [
  { name: 'Renee Menezes', role: 'President' },
  { name: 'Akhil Kodali', role: 'VP Internal' },
  { name: 'Niranjana Arul', role: 'VP External' },
  { name: 'Matthew Stephen', role: 'VP Communications' },
  { name: 'Daniel Abraham', role: 'VP Membership' },
  { name: 'Mihira Kada', role: 'VP Finance' }
];

const EXEC_LOCAL_PHOTOS = {
  'renee menezes': 'assets/images/exec/renee.png',
  'akhil kodali': 'assets/images/exec/akhil.png',
  'niranjana arul': 'assets/images/exec/niranjana.png',
  'niranjana arulmanikandar': 'assets/images/exec/niranjana.png',
  'matthew stephen': 'assets/images/exec/matthew.png',
  'daniel abraham': 'assets/images/exec/daniel.png',
  'mihira kada': 'assets/images/exec/mihira.png'
};

function normalizedName(name = '') {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

async function loadOurChapterRoster() {
  const response = await fetch('./about.html');
  if (!response.ok) throw new Error(`Unable to read Our Chapter (${response.status})`);

  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const roster = [];
  const lineageNames = new Set();

  page.querySelectorAll('#chapter-lineage-tree .class-block').forEach(block => {
    const className = block.querySelector('.class-name')?.textContent.trim();
    if (!className) return;

    block.querySelectorAll('.member-chip').forEach(chip => {
      let major = chip.querySelector('.major-tag')?.textContent.trim() || '';
      if (major.includes('·')) major = major.split('·').slice(1).join('·').trim();
      const name = [...chip.childNodes]
        .filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent)
        .join('')
        .trim();
      if (!name) return;
      lineageNames.add(name.toLowerCase());
      roster.push({
        name,
        className,
        major,
        status: className.toLowerCase() === 'founding members' ? 'alumni' : 'active'
      });
    });
  });

  // Delta is represented in the current-members section of Our Chapter.
  page.querySelectorAll('#current-members-grid .member-chip').forEach(chip => {
    const name = [...chip.childNodes]
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent)
      .join('')
      .trim();
    if (!name || lineageNames.has(name.toLowerCase())) return;
    roster.push({
      name,
      className: 'Delta Class',
      major: chip.querySelector('.major-tag')?.textContent.trim() || '',
      status: 'active'
    });
  });

  return roster;
}

async function syncOurChapterBrothers(classesSnap) {
  if (auth.currentUser?.email !== ADMIN_EMAIL) return 0;

  const classIdsByName = new Map(
    classesSnap.docs.map(classDoc => [
      (classDoc.data().name || '').trim().toLowerCase(),
      classDoc.id
    ])
  );
  const roster = await loadOurChapterRoster();
  const brothersSnap = await getDocs(collection(db, 'brothers'));
  const existingNames = new Set(
    brothersSnap.docs.map(brotherDoc => (brotherDoc.data().name || '').trim().toLowerCase())
  );
  const missingBrothers = roster.filter(member => !existingNames.has(member.name.toLowerCase()));

  await Promise.all(missingBrothers.map(member => {
    const classId = classIdsByName.get(member.className.toLowerCase());
    if (!classId) throw new Error(`No database class found for ${member.className}`);
    return addDoc(collection(db, 'brothers'), {
      name: member.name,
      classId,
      major: member.major,
      email: '',
      status: member.status,
      execRole: null,
      createdAt: new Date()
    });
  }));

  return missingBrothers.length;
}

async function removeDuplicateBrothers() {
  const brothersSnap = await getDocs(collection(db, 'brothers'));
  const groups = new Map();

  brothersSnap.docs.forEach(brotherDoc => {
    const brother = brotherDoc.data();
    const key = `${brother.classId || ''}::${(brother.name || '').trim().toLowerCase()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(brotherDoc);
  });

  const duplicates = [];
  groups.forEach(records => {
    if (records.length < 2) return;
    records.sort((a, b) => {
      const score = record => ['email', 'major', 'photoUrl', 'execRole']
        .filter(field => record.data()[field]).length;
      return score(b) - score(a);
    });
    duplicates.push(...records.slice(1));
  });

  await Promise.all(duplicates.map(record => deleteDoc(doc(db, 'brothers', record.id))));
  return duplicates.length;
}

async function synchronizeMembership(classesSnap) {
  if (!membershipSyncPromise) {
    membershipSyncPromise = (async () => {
      await removeDuplicateBrothers();
      // The Our Chapter roster has already been migrated. Firestore is now the
      // source of truth, so intentionally deleted members must not be re-added.
      return 0;
    })().finally(() => {
      membershipSyncPromise = null;
    });
  }
  return membershipSyncPromise;
}

// Executive gate password. This is intentionally separate from the Brothers
// Portal password. The matching Firebase Authentication user must use the same
// password so authenticated Firestore and Storage writes remain protected.
const ADMIN_EMAIL = 'vpcommunicationpgnutd@gmail.com';
const ADMIN_PASSWORD = 'goldrose';

function openAdminPanel() {
  currentUser.isExec = true;
  sessionStorage.setItem('pgnAdminAccess', 'granted');
  document.getElementById('admin-login-gate').style.display = 'none';
  document.getElementById('admin-panel').style.display = 'block';
  document.getElementById('admin-password').value = '';
  document.getElementById('admin-login-error').classList.remove('show');
  loadClasses();
  loadBrothers();
  loadExecBoard();
  loadEvents();
  loadSettings();
}

// ── Login/Logout ─────────────────────────────
window.adminLogin = async () => {
  const passInput = document.getElementById('admin-password').value.trim();
  const err = document.getElementById('admin-login-error');

  if (!passInput) return;

  if (passInput !== ADMIN_PASSWORD) {
    err.textContent = 'Incorrect exec password.';
    err.classList.add('show');
    return;
  }

  // The requested admin gate is a direct string comparison. Open immediately;
  // Firebase authentication below is only used to authorize database writes.
  openAdminPanel();

  try {
    await signInWithEmailAndPassword(auth, ADMIN_EMAIL, ADMIN_PASSWORD);
  } catch (error) {
    console.error('Login error:', error);
    // Do not close the hard-coded admin gate. Individual save operations will
    // still explain permission errors if the Firebase admin user is not set up.
  }
};

window.adminLogout = async () => {
  await signOut(auth);
  sessionStorage.removeItem('pgnAdminAccess');
  currentUser.isExec = false;
  document.getElementById('admin-login-gate').style.display = 'flex';
  document.getElementById('admin-panel').style.display = 'none';
  document.getElementById('admin-password').value = '';
};

// ── Tab Switching ────────────────────────────
window.switchAdminTab = (btn, tabName) => {
  document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.admin-tab-content').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`${tabName}-tab`).classList.add('active');
};

// ── Classes CRUD ─────────────────────────────
async function loadClasses() {
  try {
    let classesSnap = await getDocs(collection(db, 'classes'));

    // The original chapter classes existed only in page markup. Once an
    // authenticated executive opens this panel, migrate any missing classes
    // into Firestore so they become valid choices for member records.
    if (auth.currentUser?.email === ADMIN_EMAIL) {
      const existingNames = new Set(
        classesSnap.docs.map(classDoc => (classDoc.data().name || '').trim().toLowerCase())
      );
      const missingClasses = LEGACY_CLASSES.filter(cls => !existingNames.has(cls.name.toLowerCase()));
      if (missingClasses.length) {
        await Promise.all(missingClasses.map(cls => setDoc(doc(db, 'classes', cls.id), {
          name: cls.name,
          semester: cls.semester,
          createdAt: new Date(cls.order)
        })));
        classesSnap = await getDocs(collection(db, 'classes'));
      }

      await synchronizeMembership(classesSnap);
    }

    let classSelect = document.getElementById('brother-class');
    classSelect.innerHTML = '<option value="">Select a class</option>';
    let html = '';

    const sortedClasses = [];
    classesSnap.forEach(doc => {
      sortedClasses.push({ id: doc.id, ...doc.data() });
    });

    sortedClasses.sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() || new Date(a.createdAt || 0).getTime() || 0;
      const bTime = b.createdAt?.toMillis?.() || new Date(b.createdAt || 0).getTime() || 0;
      return aTime - bTime;
    });

    for (const cls of sortedClasses) {
      const option = document.createElement('option');
      option.value = cls.id;
      option.textContent = `${cls.name} (${cls.semester})`;
      classSelect.appendChild(option);

      // Count members
      const brothersSnap = await getDocs(query(collection(db, 'brothers'), where('classId', '==', cls.id)));
      html += `
        <div class="admin-list-item">
          <div>${cls.name}</div>
          <div>${cls.semester}</div>
          <div>${brothersSnap.size} members</div>
          <div class="admin-list-actions">
            <button class="admin-list-btn" onclick="manageClassMembers('${cls.id}')">Manage members</button>
            <button class="admin-list-btn delete" onclick="deleteClass('${cls.id}')">Delete</button>
          </div>
        </div>
      `;
    }

    document.getElementById('classes-list').innerHTML = html || '<div class="admin-empty-state"><p>No classes yet. Add one above.</p></div>';
  } catch (error) {
    console.error('Load classes error:', error);
  }
}

window.addBrotherClass = async () => {
  const name = document.getElementById('class-name').value.trim();
  const semester = document.getElementById('class-semester').value.trim();

  if (!name || !semester) {
    alert('Please fill in class name and semester.');
    return;
  }

  try {
    await addDoc(collection(db, 'classes'), {
      name,
      semester,
      createdAt: new Date()
    });

    document.getElementById('class-name').value = '';
    document.getElementById('class-semester').value = '';
    loadClasses();
    alert('Class added successfully!');
  } catch (error) {
    console.error('Add class error:', error);
    alert(`Error: ${error.message}`);
  }
};

window.deleteClass = async (classId) => {
  if (!confirm('Are you sure? This will not delete brothers in this class.')) return;

  try {
    await deleteDoc(doc(db, 'classes', classId));
    loadClasses();
    alert('Class deleted!');
  } catch (error) {
    console.error('Delete class error:', error);
    alert(`Error: ${error.message}`);
  }
};

// ── Brothers CRUD ────────────────────────────
async function loadBrothers() {
  try {
    const brothersSnap = await getDocs(collection(db, 'brothers'));
    const classesSnap = await getDocs(collection(db, 'classes'));
    const classNames = new Map(classesSnap.docs.map(classDoc => [
      classDoc.id,
      classDoc.data().name || 'Unknown Class'
    ]));
    let html = '';

    const visibleBrothers = brothersSnap.docs
      .filter(bro => !selectedClassFilter || bro.data().classId === selectedClassFilter)
      .sort((a, b) => (a.data().name || '').localeCompare(b.data().name || ''));

    for (const bro of visibleBrothers) {
      const brother = bro.data();
      html += `
        <div class="admin-list-item">
          <div>${brother.name}</div>
          <div>${classNames.get(brother.classId) || 'Unknown Class'}</div>
          <div>${brother.status || 'active'}</div>
          <div class="admin-list-actions">
            <button class="admin-list-btn" onclick="editBrother('${bro.id}')">Edit</button>
            <button class="admin-list-btn delete" onclick="deleteBrother('${bro.id}')">Delete</button>
          </div>
        </div>
      `;
    }

    document.getElementById('brothers-list').innerHTML = html || '<div class="admin-empty-state"><p>No brothers found in this class.</p></div>';

    const filter = document.getElementById('brothers-list-filter');
    if (selectedClassFilter) {
      filter.style.display = 'block';
      filter.innerHTML = `Managing <strong>${classNames.get(selectedClassFilter) || 'selected class'}</strong> <button class="admin-list-btn" onclick="showAllBrothers()">Show all brothers</button>`;
    } else {
      filter.style.display = 'none';
      filter.replaceChildren();
    }

    // Populate exec brother dropdown
    let execBrotherSelect = document.getElementById('exec-brother');
    execBrotherSelect.innerHTML = '<option value="">Select brother</option>';
    for (const bro of brothersSnap.docs) {
      const brother = bro.data();
      const option = document.createElement('option');
      option.value = bro.id;
      option.textContent = brother.name;
      execBrotherSelect.appendChild(option);
    }
  } catch (error) {
    console.error('Load brothers error:', error);
  }
}

window.manageClassMembers = classId => {
  selectedClassFilter = classId;
  const brothersTabButton = document.getElementById('brothers-tab-button');
  window.switchAdminTab(brothersTabButton, 'brothers');
  document.getElementById('brother-class').value = classId;
  loadBrothers();
};

window.showAllBrothers = () => {
  selectedClassFilter = null;
  loadBrothers();
};

window.previewBrotherPhoto = () => {
  const file = document.getElementById('brother-photo').files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const preview = document.getElementById('brother-photo-preview');
      preview.src = e.target.result;
      preview.style.display = 'block';
    };
    reader.readAsDataURL(file);
  }
};

async function profilePhotoDataUrl(file) {
  const bitmap = await createImageBitmap(file);
  const maxDimension = 900;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let quality = 0.78;
  let blob;
  do {
    blob = await new Promise((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('Unable to process profile picture.')), 'image/jpeg', quality);
    });
    quality -= 0.08;
  } while (blob.size > 500 * 1024 && quality >= 0.38);

  if (blob.size > 500 * 1024) {
    throw new Error('This image is still too large after compression. Please choose a smaller picture.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Unable to read the profile picture.'));
    reader.readAsDataURL(blob);
  });
}

window.addEditBrother = async () => {
  const name = document.getElementById('brother-name').value.trim();
  const classId = document.getElementById('brother-class').value;
  const major = document.getElementById('brother-major').value.trim();
  const email = document.getElementById('brother-email').value.trim();
  const status = document.getElementById('brother-status').value;
  const execRole = document.getElementById('brother-exec-role').value;
  const photoFile = document.getElementById('brother-photo').files[0];

  if (!name || !classId) {
    alert('Name and class are required.');
    return;
  }

  try {
    let photoUrl;

    // Store a compressed image directly in Firestore so this works on the
    // no-cost Firebase plan without enabling Cloud Storage.
    if (photoFile) {
      photoUrl = await profilePhotoDataUrl(photoFile);
    }

    const brotherData = {
      name,
      classId,
      major,
      email,
      status,
      execRole: execRole || null,
      updatedAt: new Date()
    };

    // Do not erase an existing photo when editing without a new upload.
    if (photoUrl) brotherData.photoUrl = photoUrl;
    if (!currentEditingBrotherId && !photoUrl) brotherData.photoUrl = null;

    if (currentEditingBrotherId) {
      // Update existing
      await updateDoc(doc(db, 'brothers', currentEditingBrotherId), brotherData);
      alert('Brother updated!');
      currentEditingBrotherId = null;
    } else {
      // Add new
      brotherData.createdAt = new Date();
      await addDoc(collection(db, 'brothers'), brotherData);
      alert('Brother added!');
    }

    clearBrotherForm();
    loadBrothers();
    loadExecBoard();
  } catch (error) {
    console.error('Add/edit brother error:', error);
    alert(`Error: ${error.message}`);
  }
};

window.editBrother = async (brotherId) => {
  try {
    const brotherDoc = await getDoc(doc(db, 'brothers', brotherId));
    if (brotherDoc.exists()) {
      const brother = brotherDoc.data();
      currentEditingBrotherId = brotherId;

      document.getElementById('brother-name').value = brother.name;
      document.getElementById('brother-class').value = brother.classId;
      document.getElementById('brother-major').value = brother.major || '';
      document.getElementById('brother-email').value = brother.email || '';
      document.getElementById('brother-status').value = brother.status || 'active';
      document.getElementById('brother-exec-role').value = brother.execRole || '';

      if (brother.photoUrl) {
        const preview = document.getElementById('brother-photo-preview');
        preview.src = brother.photoUrl;
        preview.style.display = 'block';
      }

      // Scroll to form
      document.querySelector('.admin-form').scrollIntoView({ behavior: 'smooth' });
    }
  } catch (error) {
    console.error('Edit brother error:', error);
  }
};

window.deleteBrother = async (brotherId) => {
  if (!confirm('Are you sure you want to delete this brother?')) return;

  try {
    await deleteDoc(doc(db, 'brothers', brotherId));
    loadBrothers();
    loadExecBoard();
    alert('Brother deleted!');
  } catch (error) {
    console.error('Delete brother error:', error);
    alert(`Error: ${error.message}`);
  }
};

window.clearBrotherForm = () => {
  currentEditingBrotherId = null;
  document.getElementById('brother-name').value = '';
  document.getElementById('brother-class').value = '';
  document.getElementById('brother-major').value = '';
  document.getElementById('brother-email').value = '';
  document.getElementById('brother-status').value = 'active';
  document.getElementById('brother-exec-role').value = '';
  document.getElementById('brother-photo').value = '';
  document.getElementById('brother-photo-preview').style.display = 'none';
};

// ── Exec Board ───────────────────────────────
async function loadExecBoard() {
  try {
    const execSnap = await getDocs(collection(db, 'brothers'));
    let html = '';

    const positionOrder = ['President', 'VP Internal', 'VP External', 'VP Communications', 'VP Membership', 'VP Finance'];
    const execMembers = [];

    for (const bro of execSnap.docs) {
      const brother = bro.data();
      if (!brother.execRole) continue;
      execMembers.push({ id: bro.id, ...brother });
    }

    if (!execMembers.length && auth.currentUser?.email === ADMIN_EMAIL) {
      const brothersByName = new Map(execSnap.docs.map(brotherDoc => [
        normalizedName(brotherDoc.data().name),
        brotherDoc
      ]));
      await Promise.all(INITIAL_EXEC_BOARD.map(member => {
        const brotherDoc = brothersByName.get(normalizedName(member.name));
        if (!brotherDoc) return Promise.resolve();
        return updateDoc(doc(db, 'brothers', brotherDoc.id), {
          execRole: member.role,
          updatedAt: new Date()
        });
      }));
      return loadExecBoard();
    }

    // Sort by position order
    execMembers.sort((a, b) => positionOrder.indexOf(a.execRole) - positionOrder.indexOf(b.execRole));

    for (const member of execMembers) {
      const photoUrl = member.photoUrl || EXEC_LOCAL_PHOTOS[normalizedName(member.name)];
      html += `
        <div class="admin-list-item">
          <div>${member.execRole}</div>
          <div>${member.name}</div>
          <div>${photoUrl
            ? `<img src="${photoUrl}" alt="${member.name}" style="width:56px;height:56px;border-radius:50%;object-fit:cover;object-position:center 20%;">`
            : '<span style="color:#777;">No picture</span>'}</div>
          <div class="admin-list-actions">
            <button class="admin-list-btn" onclick="editExecMember('${member.id}')">Edit board entry</button>
            <button class="admin-list-btn delete" onclick="removeExecRole('${member.id}')">Remove</button>
          </div>
        </div>
      `;
    }

    document.getElementById('exec-list').innerHTML = html || '<div class="admin-empty-state"><p>No exec members assigned yet.</p></div>';
  } catch (error) {
    console.error('Load exec board error:', error);
  }
}

window.assignExecRole = async () => {
  const position = document.getElementById('exec-position').value;
  const brotherId = document.getElementById('exec-brother').value;
  const photoFile = document.getElementById('exec-photo').files[0];
  const execBio = document.getElementById('exec-description').value.trim();
  const saveStatus = document.getElementById('exec-save-status');

  if (!position || !brotherId) {
    alert('Please select both position and brother.');
    return;
  }

  const assignButton = document.getElementById('assign-exec-button');
  assignButton.disabled = true;
  assignButton.textContent = 'Saving...';
  saveStatus.textContent = '';

  try {
    const currentPositionSnap = await getDocs(query(
      collection(db, 'brothers'),
      where('execRole', '==', position)
    ));
    await Promise.all(currentPositionSnap.docs
      .filter(memberDoc => memberDoc.id !== brotherId)
      .map(memberDoc => updateDoc(doc(db, 'brothers', memberDoc.id), {
        execRole: null,
        updatedAt: new Date()
      })));

    const updates = {
      execRole: position,
      execBio,
      updatedAt: new Date()
    };
    assignButton.textContent = 'Updating board...';
    await updateDoc(doc(db, 'brothers', brotherId), updates);

    document.getElementById('exec-position').value = '';
    document.getElementById('exec-brother').value = '';
    document.getElementById('exec-photo').value = '';
    document.getElementById('exec-description').value = '';
    saveStatus.textContent = photoFile ? 'Position saved. Uploading photo…' : 'Saved successfully.';
    // Saving is complete at this point. Refresh the visible board without
    // blocking the form on another download of the brothers collection.
    loadExecBoard().catch(error => console.error('Background exec refresh error:', error));

    if (photoFile) {
      (async () => {
        try {
          const photoUrl = await profilePhotoDataUrl(photoFile);
          await updateDoc(doc(db, 'brothers', brotherId), { photoUrl, updatedAt: new Date() });
          saveStatus.style.color = '#2ecc71';
          saveStatus.textContent = 'Photo uploaded successfully.';
          loadExecBoard().catch(error => console.error('Background exec refresh error:', error));
        } catch (photoError) {
          console.error('Executive photo upload error:', photoError);
          saveStatus.style.color = '#ffb347';
          saveStatus.textContent = `Position saved, but photo upload failed: ${photoError.message}`;
        }
      })();
    } else {
      setTimeout(() => {
        if (saveStatus.textContent === 'Saved successfully.') saveStatus.textContent = '';
      }, 4000);
    }
  } catch (error) {
    console.error('Assign exec role error:', error);
    saveStatus.style.color = '#ff6666';
    saveStatus.textContent = `Error: ${error.message}`;
  } finally {
    assignButton.disabled = false;
    assignButton.textContent = 'Assign Position';
    if (!saveStatus.textContent.startsWith('Error:')) saveStatus.style.color = '#2ecc71';
  }
};

window.loadExecMemberDetails = async () => {
  const brotherId = document.getElementById('exec-brother').value;
  if (!brotherId) {
    document.getElementById('exec-description').value = '';
    return;
  }
  const brotherDoc = await getDoc(doc(db, 'brothers', brotherId));
  if (!brotherDoc.exists()) return;
  const brother = brotherDoc.data();
  document.getElementById('exec-description').value = brother.execBio || '';
};

window.editExecMember = async brotherId => {
  document.getElementById('exec-brother').value = brotherId;
  const brotherDoc = await getDoc(doc(db, 'brothers', brotherId));
  if (brotherDoc.exists()) {
    const brother = brotherDoc.data();
    document.getElementById('exec-position').value = brother.execRole || '';
    document.getElementById('exec-description').value = brother.execBio || '';
  }
  document.getElementById('exec-position').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.removeExecRole = async (brotherId) => {
  if (!confirm('Remove exec role from this brother?')) return;

  try {
    await updateDoc(doc(db, 'brothers', brotherId), {
      execRole: null,
      updatedAt: new Date()
    });

    loadExecBoard();
    alert('Exec role removed!');
  } catch (error) {
    console.error('Remove exec role error:', error);
    alert(`Error: ${error.message}`);
  }
};

// ── Recruitment Events ──────────────────────
async function loadEvents() {
  try {
    const [eventsSnap, statusDoc] = await Promise.all([
      getDocs(collection(db, 'recruitment_events')),
      getDoc(doc(db, 'settings', 'recruitment'))
    ]);
    const events = eventsSnap.docs
      .map(eventDoc => ({ id: eventDoc.id, ...eventDoc.data() }))
      .sort((a, b) => `${a.date || ''}T${a.time || ''}`.localeCompare(`${b.date || ''}T${b.time || ''}`));
    document.getElementById('recruitment-ended').checked = statusDoc.exists() && statusDoc.data().ended === true;
    const list = document.getElementById('events-list');
    list.innerHTML = events.map(event => `
      <div class="admin-list-item">
        <div>${event.title || 'Untitled event'}</div>
        <div>${event.date || 'No date'} · ${event.time || 'No time'}</div>
        <div>${event.room || 'Room TBD'} · ${event.type || 'Recruitment'}</div>
        <div class="admin-list-actions">
          <button class="admin-list-btn" onclick="editEvent('${event.id}')">Edit</button>
          <button class="admin-list-btn delete" onclick="deleteEvent('${event.id}')">Delete</button>
        </div>
      </div>`).join('') || '<div class="admin-empty-state"><p>No recruiting events added yet.</p></div>';
  } catch (error) {
    console.error('Load events error:', error);
  }
}

window.saveEvent = async () => {
  const eventData = {
    title: document.getElementById('event-title').value.trim(),
    type: document.getElementById('event-type').value,
    room: document.getElementById('event-room').value.trim(),
    date: document.getElementById('event-date').value,
    time: document.getElementById('event-time').value,
    description: document.getElementById('event-description').value.trim(),
    updatedAt: new Date()
  };
  if (!eventData.title || !eventData.date || !eventData.time) {
    alert('Event name, date, and time are required.');
    return;
  }
  try {
    if (currentEditingEventId) {
      await updateDoc(doc(db, 'recruitment_events', currentEditingEventId), eventData);
    } else {
      eventData.createdAt = new Date();
      await addDoc(collection(db, 'recruitment_events'), eventData);
    }
    clearEventForm();
    await loadEvents();
    alert('Event saved!');
  } catch (error) {
    alert(`Error: ${error.message}`);
  }
};

window.editEvent = async eventId => {
  const eventDoc = await getDoc(doc(db, 'recruitment_events', eventId));
  if (!eventDoc.exists()) return;
  const event = eventDoc.data();
  currentEditingEventId = eventId;
  document.getElementById('event-title').value = event.title || '';
  document.getElementById('event-type').value = event.type || 'Recruitment';
  document.getElementById('event-room').value = event.room || '';
  document.getElementById('event-date').value = event.date || '';
  document.getElementById('event-time').value = event.time || '';
  document.getElementById('event-description').value = event.description || '';
  document.getElementById('event-title').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.clearEventForm = () => {
  currentEditingEventId = null;
  ['event-title', 'event-room', 'event-date', 'event-time', 'event-description'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('event-type').value = 'Recruitment';
};

window.deleteEvent = async eventId => {
  if (!confirm('Delete this recruiting event?')) return;
  try {
    await deleteDoc(doc(db, 'recruitment_events', eventId));
    await loadEvents();
  } catch (error) {
    alert(`Error: ${error.message}`);
  }
};

window.saveRecruitmentStatus = async () => {
  try {
    await setDoc(doc(db, 'settings', 'recruitment'), {
      ended: document.getElementById('recruitment-ended').checked,
      updatedAt: new Date()
    }, { merge: true });
    alert('Recruitment status updated!');
  } catch (error) {
    alert(`Error: ${error.message}`);
  }
};

// ── Settings ─────────────────────────────────
async function loadSettings() {
  try {
    const settingsDoc = await getDoc(doc(db, 'settings', 'portal'));
    const settings = settingsDoc.exists() ? settingsDoc.data() : {};
    driveLinksCache = Array.isArray(settings.driveLinks)
      ? settings.driveLinks
      : [...DEFAULT_DRIVE_LINKS];
    renderDriveLinksAdmin();
  } catch (error) {
    console.error('Load settings error:', error);
  }
}

function renderDriveLinksAdmin() {
  const list = document.getElementById('drive-links-list');
  list.replaceChildren();
  driveLinksCache.forEach((link, index) => {
    const row = document.createElement('div');
    row.className = 'admin-list-item';
    const title = document.createElement('div');
    title.textContent = link.title;
    const url = document.createElement('div');
    const anchor = document.createElement('a');
    anchor.href = link.url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.textContent = 'Open folder ↗';
    anchor.style.color = '#b88600';
    url.appendChild(anchor);
    const placement = document.createElement('div');
    placement.textContent = index === driveLinksCache.length - 1 ? 'Large preview' : 'Chapter Highlights';
    const actions = document.createElement('div');
    actions.className = 'admin-list-actions';
    const remove = document.createElement('button');
    remove.className = 'admin-list-btn delete';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => deleteDriveLink(link.id));
    actions.appendChild(remove);
    row.append(title, url, placement, actions);
    list.appendChild(row);
  });
  if (!driveLinksCache.length) list.innerHTML = '<div class="admin-empty-state"><p>No Google Drive links added.</p></div>';
}

async function persistDriveLinks() {
  await setDoc(doc(db, 'settings', 'portal'), {
    driveLinks: driveLinksCache,
    updatedAt: new Date()
  }, { merge: true });
}

window.addDriveLink = async () => {
  const title = document.getElementById('drive-link-title').value.trim();
  const url = document.getElementById('google-drive-link').value.trim();

  if (!title || !url) {
    alert('Enter both an album title and a Google Drive folder link.');
    return;
  }

  try {
    new URL(url);
    driveLinksCache.push({ id: `${Date.now()}`, title, url });
    await persistDriveLinks();
    document.getElementById('drive-link-title').value = '';
    document.getElementById('google-drive-link').value = '';
    renderDriveLinksAdmin();
    alert('Drive link added!');
  } catch (error) {
    console.error('Add Drive link error:', error);
    alert(`Error: ${error.message}`);
  }
};

window.deleteDriveLink = async id => {
  if (!confirm('Delete this Google Drive link?')) return;
  const previousLinks = [...driveLinksCache];
  driveLinksCache = driveLinksCache.filter(link => link.id !== id);
  try {
    await persistDriveLinks();
    renderDriveLinksAdmin();
  } catch (error) {
    driveLinksCache = previousLinks;
    alert(`Error: ${error.message}`);
  }
};

// ── Initialize ───────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  // Executives arriving through the shared Chapter Login have already passed
  // the hard-coded password gate during this browser session.
  if (sessionStorage.getItem('pgnAdminAccess') === 'granted') {
    openAdminPanel();
  }

  const passField = document.getElementById('admin-password');
  if (passField) {
    passField.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && typeof window.adminLogin === 'function') window.adminLogin();
    });
  }
});

onAuthStateChanged(auth, (user) => {
  if (user?.email === ADMIN_EMAIL) {
    openAdminPanel();
  } else if (user) {
    document.getElementById('admin-login-error').textContent = 'This account is not authorized for the admin panel.';
    document.getElementById('admin-login-error').classList.add('show');
    signOut(auth);
  }
});

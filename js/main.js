// ============================================
// PGN UTD — main.js
// ============================================

// ── Portal Tabs ──────────────────────────────
window.switchTab = function (btn, tabId) {
  document.querySelectorAll('.portal-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.portal-tab-content').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(tabId).classList.add('active');
};

// ── Lineage Accordion ────────────────────────
window.toggleClass = function (header) {
  const members = header.nextElementSibling;
  const toggle = header.querySelector('.class-toggle');
  const isOpen = members.classList.toggle('open');
  toggle.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
  header.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
};

window.toggleChapterDropdown = function (btn) {
  const body = btn.nextElementSibling;
  const toggle = btn.querySelector('.chapter-dropdown-toggle');
  const isOpen = body.classList.toggle('open');
  if (toggle) toggle.style.transform = isOpen ? 'rotate(180deg)' : 'rotate(0deg)';
  btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
};

// ── Interest Form ────────────────────────────
window.handleSubmit = function () {
  const btn = document.querySelector('.submit-btn');
  const confirm = document.getElementById('submit-confirm');
  btn.style.display = 'none';
  confirm.style.display = 'block';
};

window.handleContactSubmit = function () {
  const btn = document.getElementById('contact-send-btn');
  const confirm = document.getElementById('contact-submit-confirm');
  if (!btn || !confirm) return;
  btn.style.display = 'none';
  confirm.style.display = 'block';
};

// ── Event Listeners ──────────────────────────
document.addEventListener('DOMContentLoaded', function () {
  // Build one accessible mobile menu for every page without duplicating markup.
  const nav = document.querySelector('nav');
  const navLinks = nav && nav.querySelector('.nav-links');
  if (nav && navLinks && !nav.querySelector('.nav-toggle')) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle';
    toggle.setAttribute('aria-label', 'Open navigation menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<span></span><span></span><span></span>';
    nav.insertBefore(toggle, navLinks);

    const closeMenu = () => {
      nav.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open navigation menu');
    };

    toggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    });
    navLinks.addEventListener('click', (event) => {
      if (event.target.closest('a')) closeMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMenu();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 850) closeMenu();
    });
  }

  const passField = document.getElementById('portal-pass');
  if (passField) {
    passField.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && typeof window.attemptLogin === 'function') window.attemptLogin();
    });
  }
});

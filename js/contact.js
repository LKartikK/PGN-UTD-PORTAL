// ============================================
// PGN UTD — EmailJS contact form
// ============================================

const EMAILJS_ENDPOINT = 'https://api.emailjs.com/api/v1.0/email/send';
const EMAILJS_SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID;
const EMAILJS_TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
const EMAILJS_PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

function setFormMessage(message) {
  const status = document.getElementById('contact-form-status');
  status.textContent = message;
  status.className = 'contact-form-status error';
  status.style.display = 'block';
}

window.handleContactSubmit = async function () {
  const nameInput = document.getElementById('contact-name');
  const emailInput = document.getElementById('contact-email');
  const messageInput = document.getElementById('contact-message');
  const button = document.getElementById('contact-send-btn');
  const confirmation = document.getElementById('contact-submit-confirm');
  const status = document.getElementById('contact-form-status');
  const name = nameInput.value.trim();
  const email = emailInput.value.trim();
  const message = messageInput.value.trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  status.style.display = 'none';
  confirmation.style.display = 'none';

  if (!name || !email || !message) {
    setFormMessage('Please fill in all fields.');
    return;
  }

  if (!emailPattern.test(email)) {
    setFormMessage('Please enter a valid email address.');
    return;
  }

  if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) {
    setFormMessage('Email is not configured yet. Please contact vpcommunicationpgnutd@gmail.com.');
    console.error('Missing one or more VITE_EMAILJS_* environment variables.');
    return;
  }

  button.disabled = true;
  button.textContent = 'Sending…';

  try {
    const response = await fetch(EMAILJS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        template_params: {
          from_name: name,
          from_email: email,
          reply_to: email,
          message,
          to_email: 'vpcommunicationpgnutd@gmail.com'
        }
      })
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(details || `EmailJS returned ${response.status}`);
    }

    nameInput.value = '';
    emailInput.value = '';
    messageInput.value = '';
    confirmation.style.display = 'block';
  } catch (error) {
    console.error('EmailJS contact error:', error);
    setFormMessage('Your message could not be sent. Please try again or email us directly.');
  } finally {
    button.disabled = false;
    button.textContent = 'Send message →';
  }
};

# Quick Setup Checklist

Follow these steps in order to enable email notifications for contact form submissions.

## ⚡ Quick Steps

### 1. Get SendGrid API Key (2 minutes)
- [ ] Go to https://sendgrid.com and create free account
- [ ] Create API Key: Settings → API Keys → Create API Key
- [ ] Copy the key (starts with `SG.`)

### 2. Deploy Cloud Functions (5 minutes)
```bash
# Install Firebase CLI if needed
npm install -g firebase-tools

# Login to Firebase
firebase login

# Set environment variable
firebase functions:config:set sendgrid.api_key="SG.YOUR_KEY_HERE"

# Deploy functions
firebase deploy --only functions
```

### 3. Update Firebase Rules (1 minute)
- [ ] Go to https://console.firebase.google.com/project/pgn-utd-portal/firestore/rules
- [ ] Copy rules from FIREBASE_SETUP.md (Step 1)
- [ ] Click "Publish"

### 4. Test It (1 minute)
- [ ] Visit http://localhost:5174/contact.html
- [ ] Submit test form
- [ ] Check emails (admin email and your email)

## ✅ That's it!

Contact form submissions will now:
- Send data to Firebase
- Trigger Cloud Function
- Send email to: vpcommunicationpgnutd@gmail.com
- Send confirmation to submitter

## 🐛 Issues?

Check `FIREBASE_SETUP.md` for troubleshooting section.

# Brothers Portal & Admin Setup

The portals use Firebase Authentication. Passwords must not be stored in
Firestore, so you do not need to create `masterPassword` or `execPassword`
fields.

## 1. Enable sign-in

1. Open the `pgn-utd-portal` project in Firebase Console.
2. Go to **Authentication → Sign-in method**.
3. Enable **Email/Password**.

## 2. Create the two users

Under **Authentication → Users**, create:

- `portal@pgnutd.org`: set its password to the value of `PORTAL_PASSWORD` in
  `portal.html` (currently `pgnutd2025`).
- `vpcommunicationpgnutd@gmail.com`: set its password to the value of
  `ADMIN_PASSWORD` in `js/admin.js` (currently `pgnutd2024`).

The member account can open the Brothers Portal. Only the exact executive email
above can write through the admin panel.

## 3. Deploy the included rules

From this project directory:

```bash
firebase login
firebase use pgn-utd-portal
firebase deploy --only firestore:rules,storage
```

The rules are in `firestore.rules` and `storage.rules`. They allow the public
site to display chapter lineage, authenticated brothers to access portal
settings and photos, and the executive account to manage data.

## 4. Use the shared login

- Open `/portal.html` for both brothers and executives.
- `pgnutd2025` opens the Brothers Portal.
- `pgnutd2024` stays in the Brothers Portal and adds an **Admin Controls** tab.
- `/admin.html` retains its direct password form as a fallback.
- Add classes before adding brothers, then assign each brother to a class.
- To change the member password, update `PORTAL_PASSWORD` in `portal.html` and
  set the Firebase portal user's password to the exact same value.
- To change the executive password, update `ADMIN_PASSWORD` in `js/admin.js`
  and set the Firebase executive user's password to the exact same value.

If the official executive email changes, update it in `admin.html`,
`js/admin.js`, `firestore.rules`, and `storage.rules`, then deploy again.

## Troubleshooting

- **Login is not enabled:** Email/Password authentication has not been enabled.
- **Missing or insufficient permissions:** deploy the included rules and confirm
  the signed-in admin email matches exactly.
- **No active brothers found:** add records in Admin and leave their status as
  `active`. Older records without a status are also displayed.
- **Photo upload fails:** deploy `storage.rules`; images must be under 5 MB.

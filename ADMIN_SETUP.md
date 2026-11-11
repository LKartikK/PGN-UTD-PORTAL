# Brothers Portal & Admin Setup

The portal and admin panel verify passwords with Firebase Authentication.
Passwords must never be stored in browser code, frontend environment variables,
or Firestore.

## Accounts

Enable Email/Password sign-in in the Firebase project `pgn-utd-portal` and create:

- Member: `portal@pgnutd.org`
- Executive: `vpcommunicationpgnutd@gmail.com`

Set a unique, strong password for each account in Firebase Authentication.
Share these privately with the appropriate chapter members. Future password
changes require no code changes or rebuild.

## Login

On `/portal.html`, select Brother or Executive and enter that account's password.
Executives receive an Admin Controls tab after Firebase verifies their login.
`/admin.html` also accepts the executive password directly.

## Deploy

Run `npm run build` and deploy the site. Deploy the included Firestore and
Storage rules with `firebase deploy --only firestore:rules,storage`.
Only the executive email may write protected data. If it changes, update it
in the portal, admin script, and rules, then redeploy.

## Previously exposed passwords

Rotate any passwords previously committed to Git, remove legacy
`masterPassword` and `execPassword` fields from the `settings/portal` Firestore
document if present, and review Git history before making the repository public.
New passwords must never be committed. Deploy the rebuilt site after rotation.

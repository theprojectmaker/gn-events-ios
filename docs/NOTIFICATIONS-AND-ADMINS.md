# New-post notifications and admins (Swift app)

## What happens
- When a post goes live (an admin posts it, or approves someone else's), the server sends a
  notification to every phone that turned on Settings > Notifications > New posts. It goes through
  Expo's free push service (`exp.host`), so the server needs no Apple key of its own.
- The notification shows the post's title, "New event · date · time" and the first lines of the text.
  `swift/NotificationService/` adds the flyer picture: small in the banner, full size when you press
  and hold it. Tapping it opens the post.
- Admins can star a post (star button on the post page). Starred posts show "Important" and come first.
- Each new post saves the poster's name (`author`); an admin's name shows in bold (`authorAdmin`).

## Admins
- There is no admin code box in the Swift app any more. An account is an admin when its email is on
  the list AND was confirmed with Sign in with Apple (Settings > account > Continue with Apple, choose
  Share My Email). Typing an email into an account proves nothing, so that alone is never enough.
- Add someone: `node scripts/add-admin.mjs someone@example.com`, commit, then redeploy the server.
  The list (`server/admins.json`) holds SHA-256 hashes, because this repo is public.
- Remove: `node scripts/add-admin.mjs --remove someone@example.com`, commit, redeploy.
- The old admin code still works for the old app and for phones that already had it.

## One-time setup on the PC (needed before notifications work)
1. Deploy the server (`server/`), as usual. Until then the app's new parts get "not found" and
   nothing breaks.
2. Give Expo an Apple push key for the app: `npx eas-cli@latest credentials -p ios`, pick the
   production profile, then "Push Notifications: Manage your Apple Push Notifications Key" >
   "Set up a Push Notification key" and let it create one (it asks you to log in to Apple).
3. Run the TestFlight workflow. Automatic signing turns on Push Notifications and Sign in with Apple
   for the App ID and makes a signing profile for the NotificationService extension
   (com.solyapps.gnevents.NotificationService).

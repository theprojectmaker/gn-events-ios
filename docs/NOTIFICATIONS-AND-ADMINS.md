# New-post notifications and admins (Swift app)

## What happens
- New-post notifications are made on the phone itself, the same way the old app's reminders were:
  no push key, no Expo push setup, nothing on the server. iOS wakes the app every so often
  (background app refresh, `swift/GNEvents/Model/NewPosts.swift`); it reads `/api/posts` and
  notifies about live posts it hasn't seen yet (at most three at once). Posts you already saw in the
  app never notify. Timing is up to iOS: usually within the hour, sooner for apps opened often.
- The notification shows the post's title, "New event · date · time" and the first lines of the text,
  with a small copy of the flyer attached (press and hold to see it big). Tapping it opens the post.
- Turned on in Settings > Notifications > New posts (on by default; iOS asks once after the welcome).
- Debug builds: launch with `-testNewPost` to forget the newest post and notify about it.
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

## One-time setup on the PC
1. Deploy the server (`server/`), as usual. This turns on admins, author names and stars. Until
   then those parts get "not found" and nothing breaks. Notifications need no server change.
2. Run the TestFlight workflow. Automatic signing turns on Sign in with Apple for the App ID.

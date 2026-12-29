# Tic Tac Toe

Play against the computer or a friend on the same device. Pick X or O and play a best-of-3, 5 or 7 series. The opening move alternates each round.

Open `index.html` in a browser. No installation needed.

English · বাংলা · Русский

Private online rooms are still in development.

Created by Niloy

### Online setup
Use a dedicated Firebase project. Enable anonymous sign-in and Realtime Database, deploy `database.rules.json`, then assign the public Web app configuration (including `databaseURL`) to `window.firebaseConfig` in `firebase-config.js`. Serve over HTTPS. Test with two separate browsers.

Rooms expire after one hour. Leaving deletes the room for both players. Abandoned records can remain if both browsers close before cleanup.

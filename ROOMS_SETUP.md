# Public multiplayer room browser setup

The game now has the public/private room controls and a live public-room list. PeerJS Cloud handles the live racing connection, but it does not automatically provide a public room directory. Firebase Realtime Database is used only to publish room codes, player counts and map names.

## 1. Create a Firebase project

1. Open the [Firebase Console](https://console.firebase.google.com/) and create a project.
2. In Project settings, add a **Web app**. You do not need to enable Firebase Hosting.
3. Copy the web app configuration values: `apiKey`, `authDomain`, `projectId` and `appId`.

## 2. Enable anonymous sign-in

In Firebase Console, open **Authentication → Sign-in method**, enable **Anonymous**, and save.

## 3. Create Realtime Database

Open **Build → Realtime Database → Create Database**. Choose a location and create it. Copy the database URL shown on the database page. It looks similar to:

`https://your-project-default-rtdb.europe-west1.firebasedatabase.app`

## 4. Set the database security rules

In Realtime Database → **Rules**, replace the rules with:

```json
{
  "rules": {
    "rooms": {
      ".read": "auth != null",
      "$roomCode": {
        ".write": "auth != null && ((!data.exists() && newData.child('owner').val() === auth.uid) || (data.exists() && data.child('owner').val() === auth.uid))",
        ".validate": "newData.hasChildren(['owner', 'visibility', 'players', 'track', 'updatedAt'])",
        "owner": {
          ".validate": "newData.isString() && newData.val() === auth.uid"
        },
        "visibility": {
          ".validate": "newData.val() === 'public' || newData.val() === 'private'"
        },
        "players": {
          ".validate": "newData.isNumber() && newData.val() >= 1 && newData.val() <= 6"
        },
        "track": {
          ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 8"
        },
        "updatedAt": {
          ".validate": "newData.isNumber()"
        }
      }
    }
  }
}
```

These rules require an anonymous signed-in user to read the public room list. A room entry can only be created, updated or removed by the user who owns it.

## 5. Add your Firebase values to the game

Open `index.html` in this repository. Find the `FIREBASE_CONFIG` object near the top of the JavaScript and replace the five `PASTE_...` values with the values from your Firebase web app and database page:

- `apiKey` → `apiKey`
- `authDomain` → `authDomain`
- `databaseURL` → your Realtime Database URL
- `projectId` → `projectId`
- `appId` → `appId`

Save the file and commit the change. The Firebase web API key is intended to be included in client-side app configuration; the database security rules above protect the room directory.

## How it works

- **Private** rooms are not written to the directory. Players join them with the six-digit room code.
- **Public** rooms appear in the lobby with their active player count and current map.
- A host heartbeat refreshes the listing. The room entry is also scheduled for removal when the host disconnects.
- If Firebase has not been configured yet, private rooms and manual six-digit joining still work, but public discovery remains unavailable.

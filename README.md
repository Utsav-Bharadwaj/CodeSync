# CodeSync

A collaborative code editor for pair programming and interview practice. Open a private room, invite a registered editor, and work on the same document while keeping each person's test input and output private.

## Try it locally

Use Node.js 26 and npm 11. Run these commands from the repository root.

```sh
npm ci --prefix client
npm ci --prefix server
npm run build --prefix client
npm start --prefix server
```

Open [CodeSync](http://127.0.0.1:5173/). Express serves the compiled React app and the API on one port. Local data persists in the ignored server/.pglite directory. Rebuild the client after frontend changes.

## Two-minute demo

1. Register two test accounts in separate browser profiles. Create a room from the first account.
2. Under **Manage editors**, grant access to the second account. Refresh **My rooms** in the other profile.
3. Edit the same line from both profiles. Watch the named cursors and check that the text converges.
4. Choose Python, write a program that reads a number and adds one, enter 41 in **Custom input**, then click **Run**. Only that tab should show 42.
5. Send a chat message, reconnect and check the history. Remove the editor and confirm that the second profile cannot reopen the room.

## Architecture

```mermaid
flowchart TD
  A["React and Monaco"] -->|Accounts and rooms| B["Express API"]
  A <-->|Yjs updates and presence| C["Socket.IO"]
  A -->|Run snapshot| D["Web Worker and QuickJS"]
  D -->|Local output| A
  B --> E[(PostgreSQL or local PGlite)]
  C --> E
```

- **Editing** uses Yjs for concurrent document changes. Socket.IO transports updates, chat and cursor positions. The server serializes writes within a room and checks the stored version before committing.
- **Access** uses scrypt password verification and expiring HTTP-only session cookies. The server checks membership on join and before writes. Removing an editor disconnects their active room sockets.
- **Execution** runs on demand in a browser worker. JavaScript runs in QuickJS, Python uses Skulpt, C and C++ use JSCPP, and Java uses java2js with a small input adapter. These support practice programs with limited libraries and can differ from native compilers. Execution has a five-second budget.
- **Storage** keeps the latest text, language and Yjs state together. Recent chat is replayed on join. Online presence and cursors are transient.

## Verify

```sh
npm test --prefix client
npm test --prefix server
```

The tests cover input and output for five languages, timeout and output limits, cursor anchors, account isolation, storage migration, concurrent editing, chat, reconnection, revocation and production origin checks.

## Deployment and limits

[Deployment guide](docs/deploy.md) · [User guide](docs/guide.md) · [Dependency notes](docs/dependencies.md)

Use one server instance. Socket memberships and per-room write queues live in memory. The demo accepts registrations, uses email as an unverified identifier and has no password recovery. Only invite accounts you recognise. Use sample code and disposable test data. Do not rely on the browser runner for grading or running untrusted workloads.

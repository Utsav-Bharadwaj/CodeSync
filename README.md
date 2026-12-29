# CodeSync | Real-time collaborative code editor

[Live demo](https://codesync-yo86.onrender.com/) · [How an edit is saved](docs/design.md) · [Local setup](#try-it-locally) · [Run tests](#verify)

Two people can edit the same program, see each other’s cursors and chat in a private room. Each person can run the shared code with their own test input. The input and output stay in that browser tab.

**React · Monaco Editor · Node.js · Express · Socket.IO · Yjs · PostgreSQL**

## Two-minute demo

Open the [demo](https://codesync-yo86.onrender.com/) in a regular window and a private window. Register a different test account in each. Use sample data and unique test passwords. The free server may take a moment to wake up.

| Step | Room owner | Second editor |
| --- | --- | --- |
| 1 | Select **New room** and copy the ID. | Paste the full ID into **Open by ID** and choose **Request access**. |
| 2 | Check the requester’s identity and choose **Approve**. | Wait for the approval, then select **Open room**. |
| 3 | Choose Python and type the first line below. | Type the second line. Watch both cursors move. |
| 4 | Run with **Custom input** set to 41. Expect 42. | Run with 9. Expect 10. Compare the two consoles. |
| 5 | Remove the editor under **Manage editors**. | Check that the live session ends and the room cannot be reopened. |

```python
number = int(input())
print(number + 1)
```

The room ID lets someone request access. Only the owner can grant it. Emails are unverified, so confirm the requester’s identity separately.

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

## Try it locally

Use Node.js 26 and npm 11. Run these commands from the repository root.

```sh
npm ci --prefix client
npm ci --prefix server
npm run build --prefix client
npm start --prefix server
```

Open [CodeSync](http://127.0.0.1:5173/). Express serves the compiled React app and the API on one port. Local data persists in the ignored server/.pglite directory. Rebuild the client after frontend changes.

## Verify

```sh
npm test --prefix client
npm test --prefix server
```

The tests cover input and output for five languages, timeout and output limits, cursor anchors, account isolation, approval and denial of access requests, storage migration, concurrent editing, chat, reconnection, revocation and production origin checks.

## Deployment and limits

[Deployment guide](docs/deploy.md) · [User guide](docs/guide.md) · [Dependency notes](docs/dependencies.md)

Use one server instance. Socket memberships and per-room write queues live in memory. The demo accepts registrations, uses email as an unverified identifier and has no password recovery. Only invite accounts you recognise. Use sample code and disposable test data. Do not rely on the browser runner for grading or running untrusted workloads.

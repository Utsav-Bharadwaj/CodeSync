# How CodeSync handles simultaneous edits

[Back to CodeSync](../README.md)

Suppose two people start with a blank document. One types a function while the other adds a comment. Saving each browser’s entire text independently could erase whichever change reached the server first. CodeSync sends Yjs updates so both changes can survive. The resulting text can still be invalid code. Agreement on the text and correctness of the program are separate concerns.

## Follow one keystroke

1. [Editor.jsx](../client/Editor.jsx) translates Monaco changes into edits on a shared Yjs text object. [cursors.js](../client/cursors.js) anchors cursors relative to document content so insertions before a cursor can shift it.
2. [Live.jsx](../client/Live.jsx) collects local updates. It merges the current batch, sends it over Socket.IO and keeps it pending until acknowledged. New keystrokes during the round trip belong to the next batch.
3. [live.js](../server/live.js) queues work per room and checks access. It reconstructs the stored Yjs document, applies the update and checks language and size limits.
4. A single SQL update saves the text, language and encoded document together. Its version condition prevents a stale write from silently replacing a newer save. If the condition fails, the sender receives a retry response.
5. After the write succeeds, the server broadcasts the change to peers and acknowledges the sender. Closing the tab before acknowledgement can lose unsaved edits.

**Why use both Yjs and a queue?** Yjs merges concurrent edits. The queue protects the server’s read, merge and save sequence. Without that coordination, two handlers could read the same version and one would have to retry.

## Who can open a room?

[access.js](../server/access.js) returns a status for an exact ID without returning the document. A unique constraint in [database.js](../server/database.js) limits each account to one request per room. Approval checks ownership and moves the pending request into the editors table in one SQL statement. A declined request cannot be replayed. The owner can grant access manually later.

[app.js](../server/app.js) checks membership for HTTP reads. The socket server also checks access and disconnects removed editors. Revocation prevents future access but cannot erase copies already made by participants.

## What would change at higher traffic?

The current server reconstructs and rewrites the encoded document for each saved batch. Measure acknowledgement latency, database write volume and memory usage as room size and active editors increase. A possible next step is an append-only update log with periodic snapshots. Multiple server processes would also need cross-instance event delivery, coordinated room writes and revocation across instances.

## Reproduce the checks

Run the [test commands](../README.md#verify). Start with [live.test.js](../server/live.test.js) for concurrent edits, reconnection and revocation. See [app.test.js](../server/app.test.js) for duplicate requests, attempted self-approval, approval and decline.

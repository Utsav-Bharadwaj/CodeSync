# Using CodeSync

## Accounts

Create an account with a display name, email and a unique 12–128 character password. Email is a local identifier. There is no email verification or password recovery. Sessions last seven days. Leave the editor to sign out. My rooms lists owned server rooms by last save. Owners and approved editors can open and edit their rooms.

For pre-account server rooms, enter the original 16-character ID, expand Open by ID and select Import room. The first signed-in person to import an unowned ID gets ownership. Eight-character IDs stay browser-local and are accessible to anyone using that browser profile.

In local development, the cookie is HTTP-only and SameSite Strict on loopback HTTP. The demo shares one limit of 20 login or registration attempts per minute. Production requires HTTPS and sets Secure cookies. Keep the existing server/.pglite directory to retain accounts, sessions and room data. Never publish that directory.

## PostgreSQL
By default one Express process runs PGlite on disk. To use a standalone PostgreSQL server, set DATABASE_URL in the server process environment to a dedicated, empty PostgreSQL database with schema creation rights. Keep credentials outside source control. Check /api/health for the selected mode.

In local mode on startup, if server/rooms.sqlite exists, the app imports its rooms once per destination in a transaction, verifies every field and leaves the source untouched. A conflicting ID rolls back the import. The migration marker prevents replay. Browser-only rooms stay local. Switching DATABASE_URL later does not copy edits from PGlite. Back up the active database before changing storage. The source archive excludes all room data.

## Live editing

Use two browser profiles on the same host. Sign in to separate accounts. Create a server room in the first profile and use Manage editors to grant access to the second account by registered email. Refresh My rooms in the second profile. Open the shared room. No email is sent. Remove access from the same panel. Browser-only rooms do not sync.

Socket.IO uses /api/live and the session cookie. Yjs merges text and the selected language. The server stores the document state together with the text, language and version. Once a room starts live editing, use the socket for changes. Older REST writes are rejected. Run a single server process. Unsaved changes survive temporary disconnects only while the tab remains open. Wait for Live · Saved before leaving. Text is limited to 1 MiB and encoded state to 3.5 MB. Invitations do not send email.

## Room chat and presence

Open a server room in two signed-in profiles with edit access. The room sidebar lists each account once. Each tab has its own cursor. The cursor label matches the account colour. Move the caret in one editor and check its position in the other. On narrower windows the chat panel appears below the editor.

Every authorised editor can see the latest 100 messages on join, including earlier conversations. The database retains older messages. Messages are plain text up to 1,000 characters. Join and leave events are temporary. Removing an editor disconnects their tabs and stops new events. Previously viewed content can remain visible. Browser-only drafts have no chat.

Run node --test client/cursors.test.js from the project root to check cursor anchors. The server tests include two Socket.IO clients.

## Run code

Select a language, enter a complete program, fill Custom input if needed, and click Run. Stop cancels the current worker. Clear output keeps the code and input. Runs use a snapshot. Room edits still sync, while input and output stay in the current tab.

Each run creates a fresh QuickJS WebAssembly context in a browser worker. The guest heap limit is 64 MiB. The execution limit is five seconds, with a ten-second worker cutoff including startup. Output is capped at 65,536 characters. Timing includes startup.

These runtimes are intended for basic practice. JavaScript is synchronous with readline() and console.log(). Python uses Skulpt with input() and a limited library. JSCPP interprets a C/C++ subset with basic stdio and iostream support. Java uses java2js with a small Scanner and printing adapter. Type checks, numeric semantics, language features and diagnostics can differ from native toolchains. There is no package installation, Node API or JVM in the runner.

Run npm test --prefix client for input/output examples in each language, diagnostics and limits. The normal build command generates the runtime bundles from the locked dependencies.

## Workspace controls

Use the sun or moon in the header to change the theme across the dashboard, editor and console. Search by ID or language, filter by language, or star a room. Stars are scoped to an account in this browser. Theme preferences are shared across accounts in this browser.

Open by ID accepts existing server rooms and browser drafts. Inside a room, the copy icon copies the ID and Rooms returns to the dashboard. Chat toggles the sidebar without closing the room. On narrow screens chat appears below the console.

Enter a full private room ID in Search rooms or Open by ID and choose Request access. The owner sees your account name and email on their dashboard and inside the room. The owner should confirm your identity separately because emails are unverified. Decisions refresh automatically while the lookup stays open. After approval, click Open room or refresh My rooms. Declined requests cannot be resubmitted. Owners can still grant access manually.

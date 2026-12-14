# Chalk — Architecture Sketch

Chalk is a small announcement wall for a campus robotics club, built on the
**Next.js App Router** with **server actions** and a local **SQLite** database
(`node:sqlite`). There is no separate API server or client-side data store — the
pages are React Server Components that read the database directly, and all writes
go through server actions.

## Request flow

```
            Browser                         Server (Next.js)                 SQLite
  ----------------------------   --------------------------------------   ------------
  GET /                 ───────▶  app/page.js (Server Component)
                                    currentUser()  ──────────────────────▶ sessions⋈users
                                    db.prepare("SELECT ... posts")  ─────▶ posts⋈users
                                    renderMarkdown(body) → HTML
                        ◀───────   HTML (posts rendered via PostBody)

  Submit compose form  ───────▶  createPostAction (server action)
                                    currentUser() gate
                                    INSERT INTO posts  ──────────────────▶ posts
                        ◀───────   redirect("/")

  Submit login form    ───────▶  loginAction (server action)
                                    verifyPassword (bcrypt)
                                    createSession → random token  ───────▶ sessions
                        ◀───────   Set-Cookie: chalk_session=… ; redirect
```

## What runs where

- **On the server:** everything in `lib/` (`db.js`, `auth.js`, `actions.js`,
  `markdown.js`, `seed.js`), every `page.js`, and `app/api/health/route.js`.
  Pages are async Server Components — they query SQLite and render HTML on the
  server. Server actions (`"use server"` in `lib/actions.js`) are the only way
  the browser mutates data; they run on the server even though they're imported
  into client components.
- **In the browser:** only the two `"use client"` components —
  `components/PostBody.js` (injects already-rendered post HTML) and
  `components/LogoutButton.js` (a submit button). There is no client-side
  database, no fetch layer, and no API the browser calls directly except the
  form-action POSTs that Next.js wires up for server actions.

## How a session cookie becomes `currentUser`

1. On successful `loginAction`/`registerAction`, `createSession(userId)`
   (`lib/auth.js`) generates a 24-byte random hex token, stores
   `(token, user_id)` in the `sessions` table, and the action sets it as the
   `chalk_session` cookie.
2. On any request, `currentUser()` (`lib/actions.js`) reads the `chalk_session`
   cookie via `next/headers` `cookies()` and calls `userFromToken(token)`.
3. `userFromToken` (`lib/auth.js`) joins `sessions` to `users` on the token and
   returns `{ id, email, display_name, role }`, or `null` if the token is
   missing/unknown. That object is what pages and actions treat as the logged-in
   user.

## How a post body gets from the compose form onto the wall

1. `app/compose/page.js` renders a `<form action={createPostAction}>` with a
   `body` textarea.
2. On submit, Next.js POSTs to the `createPostAction` server action, which
   checks the user is logged in, length-validates the body, and
   `INSERT`s the **raw** body text into `posts`, then redirects to `/`.
3. `app/page.js` selects the posts, and for each one calls
   `renderMarkdown(post.body)` to turn the lightweight markdown into HTML.
4. That HTML is handed to `components/PostBody.js`, which renders it with
   `dangerouslySetInnerHTML`. (This rendering step is exactly where the
   security defect lived — see `SECURITY.md`.)

## What an officer can see that a member cannot

- **Officer desk (`/mod`):** `app/mod/page.js` loads `currentUser()` and, unless
  `user.role === "officer"`, returns a "this page is for officers" message and
  never queries the data. Officers see the `officer_desk` rows — private notes
  like the shop cage combination that are deliberately kept off the public wall.
  The nav link to `/mod` is only shown to officers in `app/layout.js`.
- **Taking posts down:** in `deletePostAction` and on the wall UI, a member can
  only remove their **own** posts, whereas an officer can take down **any**
  post (`post.user_id === user.id || user.role === "officer"`).

## Data model (`lib/db.js`)

- `users (id, email UNIQUE, password_hash, display_name, role member|officer, created_at)`
- `posts (id, user_id → users, body, pinned, created_at)`
- `sessions (token PK, user_id → users, created_at)`
- `officer_desk (id, title, note)` — officer-only notes

Demo data is inserted by `lib/seed.js` on first run (see README for accounts).

# Bsky Dreams: Agent Project Context

Read `docs/AGENT-RULES.md` before you change anything: it is the method every app shares, and it is edited only in the template. Claude Code loads it with this file; other agents must open it. This file holds only what is true of Bsky Dreams.

## Why we build

Before writing a single line of code, take a moment to understand the
orientation of this work. Every feature in this app is built in service of
human learning and growth — not to replace thinking, but to deepen it. At
each decision point, ask: Does this design invite the user to engage more
fully, think more critically, or connect more meaningfully? If a feature
makes a person more passive, reconsider it. If it opens a door to curiosity
or collaboration, prioritize it. The goal is never a slick product — it is a
tool that makes someone more human.

## What this app does

Bsky Dreams is a custom client for the BlueSky social network available as
both a **web app** and a **native iOS app**. It addresses BlueSky's friction
points around searchability, conversation clarity, media handling, and
analytics — while helping users break out of information bubbles through
truth/fact-checking visibility.

The two platforms are developed separately but maintain **feature parity**
as a goal. When adding a feature to one platform, note in SCRATCHPAD.md
whether the equivalent work is needed on the other.

## Before you touch a platform

Read its section of `docs/AGENT-NOTES.md`: Web App, iOS App, or "Shared: AT
Protocol & Design". Its rules bind exactly as if they were written here. The
ones that cost the most when missed:

- **API:** web calls go through `js/api.js`, and iOS calls through
  `ATProtocolClient.shared`. Only `js/auth.js` and `AuthManager` own the
  session. Web keeps the app password in `localStorage` and iOS in the
  Keychain; it goes nowhere but bsky.social.
- **Facets use UTF-8 byte offsets,** and blobs upload before `createPost`.
- **iOS UI follows `docs/iOS-DESIGN.md`.** Navigation chrome is the
  system's own. The floor is iOS 18.6 for the app and the Share Extension.
- **New `.swift` files may not be picked up by the project.** Put a new type
  in a file that already compiles.
- **Never show the word "Thread."** It is a "Conversation."
- **Look:** Neubrutalism and Memphis, same tokens on both. The default accent
  is coral on the web and blue on iOS, on purpose.
- **A gesture bug:** read "The lesson from 16 iterations on
  ConstellationView" in the notes before a second attempt.
- **Web is plain files on GitHub Pages:** no server, no build, no paid
  service. Do not change the Pages settings.

## Shipping

iOS builds in the cloud (`docs/CLOUD-SUBMISSION.md`); do not archive on the
dev Mac. Web deploys when `main` is pushed, at https://bskydreams.com.

## Current state

Read `SCRATCHPAD.md` first: per-platform status and planned work, including
any feature on one platform and not the other. Search `DECISIONS.md` before
you change what a decision covers. This file stays under 8,000 bytes and repeats nothing from `docs/AGENT-RULES.md` (`tools/test_agent_rules.py`).

# What each screen is for

One section for each screen, written before the screen is built or changed: who uses each thing, what they came to
do, and how often. The columns are explained in the template's `docs/templates/SCREENS-template.md`. Started
2026-12-30 with the first design audit of the web pictures; a screen with no section has not been reviewed.

## Notifications

Files: index.html, js/app.js, css/styles.css
Views: view notifications
From: Notifications
For: see who answered, followed, or liked

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The list | someone back after a few hours | see who said something to them | most visits | |
| Refresh | someone waiting for an answer | see if anything new came in | some visits | |

## Messages

Files: index.html, js/app.js, css/styles.css
Views: view dms
From: Messages
For: read and answer private messages

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The conversations | someone a friend wrote to | read what they were sent | most visits | |
| New | someone with a person in mind | write to someone they have not written to before | rarely | |

## Gallery

Files: index.html, js/app.js, css/styles.css
Views: view gallery
From: Gallery
For: look through the pictures from people they follow

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The pictures | someone with a few minutes | see what people photographed | most visits | |
| Try again | someone whose feed had nothing | look once more | rarely | |

## Reader

Files: index.html, js/app.js, css/styles.css
Views: view reader
From: Reader
For: read the articles people they follow linked to

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The articles | someone with time to read | find something longer than a post | most visits | |
| Direct, Readable, Archive | someone stopped by a cluttered page | read it in a cleaner copy | some visits | |
| Mark all read | someone who has seen enough | clear what they have already looked over | some visits | |

## Analytics

Files: index.html, js/app.js, css/styles.css
Views: view analytics
From: Analytics
For: see how posts were received

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Engagement per post | someone who posts often | see which posts people answered | most visits | |
| Any handle, and Analyze | someone curious about another account | see the same for someone else | some visits | |
| My profile | someone who looked up another account | go back to their own numbers | some visits | |

## Write a post

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Views/Compose/ComposeView.swift
Views: view compose
From: Post
For: say something to the people who follow them

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The words, and Post | someone with something to say | put it out there | most visits | |
| Picture, GIF, video | someone with something to show | add what they are talking about | many visits | |
| The count | someone writing at length | know how much room is left | some visits | |

## Timeline

Files: index.html, js/app.js, css/styles.css
Views: view timeline
From: Timeline
For: see when things were posted, along a line of time

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The cards on the line | someone following an event | see what was said and when | most visits | |
| The name or words, and Go | someone with an account or subject in mind | lay out what they said over time | most visits | |
| The dates, minus, and plus | someone after a certain day | look at another stretch of time | many visits | |

## Search

Files: index.html, js/app.js, css/styles.css
Views: view search
From: Search
For: find posts and people

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The field | someone with words in mind | find who is talking about something | most visits | |
| Save as a channel | someone who looks for it every week | get back to it without typing | rarely | |

## Video

Files: index.html, js/app.js, css/styles.css
Views: view tv
From: TV
For: sit back and watch videos one after another

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Start | someone who wants to be shown something | watch without choosing | most visits | |
| The topics | someone in a mood | watch videos of one kind | many visits | |
| Hide adult content | someone with others in the room | keep some videos off the screen | rarely | |

## A post that didn't send

Files: BskyDreams-iOS/Bsky Dreams/Utilities/DesignSystem.swift
Views: ComposeView
From: Post > Post
For: learn their post is not up, and get it back

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| What happened and what to do | someone who thought it was posted | know it is not, and why | rarely | |
| Retry | the same | get the words and pictures back to send again | rarely | |
| Close | someone who gives up on it | clear it away | rarely | |

## Home feed

Files: BskyDreams-iOS/Bsky Dreams/Components/PostCardView.swift
Views: TabColumns
From: Home
For: see what the people they follow are saying

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The posts | someone catching up | read what is new | most visits | |
| Reply, repost, and like | someone moved by a post | answer it without leaving | many visits | |

## A post and its replies

Files: BskyDreams-iOS/Bsky Dreams/Components/PostCardView.swift
Views: ThreadView
From: an item
For: follow one conversation from the start

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The post and its replies | someone who wants the whole exchange | read who said what to whom | most visits | |
| Reply | someone with something to add | answer in place | some visits | |

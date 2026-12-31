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

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Views/DMs/DMsView.swift
Views: view dms
From: Messages
For: read and answer private messages

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The conversations | someone a friend wrote to | read what they were sent | most visits | |
| New | someone with a person in mind | write to someone they have not written to before | rarely | |

## A conversation

Files: BskyDreams-iOS/Bsky Dreams/Views/DMs/DMsView.swift
Views: ChatView
From: Messages > an item
For: read what was sent in a conversation and answer it

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The messages | someone in a conversation | read what was said, and when | most visits | |
| The reply field | someone with an answer | write back | many visits | |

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

Files: index.html, js/app.js, css/styles.css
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

## Channels

Files: BskyDreams-iOS/Bsky Dreams/ContentView.swift
Views: DetailView
From: More > Channels
For: go back to a search or a timeline they saved

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The channels | someone who follows a subject | catch up on what they saved | most visits | |

## Report

Files: BskyDreams-iOS/Bsky Dreams/Components/PostCardView.swift
Views: ReportSheet
From: Home > More > Report Post
For: tell the moderators what is wrong with a post

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The reasons | someone who saw something harmful | say what kind of harm it is | most visits | |
| Submit | the same | get it looked at | most visits | |
| Details | someone with more to say | explain what a word cannot | some visits | |
| Cancel | someone who thought again | leave it alone | rarely | |

## Share a post

Files: BskyDreams-iOS/Bsky Dreams/Components/PostCardView.swift
Views: ShareOptionsView
From: Home > More > Share
For: send a post to somebody

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Share Bluesky Link | someone with a friend in mind | send it to someone who uses Bluesky | most visits | |
| Share Bsky Dreams Link | the same | send it to someone who may not have an account | some visits | |

## Stream

Files: BskyDreams-iOS/Bsky Dreams/Views/Stream/StreamView.swift
Views: StreamView
From: More > Stream
For: let posts play across the screen by themselves

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Start Streaming | someone settling in | watch without scrolling | most visits | |
| Discover, Following, and Saved | someone choosing for tonight | change whose posts they see | many visits | |
| Pick a topic | someone with a subject in mind | watch only what is said about it | some visits | |
| Look | someone putting it on a big screen | make it suit the room | some visits | |
| Pace & Content, and Options | someone who watched for a while | slow it down, or hide a part | rarely | |

## Constellation

Files: BskyDreams-iOS/Bsky Dreams/Views/Constellation/ConstellationView.swift
Views: ConstellationView, SelectedNodePanel
From: More > Constellation
For: see who talks with whom around one person

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The map of people and lines | someone curious about a corner of Bluesky | see who is connected | most visits | |
| One person's panel | someone who spots a new name | open that profile, or start the map from them | many visits | |
| The search field | someone with a person in mind | center the map on them | some visits | |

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

## The sidebar

Files: index.html, css/styles.css, js/app.js, js/api.js
From: open
For: go to another part of the app

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The names and their symbols | anyone | move to another screen | most visits | |
| The unread count beside Notifications | someone waiting for an answer | see whether anything is new | most visits | |

## Messages

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Components/NBNavBar.swift, BskyDreams-iOS/Bsky Dreams/Views/DMs/DMsView.swift
Views: view dms, AddPeopleView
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

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Components/NBNavBar.swift
Views: view reader
From: Reader
For: read the articles people they follow linked to

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The articles | someone with time to read | find something longer than a post | most visits | |
| Direct (iPhone: Original), Readable, Archive | someone stopped by a cluttered page | get past the ads and pop-ups | some visits | |
| Mark all read | someone who has seen enough | clear what they have already looked over | some visits | |
| Try Again | someone whose feeds had no articles | look once more | rarely | |

## Analytics

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Views/Analytics/AnalyticsView.swift, BskyDreams-iOS/Bsky Dreams/Components/NBNavBar.swift
Views: view analytics, AnalyticsView
From: Analytics
For: see how posts were received

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Engagement per post | someone who posts often | see which posts people answered | most visits | |
| Post frequency | the same | see how regularly they have been writing | some visits | |
| Any handle, and Analyze (iPhone: Anyone's handle, and Look) | someone curious about another account | see the same for someone else | some visits | |
| My profile (iPhone: Mine) | someone who looked up another account | go back to their own numbers | some visits | |

## Write a post

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Views/Compose/ComposeView.swift
Views: view compose, ComposeView, AltTextSheet, GifPickerView
From: Post
For: say something to the people who follow them

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The words, and Post | someone with something to say | put it out there | most visits | |
| Picture, GIF, video | someone with something to show | add what they are talking about | many visits | |
| The count | someone writing at length | know how much room is left | some visits | |
| The speech bubble (who can reply and quote) | someone posting something they do not want a crowd on | limit who can answer | rarely | |

## Conversation

Files: index.html, js/app.js, css/styles.css
Views: view thread, dialog confirmDialog in app.js
From: Home > a post
For: read a post and what people said back

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The post | someone who tapped it | read it whole | most visits | |
| The replies, grouped by who answered whom | the same | follow what was said | most visits | |
| Like, repost, and reply | someone with an answer | join in | many visits | |
| The line and its minus | someone in a long conversation | fold away a part they have read | some visits | |

## Profile

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Views/Profile/ProfileView.swift, BskyDreams-iOS/Bsky Dreams/Utilities/DesignSystem.swift, BskyDreams-iOS/Bsky Dreams/Components/NBNavBar.swift
Views: view profile, ProfileView, NBUndoBanner
From: Home > a person's name
For: find out who somebody is and what they post

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Name, picture, words, and counts | someone who met a new name | decide whether to follow them | most visits | |
| Their posts | the same | get a feel for what they say | most visits | |
| Follow | someone who likes what they read | see their posts from now on | many visits | |
| Timeline and Constellation (Network on iPhone), and on iPhone Analytics and Stream | someone who already knows them | see their posts and their circle another way | some visits | |
| More | someone who has had enough of them | mute, block, or report | rarely | |
| Undo | someone who muted or blocked the wrong person | put it back | rarely | |

## Pictures in a post

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Components/ImageGridView.swift
Views: LightboxView, ImageGridView
From: Home > a picture
For: see a picture at its full size

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The picture | someone who wants a closer look | zoom in and move around | most visits | |
| Close | the same | go back to the post | most visits | |
| Save | someone who likes it | keep a copy | some visits | |
| The description | someone who cannot make the picture out | read what it shows, over a light picture or a dark one | some visits | |

## Sign in

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Views/Auth/LoginView.swift
Views: LoginView
From: the app, signed out
For: get to their own Bluesky account

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Handle and App Password, and Sign In | someone new to the app, or on a new phone | see their own timeline | most visits | |
| Create an App Password | someone who has only their main password | make the one this asks for | some visits | |

## Discard dialog

Files: index.html, js/app.js, css/styles.css
Views: dialog confirmDialog in app.js
From: Post > Close
For: keep or throw away what they wrote

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Discard and Keep Writing | someone closing a post with words in it | not lose them by accident | some visits | |

## Timeline

Files: index.html, js/app.js, css/styles.css
Views: view timeline
From: Timeline
For: see when things were posted, along a line of time

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The cards on the line | someone following an event | see what was said and when | most visits | |
| The name or words, and Go | someone with an account or subject in mind | lay out what they said over time | most visits | |
| From and To, minus, and plus | someone after a certain day | look at another stretch of time | many visits | |

## Search

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Components/NBNavBar.swift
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

## Stream

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Views/Stream/StreamView.swift, BskyDreams-iOS/Bsky Dreams/Components/NBNavBar.swift
Views: view stream, StreamView
From: Stream
For: sit back and let posts go by, one at a time

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Start, or Start Streaming on iPhone | someone with a few minutes | watch posts without scrolling | most visits | |
| Feed source (on iPhone Discover, Following, and Saved), and a topic | the same | choose what goes by | many visits | |
| Look, on iPhone | someone putting it on a big screen | make it suit the room | some visits | |
| Seconds, kinds of post, color, and on iPhone Options | someone it runs too fast or too plain for | set it once | rarely | |

## Constellation

Files: index.html, js/app.js, css/styles.css, BskyDreams-iOS/Bsky Dreams/Components/NBNavBar.swift, BskyDreams-iOS/Bsky Dreams/Views/Constellation/ConstellationView.swift
Views: view constellation, ConstellationView, SelectedNodePanel
From: Constellation
For: see who talks with whom around one person

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The map | someone curious about a circle of people | see who is close to whom | most visits | |
| A person's card | the same | learn who one of them is, and open their profile | many visits | |
| Explore connections | someone following a thread of people | draw the map around that person | some visits | |
| The search field, on iPhone | someone with a person in mind | center the map on them | some visits | |

## A post that didn't send

Files: BskyDreams-iOS/Bsky Dreams/Utilities/DesignSystem.swift, BskyDreams-iOS/Bsky Dreams/ContentView.swift
Views: FailedPostPanel
From: Post > Post
For: learn their post is not up, and get it back

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| What happened and what to do | someone who thought it was posted | know it is not, and why | rarely | |
| Retry | the same | get the words and pictures back to send again | rarely | |
| Close | someone who gives up on it | clear it away | rarely | |

## Home feed

Files: BskyDreams-iOS/Bsky Dreams/Components/PostCardView.swift
Views: TabColumns, ReportSheet
From: Home
For: see what the people they follow are saying

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The posts | someone catching up | read what is new | most visits | |
| Reply, repost, and like | someone moved by a post | answer it without leaving | many visits | |
| Report a post, its reason, and Send | someone who sees a post that breaks the rules | tell the people who run moderation | rarely | |

## Home

Files: index.html, js/app.js, css/styles.css
Views: view feed
From: the app, signed in
For: see what people they follow are saying

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The posts | someone catching up | read what is new | most visits | |
| Reply, repost, and like | someone moved by a post | answer it without leaving | many visits | |
| Following, Conversations, and Trending | the same | choose which posts come | many visits | |
| Filters | someone tired of a subject | hide it | rarely | |
| Show anyway | someone who has read everything | see it again | rarely | |

## A post and its replies

Files: BskyDreams-iOS/Bsky Dreams/Components/PostCardView.swift, BskyDreams-iOS/Bsky Dreams/Views/Thread/ThreadView.swift
Views: ThreadView
From: Home > a post
For: follow one conversation from the start

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The post and its replies | someone who wants the whole exchange | read who said what to whom | most visits | |
| Reply | someone with something to add | answer in place | some visits | |

## Settings

Files: index.html, js/app.js, css/styles.css
Views: the Settings panel
From: Account and sign out > Settings
For: set the app up the way they like it

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Close | someone done changing things | go back | most visits | |
| Color and dark mode | someone making it their own | change the look | rarely | |
| Feed choices | someone whose home feed is not what they want | change what comes | rarely | |

## TV

Files: index.html, js/app.js, css/styles.css
Views: view tv
From: TV
For: sit back and watch videos

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Start | someone who wants to be shown something | watch without choosing | most visits | |
| The topics, and Hide adult content | someone in a mood, or with others in the room | choose what plays | many visits | |

## Channels

Files: BskyDreams-iOS/Bsky Dreams/ContentView.swift
Views: ChannelsView, DetailView
From: Sidebar > Channels
For: go back to a saved search or timeline

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| The saved channels | someone who saved a search or a timeline | open it again | some visits | |

## Share a post

Files: BskyDreams-iOS/Bsky Dreams/Components/PostCardView.swift
Views: ShareOptionsView
From: Home > More > Share
For: send a post to somebody

| Element | Who | Came to | How often | Owner |
| --- | --- | --- | --- | --- |
| Share Bluesky Link | someone with a friend in mind | send it to someone who uses Bluesky | most visits | |
| Share Bsky Dreams Link | the same | send it to someone who may not have an account | some visits | |

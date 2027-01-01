# NFD VC Transcript Viewer

A fast, 100% client-side Discord-style voice channel transcript viewer made for moderators of the **Nightfall Division** server.

## Features
- **Mr. Nightfall & Quark log support**: Automatically detects and parses both Mr. Nightfall structured VC transcripts and Quark `.txt` logs (including embeds, attachments, stickers, and reactions).
- **Local-only & private**: `.txt` and `.zip` transcripts never leave your browser and are never saved.
- **Discord-accurate UI**: Dark theme, grouped messages, `APP` bot badges, colored embeds, click-to-jump replies, expandable edit history, deleted message badges, and compact join/leave/rename notices.
- **Deterministic Discord ID identity**: Every Discord user ID maps 1-to-1 to the same high-contrast username color and unique procedural SVG avatar across all transcripts.
- **Timezone switcher**: Converts UTC transcript timestamps to your local timezone by default, with options for UTC and major global timezones plus a 12h/24h toggle.
- **ZIP bundle support**: Drop a `.zip` containing a transcript `.txt` and its `attachments/` folder to view images, videos, and audio inline.
- **Desktop & mobile ready**: Responsive drawers and touch-friendly controls for reviewing transcripts on desktop or mobile.

## Usage
Open the site via GitHub Pages (or open `index.html` locally in any browser) and drag & drop a `.txt` or `.zip` transcript file from `#vc-transcripts`.

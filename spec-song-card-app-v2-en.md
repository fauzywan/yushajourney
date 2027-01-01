# Spec v2: Song Card on Photo App

## Summary
A simple web app that creates an image with a photo and several song cards around it. The user uploads a photo, searches for a song by title, picks a result, then downloads or shares the image. The long-term goal is for users to share their own experiences through Instagram Stories.

## Core principles
- **Completely free:** no paid services, no paid API tier, and no paid domain. Use the free subdomain provided by the hosting platform.
- **No audio playback:** the app only takes the title, artist, and cover. There is no playback or preview.
- **Difference from built-in features:** many songs in one image. Instagram's music sticker usually handles one song per sticker, which must be added one at a time.

## User flow
1. Upload a photo (JPG or PNG).
2. Type a song title. Japanese titles and romaji can both be searched.
3. Pick a search result to add it as a card.
4. Drag or delete cards. Optional: write a short story in a small field under the card.
5. Optional: choose this week's theme from a list.
6. Choose the ratio: 9:16 (default, for Stories) or 1:1.
7. Share or download the PNG.

Maximum cards: 10 (a constant that is easy to change).

## Song search
- Endpoint: `https://itunes.apple.com/search?term={query}&media=music&entity=song&country=ID&limit=10`
- Fields used: `trackName` (title), `artistName` (artist), `artworkUrl100` (cover).
- Replace `100x100bb` with `600x600bb` in the cover URL for a sharper image.
- No account or API key is needed. The API has per-minute request limits, so debouncing the input (about 400 ms) is required. Do not send a request for every keystroke.
- Show the artist in each result, since one title can have several versions (covers, remixes, or re-releases).
- If there are no results, show a message and suggest checking the spelling. If a Japanese title is not found, try the romaji version.

## Card appearance
- White background, rounded corners (about 12px), and a soft shadow.
- 56 x 56 px cover on the left. Bold title (about 16px) and gray artist name (about 13px) on the right.
- Width of about 240 to 300px. Long text is truncated with an ellipsis.
- Initial positions are scattered randomly around the photo and stay within the photo area.
- Small random rotation, about -3° to 3°.
- The selected card has a thin outline.

## PNG export
- Contents: the photo, all cards (including covers and stories if present), a small QR code in a corner, and a small brand watermark.
- The QR code is generated in the browser (qrcode.js) and links to the app URL.
- Export uses html2canvas or the Canvas API.
- **CORS risk:** covers from external servers can make the canvas impossible to export. Test with real covers from the start. If it fails, find a free workaround, for example loading covers with `crossOrigin="anonymous"` if the server supports it.

## Sharing
- The Share button uses `navigator.share` with the PNG file. On phones, the user can pick Instagram directly.
- If the browser does not support it (usually desktop), show a download button as a fallback.
- Direct posting to Instagram through the API is not included, because it requires a business or creator account and Meta approval.

## Weekly themes
- The theme list is stored in `themes.json`, with a title and description for each theme, for example "3 songs that represent you this week".
- Themes can be changed without modifying the code.

## Stage 1: MVP without a backend
- Photo upload, song search, cards (drag, delete, story), weekly theme, PNG export, and share or download.
- Free static hosting on GitHub Pages or Netlify.
- No login and no database.

## Stage 2: optional, if a gallery is wanted
- Storage for PNGs and stories using Supabase or Firebase free tiers, with quota limits to monitor.
- A public page with a unique URL for each post.
- Moderation: a report button, a filter for offensive words, and approval before posts appear.
- A privacy policy, because users' images and stories are stored.

## Legal notes
- Album covers are copyrighted. For public use, make sure the usage follows the data provider's terms, or limit the app to titles and artists only.
- Because there is no audio, music licensing risk is smaller, but covers still need to be checked.

## Out of scope
- Audio playback or song previews.
- Login and user accounts in stage 1.
- Automatic posting to Instagram.
- Paid domains.
- Animations.

## Acceptance criteria (stage 1)
- Searching "Lemon Kenshi Yonezu" shows results with cover, title, and artist.
- Japanese and romaji titles can both find the song being searched for.
- Adding 5 cards, dragging, deleting, and writing a story all work.
- The 9:16 PNG contains the photo, cards, covers, QR code, and watermark.
- The Share button works on phones, and the download works on desktop.
- Runs on Netlify or GitHub Pages at no cost.
- The layout stays tidy at a 380px screen width.

## Open decisions
- Brand name for the watermark.
- First week's theme.
- Whether stage 2 is needed.

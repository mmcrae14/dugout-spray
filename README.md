# Dugout Spray 2

Offline iPad app for charting our pitches by count and opponent spray charts, with in-game scouting.
Plain HTML/CSS/JS with no build step and no dependencies.

## Install on the iPad
1. Open the app's web address in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. From then on, **always open it from the Home Screen icon**. Safari and the Home Screen app keep separate data.

After the first open it works with no internet.

## The four tabs
- **Chart**: log every pitch. Tap the **pitch** and the **result** in either order. The count updates on its own and the at-bat ends on ball four, strike three, HBP or a ball in play. For a ball in play: tap the field where it went → GB/LD/FB/PU/Bunt → result.
  - **Spray / Scout** above the field: Scout shows what we've thrown this hitter in every game vs this team, what got them out, what they've hit, and suggestions.
  - **Undo** reverses the last tap. Tap an at-bat card to see its pitches or delete it. **More…** covers an inning ending mid at-bat, catcher's interference, pitcher change and subs.
- **Ask**: plain-English questions ("How do we get this hitter out?", "What do we throw at 1-2?", "Who is hurting us?"). Type in the search box to find one. Pick the hitter, our pitcher, and Today / All vs this team / Season.
- **Teams**: our pitchers and every opponent with their hitters. Search by name. Each page has a **Print / PDF** button; a team report prints one scouting page per hitter.
- **Games**: new game, lineup and subs, backup, restore, spreadsheet export, pitch buttons, sunlight mode.

## Keeping data safe (Google Drive)
- Every tap is saved on the iPad immediately.
- Install the **Google Drive** app on the iPad once.
- **Games → Back up all games**, then pick **Drive** in the share sheet (or **Save to Files → Google Drive**). A dot on **Back up** in the top bar means there are changes since the last backup.
- **Restore from file** → Browse → Google Drive → pick the backup. Restore only adds or updates games; it never deletes.

## Spreadsheet export
**Games → Export spreadsheet** makes one .xlsx file (this game, all games vs a team, or every game) with 10 tabs:
Read me, Games, Pitchers, Pitch mix by count, Count grid, Pitch results, Hitters, Hitter vs pitch, At-bats, Pitches.
Send it to Drive and open it in Google Sheets. Every tab has filters on the header row.

## Updating the app
Push the changed files and bump `CACHE` in `sw.js` (for example `dugout-spray-v2.1.1`).
The iPad picks up the new version the second time it opens.

# Dugout Spray 2

Offline iPad app for charting our pitches by count and opponent spray charts, with in-game scouting.
Plain HTML/CSS/JS with no build step and no dependencies.

## Install on the iPad
1. Open the app's web address in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. From then on, **always open it from the Home Screen icon**. Safari and the Home Screen app keep separate data.

The first time you open it from the icon, keep it open **with internet** until it says *“Saved on this iPad: the app now opens with no internet ✓”* (a few seconds). **Games → Display & device → Offline** shows **ready ✓** once it's saved. After that it works with no internet.

## The four tabs
- **Chart**: log every pitch. Tap the **pitch** and the **result** in either order. The count updates on its own and the at-bat ends on ball four, strike three, HBP or a ball in play. For a ball in play: tap the field where it went → GB/LD/FB/PU/Bunt → result.
  - **Spray / Scout** above the field: Scout shows what we've thrown this hitter in every game vs this team, what got them out, what they've hit, and suggestions.
  - **Undo** reverses the last tap. Tap an at-bat card to see its pitches or delete it. **More…** covers an inning ending mid at-bat, catcher's interference, pitcher change and subs.
- **Ask**: plain-English questions ("How do we get this hitter out?", "What do we throw at 1-2?", "Who is hurting us?"). Type in the search box to find one. Pick the hitter, our pitcher, and Today / All vs this team / Season.
- **Teams**: our pitchers and every opponent with their hitters. Search by name. Each page has **Print / PDF** and **Save as file**; a team report has one scouting page per hitter. If Print does nothing in the Home Screen app, use Save as file → Drive, then open it in Drive or Files and print from there.
- **Team rosters** (Games → Team rosters, or **⬇ MaxPreps** in New game): set up the **Copy roster** Safari bookmark once (the steps are in the app; the code is in `roster-bookmark.src.js`). Then at home: open the team's **Roster** page on maxpreps.com, tap the bookmark → **Copy roster**, open the app → **📋 Paste roster** → **Save**. The bookmark only reads the page you're on and copies it; nothing is sent anywhere. Copying the page by hand and pasting also works. A typed list works too, one player per line (`12 John Smith SS`). Mark our own roster as **our team** so our pitchers are one-tap choices. Rosters go into backups.
- **New game = lineup board**: batting order on the left, the opponent's roster on the right. Tap a spot, then tap a player (or drag a player onto a spot; drag ≡ to reorder). Tap **Pos** to pick the position (it jumps to the next player who needs one). Tap **R/L/S** to change how he bats. **Last lineup** copies the last game vs that team. **Add a player** types a name that isn't on the roster yet. Mid-game subs: Edit lineup → tap the spot → tap the new player (the sub gets his own at-bats and takes over the count).
- **Paste card** (optional, in New game): photo of a lineup card → Live Text → Copy All → paste. Names are matched to the roster, so numbers come from the roster. All on the iPad, no internet needed.
- **Games**: new game, lineup and subs, backup, restore, spreadsheet export, pitch buttons, sunlight mode.

## Keeping data safe (Google Drive)
- Every tap is saved on the iPad immediately.
- Install the **Google Drive** app on the iPad once.
- **Games → Back up all games**, then pick **Drive** in the share sheet (or **Save to Files → Google Drive**). A dot on **Back up** in the top bar means there are changes since the last backup.
- **Mark game final** opens the share sheet for a backup right away.
- **Restore from file** → Browse → Google Drive → pick the backup. Restore only adds or updates games; it never deletes. Damaged games in a file are skipped.
- **Chart each game on one iPad only.** Restore copies whole games: if two iPads both chart the same game, the one saved last wins.
- Never use the app in a Safari tab on the iPad. Safari keeps separate data and can erase it after 7 days without a visit; the app shows a yellow warning if you do.
- Deleting the Home Screen icon erases its games. Back up first.
- The iPad holds about 5 MB, which is roughly 150 games. **Games → Display & device** shows how much is used. At the start of a new season: back up, then delete last season's games.

## Spreadsheet export
**Games → Export spreadsheet** makes one .xlsx file (this game, all games vs a team, or every game) with 10 tabs:
Read me, Games, Pitchers, Pitch mix by count, Count grid, Pitch results, Hitters, Hitter vs pitch, At-bats, Pitches.
Send it to Drive and open it in Google Sheets. Every tab has filters on the header row.

## Updating the app
1. Bump `VERSION` in `core.js` **and** `CACHE` in `sw.js` to the same number (for example `2.2.1` / `dugout-spray-v2.2.1`). The iPad only updates when `CACHE` changes.
2. Push to `main`. GitHub Pages republishes in about a minute.
3. On the iPad, an **⬆ Update** button appears in the top bar the next time the app is opened with internet. You can also use **Games → Display & device → Check for update / Update app now**. Updating replaces the app's files only; games, notes and settings stay. (iOS often doesn't update Home Screen apps on its own, which is why this button exists.)
4. Check **Games → Display & device → Version** on the iPad.

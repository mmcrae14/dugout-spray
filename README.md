# Dugout Spray 2

Offline iPad app for charting our pitches by count and opponent spray charts, with in-game scouting.
Plain HTML/CSS/JS with no build step and no dependencies.

## Install on the iPad
1. Open the app's web address in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. From then on, **always open it from the Home Screen icon**. Safari and the Home Screen app keep separate data.

The first time you open it from the icon, keep it open **with internet** until it says *“Saved on this iPad: the app now opens with no internet ✓”* (a few seconds). **Home** shows **✓ Ready offline** at the bottom (also **Rosters & data → Settings & help → Display & device**) **ready ✓** once it's saved. After that it works with no internet.

## Home screen
The app opens on **Home**: a large card for the game (**Resume game** while one is in progress, **Start a new game** otherwise; **Mark final & back up** is there too) and three sections: **Scout opponents**, **Our pitchers**, **Rosters & data**. Every screen has a **Home** button at the top left. If a game is in progress (not marked final, charted in the last 12 hours) the app opens straight into it.

## Sections
- **Game day** (Resume game): log every pitch. Tap the **pitch** and the **result** in either order. The count updates on its own and the at-bat ends on ball four, strike three, HBP or a ball in play. For a ball in play: tap the field where it went → GB/LD/FB/PU/Bunt → result. To place it more exactly, press and slide: a magnifier above your finger shows the spot, and lifting places it. The field shows where each fielder normally stands, dotted arcs in front of and behind the outfielders, and the warning track.
  - **Spray / Hitter / Pitcher / Team** above the field, for in-game questions: **Hitter** = how to get this hitter out (every game vs this team, first pitch, two strikes, each pitch, every at-bat). **Pitcher** = our pitcher today: line, what we throw in each count (current count marked) and which pitches are working. **Team** = today: who is hurting us and their lineup's results.
  - **Undo** reverses the last tap. Tap an at-bat card to see its pitches or delete it. **More…** covers an inning ending mid at-bat, catcher's interference, and subs (**Substitution**). Change pitchers with **P:** in the top bar.
- **Scout opponents**: every opponent, with team spray, results by pitch and a card for each hitter (all games vs them). **Our pitchers**: each pitcher's season line, pitch mix by count and what's working. Search by name. **Print / PDF** and **Save as file** are in the top bar; a team report has one scouting page per hitter.
- **Scout a game** (on Home): chart a game between two other teams from the stands. Enter the away and home teams, set both lineups (switch between them with the two tabs) and each team's starting pitcher (or mark P in the lineup). The top bar shows **SCOUTING** and the half inning (**▲ Top / ▼ Bot**). After the third out it switches to the other team on its own; **‹ ›** moves a half inning by hand. The pitch buttons are **FB / Breaking / CH / ?** and are optional: tapping only a result records the pitch as ?. **P:** changes that team's pitcher. A scouted game counts on each team's scouting page (hitters, spray, **Their pitchers**) but never in Our pitchers, pitcher reports or how our pitches did. It shows as one row in saved games; Mark final, Delete and the "This game" export cover both teams.
- **Team info**: on each opponent's page in Scout opponents, a card for catcher **pop times** (pick the catcher, type the time, **Add time**; it shows each catcher's average, best and last; tap a time to remove it) and team notes. Teams with only a roster show up too. Pop times go into backups. **Their pitchers** lists pitchers seen in scouted games; tap one for what he throws in each count. The games menu on a team page can show **Games vs us**, **Scouted** or one game.
- **Dugout card**: on an opponent's page in Scout opponents, tap **Dugout card** for the whole lineup on one landscape page, to print the day before: their numbers against us, then one row per hitter in the latest game's batting order with spray, type (pull / oppo, ground ball / in the air, first-pitch swinger or taker), the pitches that got him out, the pitches he has hit, and your hitter notes (or blank lines to write on). Hitters not in the latest lineup are listed under **Also seen**. Uses every game charted against that team. **Print / PDF** and **Save as file** are in the top bar. If Print does nothing in the Home Screen app, use Save as file → Drive, then open it in Drive or Files and print from there.
- **Pitcher report**: in Our pitchers, open a pitcher and tap **Pitcher report** for three portrait pages of data on one outing, with no recommendations. It opens on the game picked on his page (or his latest game); switch games with the menu in the top bar. Page 1: his line (innings, pitches, batters, pitches per inning and per batter, K, BB, HBP, hits, 1-2-3 innings), rates with his season number underneath (strike %, first-pitch strike %, CSW %, whiff %, K %, BB %, WHIP, opponent AVG / OBP / SLG), each pitch, and pitch thrown by count. Page 2: after 3 pitches, batter results, balls in play with BABIP, and inning by inning. Page 3: every batter with the pitch sequence and result (a long outing runs onto a 4th page). A batter and his result belong to the pitcher who threw his last pitch. Innings count only outs on his batters; sacrifices aren't charted, so they count as at-bats. ERA, FIP and anything needing runs, runners or pitch location aren't included because the app doesn't chart them. **Print / PDF** and **Save as file** are in the top bar.
- **Team rosters** (Rosters & data → Team rosters, or **⬇ MaxPreps** in New game): set up the **Copy roster** Safari bookmark once (the steps are in the app; the code is in `roster-bookmark.src.js`). Then at home: open the team's **Roster** page on maxpreps.com, tap the bookmark → **Copy roster**, open the app → **📋 Paste roster** → **Save**. The bookmark only reads the page you're on and copies it; nothing is sent anywhere. Copying the page by hand and pasting also works. A typed list works too, one player per line (`12 John Smith SS`). Mark our own roster as **our team** so our pitchers are one-tap choices. Rosters go into backups.
- **New game = lineup board**: batting order on the left, the opponent's roster on the right. Tap a spot, then tap a player (or drag a player onto a spot; drag ≡ to reorder). Tap **Pos** to pick the position (it jumps to the next player who needs one; **Done** closes the position buttons). Tap **R/L/S** to change how he bats. **Last lineup** copies the last game vs that team. **Add a player** types a name that isn't on the roster yet. Mid-game subs: **More… → Substitution** → tap the spot → tap the new player (the sub gets his own at-bats and takes over the count).
- **Rosters & data**: backup and restore, team rosters, saved games (open, mark final, delete), spreadsheet export, and **Settings & help** (pitch buttons, sunlight mode, version/update, checklist).

## Keeping data safe (Google Drive)
- Every tap is saved on the iPad immediately.
- Install the **Google Drive** app on the iPad once.
- **Rosters & data → Back up now** (or **Back up now** at the bottom of Home), then pick **Drive** in the share sheet (or **Save to Files → Google Drive**). A dot on **Back up** in the top bar means there are changes since the last backup.
- **Home → Mark final & back up** opens the share sheet for a backup right away.
- **Restore from file** → Browse → Google Drive → pick the backup. Restore only adds or updates games; it never deletes. Damaged games in a file are skipped.
- **Chart each game on one iPad only.** Restore copies whole games: if two iPads both chart the same game, the one saved last wins.
- Never use the app in a Safari tab on the iPad. Safari keeps separate data and can erase it after 7 days without a visit; the app shows a yellow warning if you do.
- Deleting the Home Screen icon erases its games. Back up first.
- The iPad holds about 5 MB, which is roughly 130 full games. Home warns you when it is almost full. **Rosters & data → Settings & help → Display & device** shows how much is used. At the start of a new season: back up, then delete last season's games.

## Spreadsheet export
**Rosters & data → Export spreadsheet** makes one .xlsx file (this game, all games vs a team, or every game) with 10 tabs:
Read me, Games, Pitchers, Pitch mix by count, Count grid, Pitch results, Hitters, Hitter vs pitch, At-bats, Pitches.
Send it to Drive and open it in Google Sheets. Every tab has filters on the header row.

## Updating the app
1. Bump `VERSION` in `core.js` **and** `CACHE` in `sw.js` to the same number (for example `2.2.1` / `dugout-spray-v2.2.1`). The iPad only updates when `CACHE` changes.
2. Push to `main`. GitHub Pages republishes in about a minute.
3. On the iPad, an **⬆ Update** button appears (bottom of Home, or the top bar) the next time the app is opened with internet. You can also use **Rosters & data → Settings & help → Display & device → Check for update / Update app now**. Updating replaces the app's files only; games, notes and settings stay. (iOS often doesn't update Home Screen apps on its own, which is why this button exists.)
4. Check the version at the bottom of **Home** on the iPad.

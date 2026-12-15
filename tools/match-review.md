# Match Review

Open **Toolbox → Competition → Match Review** or visit `/match-review.html`. A link such as `/match-review.html?match=2026-USWACULT-Q18` opens the match and uses its saved start position.

## Update tournament data

The first event is in [curie-2026.mjs](../assets/match-review/curie-2026.mjs). The match array is in competition order.

- To correct a video start, set the match’s `start` to absolute seconds from the beginning of its YouTube archive. `field` selects that event’s video ID from `streams`. The page derives the display time and YouTube links. Existing local bookmarks keep their absolute archive positions when a match start is corrected.
- To update a driver assignment, set the match’s `driver` to the corresponding ID in `drivers`. Add a first-name display entry to that directory for a new driver.
- For a new tournament, add a data module using Curie’s event structure and register it in the event list in [model.mjs](../assets/match-review/model.mjs). Use a unique event ID and match labels unique within the event. Keep published IDs and labels stable so existing links and review backups keep working. Reference the shared team directory by number and add any new teams there.
- Give each match its red and blue lineups and official final scores. Store the team alliance’s Autonomous, TeleOp, and points from opponent penalties in `scoring`. If the season has a TeleOp scoring subset, set the event’s label and fill in `teleopDetail`. The subset is part of the TeleOp total. Use `scheduled` only for a known scheduled local match time.
- For BIOBUZZ matches, copy the official scorecard’s Auto and TeleOp `TIPS` rows into `hiveTips.red` and `hiveTips.blue`. Enter `0` for a recorded zero. These counts are separate from hive points in `scoring`.

## Review storage and playback

Reviews, bookmarks and follow-up actions are saved in the current browser profile under the site’s origin. **Copy match link** shares only the public match URL. To transfer local work, use **Export JSON** and **Import JSON**. Import previews any overlapping reviews and preserves them by default. **Delete this review** clears a single match after confirmation. If storage is blocked or unreadable, export the current session’s data before closing the page.

The viewer loads one YouTube embed for the selected match. Use YouTube’s settings for available playback speeds. If the embed or player controls are unavailable, open the external YouTube link and record the bookmark using its absolute video timestamp. No phase markers are inferred from match length.

## Run and test locally

From the repository root, run `python -m http.server 8000` and open `http://localhost:8000/tools.html`. Run the data and review tests with `node --test tools/match-review.test.mjs`. Use the browser to check field switching, embedded playback, bookmark seeking, and mobile layout.

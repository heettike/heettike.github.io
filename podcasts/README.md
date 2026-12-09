# podcasts

An archive of podcasts Heet has listened to. The site is static HTML on GitHub Pages. There is no build. The index and each episode page read JSON files from this folder.

## Add an episode

1. Save the episode at `podcasts/episodes/<slug>.json`. Copy the shape of the existing file. Fields:

   `slug`, `show`, `host`, `guest`, `title`, `episode`, `aired` (`YYYY-MM-DD`), `source_url`, `summary`, `takes`, `recommendations`, `clips`.

   Each clip is `{ "n", "file", "hook", "at", "len" }`. Keep `clips` in the order they should play.

2. Put the mp4s in `podcasts/clips/<slug>/`, named exactly as each clip's `file`. Plain git only. No Git LFS (GitHub Pages will not serve it). Keep each file under 100MB.

3. Add `"<slug>"` as the **first** item in `podcasts/catalog.json`. The index lists catalog order, newest added first, not air date.

4. Copy `podcasts/episode.html` to `podcasts/<slug>/index.html`. Do not edit the copy. The page takes the slug from the URL and loads the JSON.

That is the whole update. Shared layout lives in `podcasts.css`, `index.js`, and `episode.js`. Recopy `episode.html` onto existing episode folders only if that shell file itself changes.

## Playback

The episode page plays `clips` in order through one video element. When a clip ends, the next one starts. Speed defaults to 1.5×, and the 1× / 1.5× / 2× choice is stored in the browser under `podcast-playback-rate`. Picture-in-Picture stays on that same element as the source changes. Clip order in the JSON is the playlist order.

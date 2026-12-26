# TV programa

A static, installable TV guide (PWA) for the Lithuanian-language channels of the Telia Play **MIDI** plan:
14 days of history and about 9 days ahead. No dependencies and no build step beyond fetching the data.

- **Data:** Telia Play's public web API (`teliaplay.lt/api`), one request per channel. It needs no key, but it is
  undocumented and may change. It serves about 16 past days, so the whole guide is rebuilt on every run.
- **Hosting:** GitHub Pages, updated twice a day by `.github/workflows/deploy.yml`. If a fetch fails,
  the published guide stays as it was.
- **Offline:** the service worker keeps every day.

A "TV day" runs from 05:00 to 05:00, so late-night films are listed under the evening before.

## Rules

- **Channels** (`scripts/channels.mjs`): MIDI plan channels with a Lithuanian sound track. The sound track is
  checked again on every run; changes to the plan itself have to be made by hand. Programmes described as being in
  Russian are dropped.
- **Family films**, "Šeimos filmai" (`scripts/family.mjs`): not a series, at least an hour long, starting 05:00-22:00, not
  rated N-14 or S, and tagged as family, children's or animation. Use `ALWAYS` and `NEVER` there to correct single titles.

## Run locally

    node scripts/fetch-epg.mjs                 # Node 22+
    python3 -m http.server 8000 -d public      # http://localhost:8000

## Deploy

1. Create a GitHub repo and push this folder to `main`.
2. **Settings → Pages → Source**: choose **GitHub Actions**.
3. Under **Actions**, run "Update guide & deploy site" (a push made after step 2 also starts it).

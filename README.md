# David Akpughe's portfolio

Astro portfolio at https://www.davak.site.

## Development

```sh
npm install
npm run dev -- --background
npm run astro -- dev status
npm run astro -- dev logs
npm run astro -- dev stop
npm run build
```

## Experience and GitHub activity

The timeline shares job dates with the About page. Opening a role filters the public GitHub contribution calendar by date, including the first and last months. These are account-wide contributions. Where only the start year is known, the calendar includes that whole year.

The initial data lives in `src/data/github.json`. Run `npm run sync:github` to rebuild the saved years from GitHub. When the section comes into view, `/api/contributions` checks the current and previous years with an hourly cache on Vercel and in Astro development. It keeps the saved data if a request fails or daily counts disagree with GitHub's total. Use `npm test` to check calendar parsing, date filtering and playlist behavior.

## Spotify playlists

Press ⌘K or Ctrl+K on any page and enter a Spotify playlist title, month and year, or choose the headphones to browse all public playlists. Press Enter to start a mix in the floating Spotify player. The track list expands without interrupting playback. Spotify may require a tap or limit playback to previews.

The Music section shows recent public playlists. Link directly to the year picker with `/?playlists=monthly#music`. Titles beginning with a month and year, including `NOV'26`, `AUG 25` and `Jan23`, appear automatically. Multiple mixes for the same month remain separate.

- The page checks `/api/playlists` on load, when the tab becomes visible and every five minutes while visible. This Vercel function also runs in Astro development. It reads the public profile without account credentials and caches the latest cards for five minutes.
- The daily GitHub Actions workflow reads the full public list in Chrome and commits changes to `src/data/spotify.json` on the default branch. It needs Actions enabled, permission to push to that branch and a deployment that builds new commits. Static previews use the saved data.
- Run `npm run test:playlists` to check grouping and refresh behavior. Run `npm run sync:playlists` with Chrome installed to update the snapshot locally. If Spotify changes its public markup or returns an incomplete list, check the workflow logs and selectors in `scripts/`. The last successful snapshot remains available.

## Turntable

The daily playlist sync also refreshes `src/data/tracks.json` with up to three distinct tracks per monthly playlist. Only public song metadata is stored. The deck shuffles without repeats until the selection runs out. Playback starts on a tap using Spotify’s iFrame API. The listener’s Spotify session and browser determine preview length and whether an extra tap inside the embed is needed. Expand the song title to open the full track, visit the playlist or play the local DJ mix. The mix is also the fallback when the embed cannot load.

## Identity and search metadata

- `src/lib/site.ts` contains the biography, portrait, education, and official profile URLs. Set `completed` only for awarded qualifications.
- `src/layouts/Layout.astro` generates canonical URLs, social previews, and a linked JSON-LD graph for the person, portrait, website, organization, and page. The home and About pages use `ProfilePage`; write-ups use `TechArticle`.
- `astro.config.mjs` sets the production domain and generates the sitemap. Update the relevant `lastmod` date after meaningful page changes.
- `public/robots.txt` allows crawling and points to the sitemap.

## Google setup after deployment

These account steps remain manual; repository changes do not verify ownership or submit pages to Google.

1. Open [Google Search Console](https://search.google.com/search-console), add the Domain property `davak.site`, and verify ownership with the DNS TXT record Google provides at the domain's DNS provider.
2. Submit `https://www.davak.site/sitemap-index.xml` in the property's Sitemaps section.
3. Use URL Inspection on `https://www.davak.site/` and `https://www.davak.site/about/`. Run the live test and request indexing.
4. Check both URLs with [Google's Rich Results Test](https://search.google.com/test/rich-results) to validate the deployed profile markup.
5. Add `https://www.davak.site/` to your LinkedIn, GitHub, and Substack profiles, and keep their name and biography consistent with the site.
6. Monitor indexing in Search Console. If Google creates a Knowledge Panel for David Akpughe, use its “Claim this knowledge panel” option and follow [Google's verification process](https://support.google.com/knowledgepanel/answer/7534902?hl=en).

Structured data helps describe identity; it does not guarantee indexing, rankings, or a Knowledge Panel. See [Google's profile-page guidance](https://developers.google.com/search/docs/appearance/structured-data/profile-page) and [Knowledge Panel explanation](https://support.google.com/knowledgepanel/answer/9163198?hl=en).

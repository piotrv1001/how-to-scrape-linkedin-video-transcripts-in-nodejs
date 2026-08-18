# How to Scrape LinkedIn Video Transcripts in Node.js

This example shows how to get **AI transcripts of LinkedIn videos** — with the full post data attached — from Node.js, using the [LinkedIn Video Transcript Scraper](https://apify.com/piotrv1001/linkedin-video-transcript-scraper) actor on Apify. It is a usage example, not a scraper built from scratch: no browser automation, no HTML parsing, no speech-to-text plumbing on your side.

LinkedIn offers no transcript download and no API that returns spoken content, so video is the one part of the platform that stays invisible to search and analysis. This makes it text.

![LinkedIn video transcript scraper results](./linkedin_transcript_results.png)

## What this example does

- Calls the `piotrv1001/linkedin-video-transcript-scraper` actor with your input
- Waits for the run to finish
- Fetches results from the run's dataset
- Prints each transcript with its post context, and compares caption length against transcript length
- Filters transcripts by confidence score before they reach an LLM
- Turns `transcriptParagraphs` into timestamped, citable chunks ready to embed
- Estimates the run cost, rounding transcription minutes up the way billing does

## Prerequisites

- [Node.js](https://nodejs.org) 18 or newer
- An [Apify account](https://console.apify.com/sign-up) (free tier includes monthly usage credits)
- Your Apify API token — find it under **Settings → Integrations** in the Apify Console

## Installation

```bash
npm install
```

## Environment setup

```bash
cp .env.example .env
```

Then open `.env` and add your token:

```env
APIFY_TOKEN=your_apify_token_here
```

## Usage

```bash
npm start
```

## Code example

```js
import { ApifyClient } from 'apify-client';
import 'dotenv/config';

// Initialize the ApifyClient with your Apify API token
// Set APIFY_TOKEN in your .env file (copy .env.example to get started)
const client = new ApifyClient({
    token: process.env.APIFY_TOKEN,
});

// Prepare Actor input
// Company pages are more reliable to collect from than member profiles.
// `maxResults` is your cost control — billing is per post + per transcribed minute.
const input = {
    "profileUrls": ["https://www.linkedin.com/company/ted-conferences/"],
    "onlyVideoPosts": true,
    "includeOlderPosts": false,
    "includeComments": false,
    "language": "auto",
    "maxResults": 20
};

// Run the Actor and wait for it to finish
const run = await client.actor("piotrv1001/linkedin-video-transcript-scraper").call(input);

console.log('Results from dataset');
console.log(`💾 Check your data here: https://console.apify.com/storage/datasets/${run.defaultDatasetId}`);
const { items } = await client.dataset(run.defaultDatasetId).listItems();
console.log(`${items.length} posts\n`);

// The caption is a teaser; the transcript is the content.
const transcribed = items.filter((p) => p.transcript);
const words = (s) => (s ?? '').trim().split(/\s+/).filter(Boolean).length;

transcribed.forEach((post) => {
    console.log(`${post.authorName} — ${post.postedAt?.slice(0, 10)} — ${Math.round(post.durationSeconds)}s`);
    console.log(`  caption ${words(post.text)} words | transcript ${words(post.transcript)} words | confidence ${post.transcriptConfidence}`);
    console.log(`  ${post.transcript.slice(0, 140)}...`);
    console.log(`  ${post.postUrl}\n`);
});

// Speech-to-text errs on noisy audio. Gate on confidence before feeding an LLM.
const MIN_CONFIDENCE = 0.95;
const usable = transcribed.filter((p) => (p.transcriptConfidence ?? 0) >= MIN_CONFIDENCE);
console.log(`${usable.length}/${transcribed.length} transcripts above ${MIN_CONFIDENCE} confidence`);

// `transcriptParagraphs` already carries semantic boundaries with timestamps.
// Chunk on those instead of re-splitting by character count.
const chunks = usable.flatMap((post) =>
    (post.transcriptParagraphs ?? []).map((para) => ({
        text: para.text,
        postUrl: post.postUrl,
        author: post.authorName,
        postedAt: post.postedAt,
        start: para.start,
        end: para.end,
        speaker: para.speaker,
    }))
);

console.log(`${chunks.length} timestamped chunks ready to embed`);

// Billing rounds up to the next started minute.
const POST = 0.005, TRANSCRIPT = 0.008, MINUTE = 0.008;
const estimate = items.reduce((sum, p) => {
    if (!p.transcript) return sum + POST;
    return sum + POST + TRANSCRIPT + Math.ceil(p.durationSeconds / 60) * MINUTE;
}, 0);
console.log(`Estimated run cost: $${estimate.toFixed(3)}`);

// 📚 Want to learn more 📖? Go to → https://docs.apify.com/api/client/js/docs
```

## Example output

See [`sample-output.json`](./sample-output.json) for full records. Key fields returned per post:

| Field | Description |
| --- | --- |
| `activityId`, `postUrl` | Post identifier and direct link |
| `postedAt` | Publish timestamp |
| `discoveredVia` | Which profile or company page surfaced the post |
| `authorName`, `authorUrl`, `authorFollowers` | Who posted it and how large their audience is |
| `headline`, `text` | Opening line and full post copy |
| `likeCount`, `commentCount` | Engagement |
| `hasVideo`, `videoUrl`, `videoQuality` | Video presence and direct media link |
| `thumbnailUrl`, `durationSeconds` | Cover image and clip length |
| `transcript` | Full spoken text, punctuated and formatted |
| `transcriptLanguage`, `transcriptConfidence` | Detected language and model confidence |
| `transcriptParagraphs` | Timestamped segments with `text`, `start`, `end`, `speaker` |
| `comments` | Full comment thread, when `includeComments` is enabled |

## Input options

| Field | Type | Description |
| --- | --- | --- |
| `profileUrls` | Array | Member or company page URLs — their recent posts are collected automatically |
| `postUrls` | Array | Specific post URLs (`/posts/`, `/feed/update/`, or a bare activity ID) |
| `onlyVideoPosts` | Boolean | Skip posts with no video. On by default |
| `includeOlderPosts` | Boolean | Reach past the posts shown on the page. Member profiles only |
| `includeComments` | Boolean | Also return each post's comments |
| `language` | String | Spoken language, or `auto` to detect it (20+ languages) |
| `maxResults` | Integer | Cap on posts returned (default 20) |

## Use cases

- **Competitor messaging analysis** — what a rival's leadership actually claims on camera, verbatim
- **Content research** — mine hooks and formats at the sentence level, correlated against engagement
- **Sales intelligence** — what a target account's executives say publicly about their priorities
- **AI and RAG pipelines** — a dated, attributable text corpus of industry commentary
- **Repurposing** — turn your own video back catalogue into blog drafts, clips and subtitles

## Try the actor on Apify

**[Open the LinkedIn Video Transcript Scraper on Apify](https://apify.com/piotrv1001/linkedin-video-transcript-scraper)**

Pay-Per-Event pricing: `$0.005` per post, `$0.008` per video transcribed, `$0.008` per started minute. A typical sub-minute video costs about `$0.021` — roughly `$2.10` per 100 videos. Posts without video are skipped and never charged.

## Related resources

- Full guide: [How to Scrape LinkedIn Video Transcripts and Post Data](https://www.falconscrape.com/blog/how-to-scrape-linkedin-video-transcripts)
- Same job on another platform: [How to Scrape X (Twitter) Video Transcripts in Node.js](https://github.com/piotrv1001/how-to-scrape-x-twitter-video-transcripts-in-nodejs)
- [Apify JavaScript client docs](https://docs.apify.com/api/client/js/docs)

## License

MIT

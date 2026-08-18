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

// The caption is a teaser; the transcript is the content. This ratio is the
// whole reason the dataset exists, so it is worth printing once.
const transcribed = items.filter((p) => p.transcript);
const words = (s) => (s ?? '').trim().split(/\s+/).filter(Boolean).length;

transcribed.forEach((post) => {
    console.log(`${post.authorName} — ${post.postedAt?.slice(0, 10)} — ${Math.round(post.durationSeconds)}s`);
    console.log(`  caption ${words(post.text)} words | transcript ${words(post.transcript)} words | confidence ${post.transcriptConfidence}`);
    console.log(`  ${post.transcript.slice(0, 140)}...`);
    console.log(`  ${post.postUrl}\n`);
});

// Speech-to-text errs on noisy audio. Gate on confidence before feeding an LLM
// or an embedding model — 0.95 is a reasonable floor for clear speech.
const MIN_CONFIDENCE = 0.95;
const usable = transcribed.filter((p) => (p.transcriptConfidence ?? 0) >= MIN_CONFIDENCE);
console.log(`${usable.length}/${transcribed.length} transcripts above ${MIN_CONFIDENCE} confidence`);

// `transcriptParagraphs` already carries semantic boundaries with timestamps.
// Chunk on those instead of re-splitting by character count — you keep the
// timestamps, which is what lets an answer link back to the exact moment.
const chunks = usable.flatMap((post) =>
    (post.transcriptParagraphs ?? []).map((para) => ({
        text: para.text,
        // metadata below is what makes a RAG answer citable
        postUrl: post.postUrl,
        author: post.authorName,
        postedAt: post.postedAt,
        start: para.start,
        end: para.end,
        speaker: para.speaker,
    }))
);

console.log(`${chunks.length} timestamped chunks ready to embed`);

// Cost estimate: billing rounds up to the next started minute, so a 129.92s
// clip is charged as 3 minutes, not 2. Mirror that here or your estimate is low.
const POST = 0.005, TRANSCRIPT = 0.008, MINUTE = 0.008;
const estimate = items.reduce((sum, p) => {
    if (!p.transcript) return sum + POST;
    return sum + POST + TRANSCRIPT + Math.ceil(p.durationSeconds / 60) * MINUTE;
}, 0);
console.log(`Estimated run cost: $${estimate.toFixed(3)}`);

// 📚 Want to learn more 📖? Go to → https://docs.apify.com/api/client/js/docs

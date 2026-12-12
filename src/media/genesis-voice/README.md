# Genesis Museum read-aloud clips

Every caption of every Genesis Museum show (`src/js/timechain-genesis-shows.js` and `timechain-genesis-shows-*.js`), said by two voices of the open-source [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) text-to-speech model (Apache-2.0; credit in `CREDITS.md`): `george/` is `bm_george`, the voice a visitor starts with, and `heart/` is `af_heart`. The show's READ ALOUD toggle plays them, and its VOICE button changes between the two. The voices are the model's own; no clip imitates a person.

As recorded for the 32 shows: 287 clips a voice, MP3 (mono, 24 kHz, 40 kbps). George's run 36 minutes in 10.8 MB, Heart's 38 minutes in 11.3 MB; a clip is 2 to 22 seconds and 13 to 106 KB. George speaks at about 142 words a minute and Heart at about 135, counting the time they speak (the pauses between sentences aside); the recordings at the model's own speed ran at about 162 and 180.

## Names

A clip is `<voice>/<show key>-<hash>.mp3`. The hash is FNV-1a (32 bits, hex) of the caption exactly as it is written on screen (`clipOf` in the engine), so a caption that changes asks for a clip that is not there: that line is then read by the browser's own speech, where the device has an English voice of its own, until its clip is recorded, and the unit check `genesis voice` fails until every caption has its clip in each voice and no clip is left over.

`scripts/site.mjs` stages both folders at `/media/genesis-voice/`. The single-file page carries none: there the VOICE button is not shown, and the browser's speech reads where the device has an English voice of its own.

## Recording them again

Change or add a caption, and `npm run test:unit` fails at `genesis voice` until its clip is recorded in both voices. `scripts/genesis-voice.mjs` records them. It is an authoring tool, never part of a build, and the repository gains no dependency: the model's runner and the MP3 encoder are installed in a folder of your own outside it, and passed in.

```
mkdir ~/genesis-voice-tools && cd ~/genesis-voice-tools
npm install kokoro-js@1.2.1 @breezystack/lamejs@1.2.7

# then, from this repository:
node scripts/genesis-voice.mjs --tools ~/genesis-voice-tools                  # says every line that has no clip, deletes clips no caption names
node scripts/genesis-voice.mjs --tools ~/genesis-voice-tools --only merkle --force   # says one show again
node scripts/genesis-voice.mjs --list                                         # writes what would be said, and stops
```

`GENESIS_VOICE_TOOLS=<folder>` stands in for `--tools`; `--voice george` or `--voice heart` records one voice alone; `--out <folder>` writes somewhere else. The first run downloads the model (its full 32-bit weights, about 330 MB) into the tools folder. Commit the new clips and the deletions with the caption's change.

What it does:

1. The text of a line is its caption in its wording for the ear where it has one (`EAR`, below), through the engine's own `said` clean-up, then the spoken forms below (`scripts/genesis-voice-speech.mjs`).
2. It is cut where a speaker breathes (`pieces`): at each sentence's end and at a colon left in it. A full stop after an initial or a spelled abbreviation (Timothy C. May, E.C.D.S.A.) ends nothing.
3. Kokoro-82M says each piece on its own: the ONNX export `onnx-community/Kokoro-82M-v1.0-ONNX` with its full 32-bit weights (`fp32`; the 8-bit ones sound grainier and flatter), on the CPU, through `kokoro-js`, 24 kHz mono, slowed to about a lecturer's pace: George at 0.86 of the model's speed, Heart at 0.74, about 140 words a minute while speaking (Lecture 1 runs at about 139).
4. Silence under 1.2% of full scale is cut from both ends of each piece, and the pieces are laid end to end with the lecture's pauses between them, read from the lecture kit's own `PACE` (`src/js/lecture-kit.js`): its `gap` (0.32 s) between sentences, its `beat` (0.55 s) before a sentence that turns the argument (one starting But, So, Yet or Still), and 0.6 of a gap at a colon. 30 ms stay before the first sound and 120 ms after the last, the last 30 ms faded out, each join faded over 10 ms.
5. The whole line is brought to one loudness, -18 LUFS (ITU-R BS.1770 integrated: K-weighted, gated), its loudest sample never over -1.5 dBFS: lines sit at one level, as one speaker's, where bringing each one's loudest sample to the same height left a line with one sharp sound quieter than its neighbours.
6. It is encoded as MP3 (MPEG-2 Layer III, mono, 24 kHz, 40 kbps constant) with `@breezystack/lamejs`. Not less than 40 kbps: below it lamejs resamples 24 kHz to 22.05 kHz, and its resampler leaves the line all but silent (the first recordings, at 32 kbps, decoded to a peak of a few steps in 32767). The script refuses a clip whose frames are not at 24 kHz, and the unit check `genesis voice` reads every clip's frames: mono 24 kHz Layer III at 40 kbps, and loud enough to hear.

## Marks

A caption may carry a third element of marks. All but `wait` are read by the recorder alone, in the lecture kit's own terms (`MOODS`, `PACE`, `LIMITS.land`; docs/lectures.md), checked when it runs:

| Mark | What it does |
|---|---|
| `m: "grave"` | the line's mood, as a speed: grave and hushed 0.92 of the voice's, firm 0.96, excited 1.05, plain, warm and wry its own |
| `p: 0.4` | seconds of silence (up to 3) held before the line |
| `land: true` | its last sentence, at most 12 words, is the one the passage was built toward: said `PACE.slow` (1.35) times slower, never under 0.65 of the model's speed, after `PACE.land` (0.35 s) more silence |
| `wait: 2.3` | the engine's, not the recorder's: seconds the show slows by over the line while reading aloud (Timing, below) |

```
[46, "Its hash changes, and every hash above it, up to the root. Tampering shows.", { land: true }],
```

A mark, like a wording in `EAR` or a spoken form, changes no clip's name (the name hashes the screen text alone), so no check sees the old recording: record the line again with `--force`.

## Timing

A slower voice says many lines in longer than the show leaves them before the next caption. The engine holds the show's clock for a line still being said, which stands the hologram still. So a caption whose recording, in its longer voice, runs past the next caption carries `wait`: the seconds it needs, with 0.3 s to spare. While reading aloud is on in a recorded voice and the game's sound is not muted, the show runs evenly slower over that line's gap by that much (`update` in the engine), its parts and its words keeping step, and the line ends as the next one is due; otherwise the show runs at its own pace. The unit check `genesis voice` fails when a clip, after a re-recording, no longer fits its gap as its `wait` slows it. After recording, set `wait` from the recorder's log, the longer of the two voices' clip, less the gap to the next caption (or to the show's last 2.5 s), plus 0.3 s, rounded up to a tenth. Each line of the log is the voice, the clip, its seconds, its bytes and what was said.

## Wording for the ear

A caption written for the screen can come out flat aloud: a colon gets only a short pause, and the words after it are said as if they went on. `EAR` in `scripts/genesis-voice-speech.mjs` keeps, for such a caption exactly as written, the same facts in the order a speaker would say them ("Previous block: all zeros." is said "The previous block is all zeros."). A caption that turns to Bitcoin with "In Bitcoin:" is said "In Bitcoin, …". The recorder stops if `EAR` has a caption no show has any more, so a caption changed on screen is never said in its old words.

## Spoken forms

Used for the recordings alone; the captions on screen are never changed. In order:

| Written | Said |
|---|---|
| `SHA-256` | shah two fifty-six |
| `secp256k1` | seck P two five six K one |
| `256-bit` | two fifty-six bit |
| `3,072-bit` | three thousand and seventy-two bit |
| `ECDSA` | E.C.D.S.A. (its letters) |
| `FAQ` | F.A.Q. (its letters) |
| `ecash` | e-cash |
| `bitcoin.org` | bitcoin dot org |
| `G, 2G, 3G…` | G, two G, three G, and on. |
| `port 8333` | port eighty-three thirty-three |
| `IBM 4758` | IBM forty-seven fifty-eight |
| `Crypto '88` | Crypto eighty-eight |
| `5,950,176` | five million, nine hundred and fifty thousand, one hundred and seventy-six |
| `18:15:05 UTC` | eighteen fifteen and five seconds, UTC |
| `2083236893` (the nonce) | its ten digits, one at a time |
| `Szabo` | Sabo |
| `Wei Dai`, `Dai's` | Way Dye, Dye's |
| `Rivest`, `Shamir`, `Adleman` | Rivvest, Shameer, Aidelman |
| `Kademlia` | Kadem-lia |
| `Massias` | Massee-as |
| `nonce` | nonss |
| `Reston` | Resston |
| `Usenet` | Yooz net |
| `DigiCash` | Didgy-cash |
| `CyberCash`, `CyberCoin`, `CyberBucks`, `BitTorrent` | Cybercash, Cybercoin, Cyberbucks, Bit Torrent |
| `ARPANET`, `RPOW`, `CAN` (the hash table), `LR`, `PC`, `US` | Arpanet, R-POW, C.A.N., L.R., P.C., U.S. |
| `1979–80`, `1977–78` | nineteen seventy-nine to eighty, nineteen seventy-seven to seventy-eight |
| a day and its month (`3 January`) | the third of January |
| a decimal (`0.07`, `0.666`, `0.1`) | zero point zero seven, and so on, digit by digit |
| a year from 1900 to 2099 | nineteen seventy-four, two thousand and eight, twenty ten |
| any other number | in words (`170`: one hundred and seventy) |
| `–` between words | to |
| a caption that ends or begins with `…`, and the `·` after a show's name | a pause; no comma is left at either end of a line |
| a sentence that starts with a date | The third of January … |

The engine's `said` has already put `→` as "to", `§` as "section", `[7]` as 7, and `²`, `³`, `=`, `+`, `×`, `≥` as words.

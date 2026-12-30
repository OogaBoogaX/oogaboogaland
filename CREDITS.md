# Credits

Ooga Booga Land is public domain under [The Ooga Booga License](LICENSE). Third-party works retain their own licences or public-domain dedications, and some artwork is reserved by its owner, all listed below; their notices travel with the files that carry them.

## Aquarium Lounge slots

The original gorilla portraits, studio artwork and slot symbols in `src/js/poker-slot-art.js` were generated with OpenAI image generation for Ooga Booga Land.

## Poker foley

The approved table sounds (`src/js/poker-foley-data.js`) use recordings published under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/):

- Kenney Vleugels / Kenney.nl, [Casino Audio 1.1](https://kenney.nl/assets/casino-audio): cards and chips, from the author's original OGG archive.
- Magnesus recorded [Using playing cards](https://freesound.org/people/Magnesus/sounds/749323/), the table wash.
- SilverDubloons recorded the [riffle shuffle](https://freesound.org/people/SilverDubloons/sounds/817570/).
- Vrymaa recorded the [deal](https://freesound.org/people/Vrymaa/sounds/734631/).
- Pixel_Stick recorded the [check tap](https://freesound.org/people/Pixel_Stick/sounds/838083/).
- Flip_Book recorded the [chip landings, first two bets and pot](https://freesound.org/people/Flip_Book/sounds/850378/).
- fartheststar recorded the [third bet with clay chips](https://freesound.org/people/fartheststar/sounds/201808/).
- Joma86 recorded the [all-in push](https://freesound.org/people/Joma86/sounds/532861/).
- thatkellytrna recorded the [attention knocks](https://freesound.org/people/thatkellytrna/sounds/425780/).
- blukotek, [ticking of the clock 01.wav](https://freesound.org/people/blukotek/sounds/412751/): low-time and time-bank ticks.
- tonmayster, [desk bell center.mp3](https://freesound.org/people/tonmayster/sounds/685111/): expiration bell.

Freesound inputs are the publicly available HQ MP3 previews. Edits include trims, filtering, level matching, fades, panning and sequencing. The approved mixes are encoded as 160 kbps stereo MP3. See the [poker sound mapping](docs/poker-sounds.md) for the selected takes.

## Music

The High Rollers quartet plays six complete performances by the Musopen String Quartet. The source pages identify the recordings as public domain. The hosted site serves stereo AAC encodes of the original FLAC files.

- Wolfgang Amadeus Mozart, String Quartet No. 15 in D minor, K. 421, II. Andante (5:15). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Mozart_-_String_Quartet_No._15_in_D_minor,_K421_-_II._Andante_%28Musopen_String_Quartet%29.flac)
- Alexander Borodin, String Quartet No. 2 in D major, III. Notturno (9:07). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Borodin_-_String_Quartet_No._2_in_D_major_-_III._Notturno._Andante_%28Musopen_String_Quartet%29.flac)
- Wolfgang Amadeus Mozart, String Quartet No. 15 in D minor, K. 421, III. Minuetto (4:13). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Mozart_-_String_Quartet_No._15_in_D_minor,_K421_-_III._Minuetto_%28Allegretto%29_%28Musopen_String_Quartet%29.flac)
- Antonín Dvořák, String Quartet No. 12 in F major, Op. 96, II. Lento (7:51). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Dvo%C5%99%C3%A1k_-_String_Quartet_No._12_in_F_major,_Op._96_%27American%27_-_II._Lento_%28Musopen_String_Quartet%29.flac)
- Joseph Haydn, String Quartet in D major, Op. 64 No. 5, The Lark, I. Allegro moderato (6:12). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Haydn_-_String_Quartet%2C_Op._64_No._5_in_D_major_%27The_Lark%27_-_I._Allegro_moderato_%28Musopen_String_Quartet%29.flac)
- Ludwig van Beethoven, String Quartet No. 6 in B-flat major, Op. 18 No. 6, II. Adagio ma non troppo (7:02). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Beethoven_-_String_Quartet_No._6_in_B_flat_major%2C_Op._18_No._6_-_II._Adagio%2C_ma_non_troppo_%28Musopen_String_Quartet%29.flac)

The performance cues use the [OpenScore String Quartets](https://github.com/OpenScore/StringQuartets/tree/2614b0b2958dd1ce3f52e172a43e5f4d0e29570f) transcriptions of Mozart (sq7294793, movements II and III), Borodin (sq10675759, movement III), Dvořák (sq8885439, movement II), Haydn (sq7284122, movement I) and Beethoven (sq9719026, movement II), released under [CC0 1.0](https://github.com/OpenScore/StringQuartets/blob/2614b0b2958dd1ce3f52e172a43e5f4d0e29570f/LICENSE.txt). The four parts were aligned offline to the Musopen recordings. Bow travel and fingering are reconstructed for the clankers.

The players tune between pieces with two recordings, published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/):

- FreqMan, [violin tuning.wav](https://freesound.org/people/FreqMan/sounds/25454/): the violin's A, D–A and G–D (`src/audio/quartet/tuning-violin.mp3`).
- Sirderf, [Cello - Tuning - Close.wav](https://freesound.org/people/Sirderf/sounds/332286/): the cello's A and a low string (`src/audio/quartet/tuning-cello.mp3`).

The inputs are the publicly available HQ MP3 previews (SHA-256 `470b56af83d1bfe9a43a66d058bbaadfba11ad115a668bb8b47e77f8fff6fc7d` and `2f53471864a20e39246c2debf4ca2b75b4dc8c0dd02c4d6056348d9a9bf6c9b3`). Edits: the violin from 0.7 s for 5.8 s and the cello from 0.75 s for 6.9 s, each faded in and out, loudness-matched to the quartet (-23 LUFS) and encoded as 160 kbps stereo MP3.

The casino floor plays eight recordings. They were level-matched and re-encoded to 48 kHz stereo AAC. Four-Way, In Shadows, Joy and Fireside Jazz have short tail trims and fades. Rests separate the numbers. Pitch and tempo are unchanged. Playing cues are estimated from the recordings.

- [Four-Way](https://freemusicarchive.org/music/William_Ross/Aim_to_Stay/William_Ross_Chernoffs_Nomads_-_Aim_to_Stay_-_05_Four-Way/) and [In Shadows](https://freemusicarchive.org/music/William_Ross/Aim_to_Stay/William_Ross_Chernoffs_Nomads_-_Aim_to_Stay_-_02_In_Shadows/), William Ross Chernoff’s Nomads, [Free Music Archive edition of Aim to Stay](https://archive.org/details/aimtostay), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Carson Tworow wrote In Shadows.
- [Joy](https://gpeters.com/listen.php), Geoff Peters (https://gpeters.com), performed by the Geoff Peters Trio on Quiet Night, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- [Night on the Docks - Sax](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100137), Kevin MacLeod (incompetech.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Four recordings by **Otomusu** remain subject to [Otomusu’s terms](https://www.otomusu.com/en/license/). These allow use and editing in games and prohibit redistribution of the recordings as standalone assets. Otomusu uses generative AI and edits the results.

- [Saxophone at the Midnight Bar](https://www.otomusu.com/en/music/真夜中のバーのサックス/)
- [Rain at the Detective Agency](https://www.otomusu.com/en/music/探偵事務所の雨音/)
- [Late Night Swing Lounge](https://www.otomusu.com/en/music/深夜のスウィング・ラウンジ/)
- [Fireside Jazz on a Snowy Night](https://www.otomusu.com/en/music/雪の夜の暖炉ジャズ/)

## Genesis Museum voices

The Genesis Museum shows' read-aloud clips (`src/media/genesis-voice/`) are spoken by [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open-weight text-to-speech model by hexgrad released under [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0), in two of its own voices: `bm_george` (George) and `af_heart` (Heart). They were made by `scripts/genesis-voice.mjs` with the [ONNX export](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) through [kokoro-js](https://github.com/hexgrad/kokoro/tree/main/kokoro.js) (Apache-2.0), trimmed, levelled and encoded as 40 kbps mono MP3. The folder's README has the recipe and the spoken forms.

## Code

- LifeHash v2 (`src/js/lifehash.js`), adapted from Blockchain Commons' bc-lifehash. Copyright 2019 Blockchain Commons, LLC. BSD-2-Clause-Patent; the full notice is in the file's header.

## Sky Moon

The sky moon uses the 2019 LROC Wide Angle Camera color mosaic and LOLA elevation data from NASA’s [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/), visualized by Ernie Wright with scientist Noah Petro. The LROC team at Arizona State University assembled the mosaic. OBL projects the near side onto a disc and stores its brightness and terrain slopes for lighting in the game.

## Ember Den Moon

The lunar surface uses the 2K LROC Wide Angle Camera color mosaic and the 4-pixel-per-degree LOLA elevation map from NASA’s Scientific Visualization Studio, visualized by Ernie Wright with scientist Noah Petro. The bundled material combines relief shading with an original field of impact craters in the shape of a Bitcoin symbol. [CGI Moon Kit and dataset credits](https://svs.gsfc.nasa.gov/4720/)

## Ember Den Charging Bull

The original in-game Charging Bull model takes its pose from Arturo Di Modica’s sculpture at Bowling Green. [The artist’s estate](https://arturodimodica.com/works/charging-bull/)

## Whale Watch onyx

The storm cloud uses Victor Slyotov’s 2006 photograph of polished agate onyx. The photographer permits reuse and derivatives with attribution. The game crops the specimen, reduces its resolution and grades its bands to black, silver and amber. [Original photograph and permission](https://commons.wikimedia.org/wiki/File:AgateOnyxSl-.jpg)

## HQ room 33 artwork

The images in `src/js/headquarters-33-art.js` (the floor print, crest, glyph, back wall and night scene of HQ room 33) are the property of Without Rulers apparel and appear in Ooga Booga Land with its permission. They are not covered by The Ooga Booga License and are not available for resale. Any other use must be approved by GitHub user [rules-without-rulers](https://github.com/rules-without-rulers).

## Valhodl's Frey

Frey's head, hands and the shapes of her limbs and torso (`src/js/keep-frey-data.js`) come from the [Human Base Meshes](https://download.blender.org/demo/asset-bundles/human-base-meshes/) 1.4.1 by Blender Studio, released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Her colours, in the same file, are cut from an original picture created by GitHub user [rules-without-rulers](https://github.com/rules-without-rulers).

## Valhodl's ships

The dragon hide of Valhodl's longships and galleon, their sails' dragon and its flame (`src/js/keep-longship-data.js`) are taken from an original picture created by GitHub user [rules-without-rulers](https://github.com/rules-without-rulers), and the ships are modelled after it.

Old Gunnar's shipwright's hall in Valhodl (`src/js/keep-stall.js`, `src/js/keep-stall-data.js`) is modelled after a picture of a merchant's stall supplied by GitHub user [rules-without-rulers](https://github.com/rules-without-rulers).

Old Gunnar himself (`src/js/keep-gunnar.js`) is modelled after a picture supplied by GitHub user [rules-without-rulers](https://github.com/rules-without-rulers), and the ship on his cloak, the knot on his red cloth and his brooches (`src/js/keep-gunnar-data.js`) are cut from it. His head and the hand round his plans start from Frey's Human Base Meshes data, above.

The couch before the fire in Valhodl's great lounge, the high seats of its Founders Hall (`src/js/keep-couch.js`) and the lounge's fireplace and its ship crest (`src/js/keep-hearth.js`) are modelled after pictures supplied by GitHub user [rules-without-rulers](https://github.com/rules-without-rulers).

## Valhodl's twelve words

The Alchemy Room's words (`src/js/keep-bip39-data.js`) are the English word list of [BIP 39](https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki) by Marek Palatinus, Pavol Rusnak, Aaron Voisine and Sean Bowe, unchanged. The BIP is under the MIT License; the list's own directory states no separate licence.

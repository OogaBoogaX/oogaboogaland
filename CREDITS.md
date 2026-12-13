# Credits

Ooga Booga Land is public domain under [The Ooga Booga License](LICENSE). Third-party works retain their own licences or public-domain dedications, listed below; their notices travel with the files that carry them.

## Poker foley

The approved table sounds and casino room bed (`src/js/poker-foley-data.js`) use recordings published under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/):

- Kenney Vleugels / Kenney.nl, [Casino Audio 1.1](https://kenney.nl/assets/casino-audio): cards and chips, from the author's original OGG archive.
- SilverDubloons recorded the [riffle shuffle](https://freesound.org/people/SilverDubloons/sounds/817570/).
- Vrymaa recorded the [deal](https://freesound.org/people/Vrymaa/sounds/734631/).
- Pixel_Stick recorded the [check tap](https://freesound.org/people/Pixel_Stick/sounds/838083/).
- Flip_Book recorded the [chip landings, first two bets and pot](https://freesound.org/people/Flip_Book/sounds/850378/).
- fartheststar recorded the [third bet with clay chips](https://freesound.org/people/fartheststar/sounds/201808/).
- Joma86 recorded the [all-in push](https://freesound.org/people/Joma86/sounds/532861/).
- thatkellytrna recorded the [attention knocks](https://freesound.org/people/thatkellytrna/sounds/425780/).
- blukotek, [ticking of the clock 01.wav](https://freesound.org/people/blukotek/sounds/412751/): low-time and time-bank ticks.
- tonmayster, [desk bell center.mp3](https://freesound.org/people/tonmayster/sounds/685111/): expiration bell.
- craigsmith, [G16-05-Casino Ambience.wav](https://freesound.org/people/craigsmith/sounds/438129/): vintage casino room bed.
- Breviceps, [Busy Room Ambience / People talking in background #2](https://freesound.org/people/Breviceps/sounds/465699/): distant crowd texture.

Freesound inputs are the publicly available HQ MP3 previews. Edits include trims, filtering, level matching, fades, panning, sequencing and ambience layering. The approved mixes are encoded as 160 kbps stereo MP3. See the [poker sound mapping](docs/poker-sounds.md) for the selected takes.

## Music

The High Rollers quartet plays four complete performances by the Musopen String Quartet. The source pages identify the recordings as public domain. The hosted site serves stereo AAC encodes of the original FLAC files.

- Wolfgang Amadeus Mozart, String Quartet No. 15 in D minor, K. 421, II. Andante (5:15). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Mozart_-_String_Quartet_No._15_in_D_minor,_K421_-_II._Andante_%28Musopen_String_Quartet%29.flac)
- Alexander Borodin, String Quartet No. 2 in D major, III. Notturno (9:07). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Borodin_-_String_Quartet_No._2_in_D_major_-_III._Notturno._Andante_%28Musopen_String_Quartet%29.flac)
- Wolfgang Amadeus Mozart, String Quartet No. 15 in D minor, K. 421, III. Minuetto (4:13). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Mozart_-_String_Quartet_No._15_in_D_minor,_K421_-_III._Minuetto_%28Allegretto%29_%28Musopen_String_Quartet%29.flac)
- Antonín Dvořák, String Quartet No. 12 in F major, Op. 96, II. Lento (7:51). [Source recording and dedication](https://commons.wikimedia.org/wiki/File:Dvo%C5%99%C3%A1k_-_String_Quartet_No._12_in_F_major,_Op._96_%27American%27_-_II._Lento_%28Musopen_String_Quartet%29.flac)

The performance cues use the [OpenScore String Quartets](https://github.com/OpenScore/StringQuartets/tree/2614b0b2958dd1ce3f52e172a43e5f4d0e29570f) transcriptions of Mozart (sq7294793, movements II and III), Borodin (sq10675759, movement III) and Dvořák (sq8885439, movement II), released under [CC0 1.0](https://github.com/OpenScore/StringQuartets/blob/2614b0b2958dd1ce3f52e172a43e5f4d0e29570f/LICENSE.txt). The four parts were aligned offline to the Musopen recordings. Bow travel and fingering are reconstructed for the clankers.

The casino floor plays the following complete instrumental recordings by **Kevin MacLeod (incompetech.com)**, licensed under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). The published MP3s have been level-matched and encoded as 48 kHz stereo AAC for segmented playback. No sections have been cut.

- [I Knew a Guy](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100199)
- [Backbay Lounge](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700068)
- [Night on the Docks - Sax](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100137)

The earlier Ember Den lounge recordings (`src/js/lounge-track-*.js`), retained for pages that supply the older playlist format. Each track was re-encoded from the published MP3 to AAC (M4A) at 96 kbps stereo; nothing was cut or mixed.

- "Lobby Time" Kevin MacLeod (incompetech.com)
  Licensed under Creative Commons: By Attribution 4.0
  https://creativecommons.org/licenses/by/4.0/
- "Cool Vibes" Kevin MacLeod (incompetech.com)
  Licensed under Creative Commons: By Attribution 4.0
  https://creativecommons.org/licenses/by/4.0/
- "Vibing Over Venus" Kevin MacLeod (incompetech.com)
  Licensed under Creative Commons: By Attribution 4.0
  https://creativecommons.org/licenses/by/4.0/
- "Bossa Antigua" Kevin MacLeod (incompetech.com)
  Licensed under Creative Commons: By Attribution 4.0
  https://creativecommons.org/licenses/by/4.0/

The downloadable page includes mono AAC encodings of the same four lounge recordings.

## Genesis Museum voices

The Genesis Museum shows' read-aloud clips (`src/media/genesis-voice/`) are spoken by [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open-weight text-to-speech model by hexgrad released under [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0), in two of its own voices: `bm_george` (George) and `af_heart` (Heart). They were made by `scripts/genesis-voice.mjs` with the [ONNX export](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) through [kokoro-js](https://github.com/hexgrad/kokoro/tree/main/kokoro.js) (Apache-2.0), trimmed, levelled and encoded as 40 kbps mono MP3. The folder's README has the recipe and the spoken forms.

## Code

- LifeHash v2 (`src/js/lifehash.js`), adapted from Blockchain Commons' bc-lifehash. Copyright 2019 Blockchain Commons, LLC. BSD-2-Clause-Patent; the full notice is in the file's header.

## Ember Den Moon

The lunar surface uses the 2K LROC Wide Angle Camera color mosaic and the 4-pixel-per-degree LOLA elevation map from NASA’s Scientific Visualization Studio, visualized by Ernie Wright with scientist Noah Petro. The bundled material combines relief shading with an original field of impact craters in the shape of a Bitcoin symbol. [CGI Moon Kit and dataset credits](https://svs.gsfc.nasa.gov/4720/)

## Ember Den Charging Bull

The original in-game Charging Bull model takes its pose from Arturo Di Modica’s sculpture at Bowling Green. [The artist’s estate](https://arturodimodica.com/works/charging-bull/)

## Whale Watch onyx

The storm cloud uses Victor Slyotov’s 2006 photograph of polished agate onyx. The photographer permits reuse and derivatives with attribution. The game crops the specimen, reduces its resolution and grades its bands to black, silver and amber. [Original photograph and permission](https://commons.wikimedia.org/wiki/File:AgateOnyxSl-.jpg)

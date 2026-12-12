// How a Genesis Museum caption is said by the recorded voices (scripts/genesis-voice.mjs): its wording for the ear
// (`EAR`) where the screen's would come out flat, the engine's own `said` clean-up, then the spoken forms below, in
// order, and last its cut into the pieces said one at a time (`pieces`). Used for the recordings alone; the captions on
// screen are never changed. src/media/genesis-voice/README.md lists the same forms for a reader.
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORDINAL = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth", "twenty-first", "twenty-second", "twenty-third", "twenty-fourth", "twenty-fifth", "twenty-sixth", "twenty-seventh", "twenty-eighth", "twenty-ninth", "thirtieth", "thirty-first"];
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const two = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ""));
export const cardinal = (n) => {
  if (n < 100) return two(n);
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${two(n % 100)}` : ""}`;
  if (n < 1e6) return `${cardinal(Math.floor(n / 1000))} thousand${n % 1000 ? `${n % 1000 < 100 ? " and" : ","} ${cardinal(n % 1000)}` : ""}`;
  return `${cardinal(Math.floor(n / 1e6))} million${n % 1e6 ? `, ${cardinal(n % 1e6)}` : ""}`;
};
export const year = (n) => {
  if (n === 2000) return "two thousand";
  if (n > 2000 && n < 2010) return `two thousand and ${ONES[n - 2000]}`;
  const tail = n % 100;
  return `${two(Math.floor(n / 100))} ${tail === 0 ? "hundred" : tail < 10 ? `oh ${ONES[tail]}` : two(tail)}`;
};
const digits = (s) => s.split("").map((d) => ONES[+d]).join(", ");
// A caption's wording for the ear, keyed by the caption exactly as it is written: the same facts in the order a speaker
// would say them, where the screen's colon or brackets would be read flat and rushed. A key no caption has any more
// stops the recorder, so a caption changed on screen is not said in its old words.
export const EAR = {
  // ---- merkle ----
  "Each one is hashed (Bitcoin uses SHA-256, twice): a short fingerprint of exactly what it says.": "Each one is hashed. Bitcoin uses SHA-256, twice. The hash is a short fingerprint of exactly what it says.",
  "…until one hash is left: the Merkle root. It stands for all eight.": "…until one hash is left, the Merkle root. It stands for all eight.",
  "Now change one digit of one transaction: 0.07 becomes 0.08.": "Now change one digit of one transaction, so 0.07 becomes 0.08.",
  "To prove Kai → Lea is in the block, you need only three hashes: its path's partners.": "To prove Kai → Lea is in the block, you need only three hashes, the partners along its path.",
  "Light wallets check a payment with just such a path: the whitepaper's reference [7].": "Light wallets check a payment with just such a path. In the whitepaper, this is reference [7].",
  // ---- internetworking, public keys, signatures, generals ----
  "No receipt comes back for it, so the sender sends it again: the end hosts, not the network, see every byte through.": "No receipt comes back for it, so the sender sends it again. The end hosts, not the network, see every byte through.",
  "In Bitcoin: the open network it runs on. Anyone may run a node; each keeps TCP links to its peers, on port 8333…": "In Bitcoin, this is the open network it runs on. Anyone may run a node, and each keeps TCP links to its peers, on port 8333…",
  "…and both hold the same colour: a shared secret that never crossed the line.": "…and both hold the same colour, a shared secret that never crossed the line.",
  "The paper does it with numbers, not paint. Its larger idea: a key you can publish, paired with one you keep, and signatures.": "The paper does it with numbers, not paint. Its larger idea was a key you can publish, paired with one you keep, and signatures.",
  "Pick two primes and keep them secret. Multiply them: that is easy.": "Pick two primes and keep them secret. Multiplying them is easy.",
  "From the primes come two keys: a public one for everyone, a private one for the owner alone.": "From the primes come two keys. A public one for everyone, and a private one for the owner alone.",
  "…though made on an elliptic curve (ECDSA or Schnorr), not with RSA's large primes.": "…though made on an elliptic curve, with ECDSA or Schnorr, not with RSA's large primes.",
  "But some are traitors, and tell one neighbour ATTACK and the other RETREAT.": "But some are traitors, and tell one neighbour to attack, and the other to retreat.",
  // ---- blind signatures, elliptic curves, crypto anarchy, DigiCash ----
  "The signature went through the carbon onto the note inside. Take off the envelope: a signed note.": "The signature went through the carbon onto the note inside. Take off the envelope, and there is a signed note.",
  "In Bitcoin: no bank signs; every node checks every coin itself. The price: payments are public, not blinded.": "In Bitcoin, no bank signs. Every node checks every coin itself. The price is that payments are public, not blinded.",
  "Take a curve like this one: y² = x³ + 7.": "Take a curve like this one, y² = x³ + 7.",
  "Its points can be added. Draw a line through P and Q: it strikes the curve at one more point.": "Its points can be added. Draw a line through P and Q, and it strikes the curve at one more point.",
  "Now add one point, G, to itself again and again: G, 2G, 3G… The point jumps about the curve.": "Now add one point, G, to itself, again and again. G, 2G, 3G… The point jumps about the curve.",
  "In Bitcoin: this very equation, secp256k1, over a 256-bit prime field. Small keys keep every transaction short.": "In Bitcoin, the curve secp256k1 uses this very equation, over a 256-bit prime field. Small keys keep every transaction short.",
  "A private key is a number; the public key is that many additions of G. Every spend is signed with it: ECDSA, and Schnorr since Taproot in 2021.": "A private key is a number, and the public key is that many additions of G. Every spend is signed with it, by ECDSA, and by Schnorr since Taproot in 2021.",
  "Its argument: with public-key cryptography and anonymous networks, people can deal with one another…": "It argued that with public-key cryptography and anonymous networks, people can deal with one another…",
  "In Bitcoin: no mechanism comes from the leaflet. It is context: the culture the later money ideas grew in.": "In Bitcoin, no mechanism comes from the leaflet. It is context, the culture the later money ideas grew in.",
  "It put his blind signatures to work as ecash: coins kept on your own PC.": "It put his blind signatures to work as ecash, with coins kept on your own PC.",
  "The bank cannot trace the coin back to you. Private digital cash, running: CyberBucks from 1994, real dollars at Mark Twain Bank from 1995.": "The bank cannot trace the coin back to you. This was private digital cash, running. CyberBucks from 1994, and real dollars at Mark Twain Bank from 1995.",
  // ---- time-stamping, PGP, cypherpunks, the manifesto ----
  "So every certificate is tied to the one before it: a chain.": "So every certificate is tied to the one before it, in a chain.",
  "Alter an old one and its hash changes: it no longer matches the hash the next one holds. To hide that, every later certificate must be remade.": "Alter an old one and its hash changes, so it no longer matches the hash the next one holds. To hide that, every later certificate must be remade.",
  "And the newest hash was printed where nobody can change it: in the New York Times' classified ads, every week from 1995.": "And the newest hash was printed where nobody can change it, in the New York Times' classified ads, every week from 1995.",
  "With Dave Bayer, in 1993, they batched documents under one Merkle root: as every Bitcoin block does.": "With Dave Bayer, in 1993, they batched documents under one Merkle root, as every Bitcoin block does.",
  "In Bitcoin: the whitepaper's \"timestamp server\" is this idea; it cites them as [3], [4] and [5].": "In Bitcoin, the whitepaper's timestamp server is this idea. It cites them as references [3], [4] and [5].",
  "But is that really Bob's key? People sign one another's keys to vouch for them: a web of trust, with no authority in the middle.": "But is that really Bob's key? People sign one another's keys to vouch for them. It is a web of trust, with no authority in the middle.",
  "September 1992, the Bay Area: Eric Hughes, Timothy C. May and John Gilmore hold a first meeting. Jude Milhon names them cypherpunks.": "September 1992, in the Bay Area. Eric Hughes, Timothy C. May and John Gilmore hold a first meeting. Jude Milhon names them cypherpunks.",
  "In Bitcoin: the whitepaper cites both: b-money as reference [1], Hashcash as reference [6].": "In Bitcoin, the whitepaper cites both, b-money as reference [1] and Hashcash as reference [6].",
  "Line by line and brick by brick, the tools go up: privacy is built, not asked for.": "Line by line and brick by brick, the tools go up. Privacy is built, not asked for.",
  "In Bitcoin: in 2009 the software was released the same way, free and open, under a pen name never tied to a real person.": "In Bitcoin, the software was released the same way in 2009, free and open, under a pen name never tied to a real person.",
  "Its ledger, though, is public: the privacy comes from keys with no names on them.": "Its ledger, though, is public. The privacy comes from keys with no names on them.",
  // ---- CyberCash, the Cyphernomicon, How to Make a Mint ----
  "In 1996 came CyberCoin: micropayments, a few cents for a page.": "In 1996 came CyberCoin, for micropayments, a few cents for a page.",
  "In Bitcoin: no gateway and no card. The payer signs a transaction; nodes relay it, and miners write it into the ledger…": "In Bitcoin, there is no gateway and no card. The payer signs a transaction, nodes relay it, and miners write it into the ledger…",
  "The whitepaper names the cost: middlemen make small, casual payments impractical.": "The whitepaper names the cost. Middlemen make small, casual payments impractical.",
  "The cypherpunks' FAQ, posted as version 0.666 on 10 September 1994: a document the length of a book.": "The cypherpunks' FAQ, posted as version 0.666 on 10 September 1994, was a document the length of a book.",
  "Chapter after chapter of what the list had worked out: anonymous remailers, digital cash, reputations, and the politics round them.": "Chapter after chapter of what the list had worked out. Anonymous remailers, digital cash, reputations, and the politics round them.",
  "Withdrawal: the bank signs a coin blind and gives it to you.": "At withdrawal, the bank signs a coin blind and gives it to you.",
  "Payment: you hand the coin to a shop. Deposit: the shop returns it to the bank.": "At payment, you hand the coin to a shop. At deposit, the shop returns it to the bank.",
  // ---- Hashcash, smart contracts, property titles, b-money ----
  "The problem: sending a million emails costs a spammer almost nothing.": "The problem is that sending a million emails costs a spammer almost nothing.",
  "Checking the stamp takes the receiver a single hash. Costly to make, instant to check: proof of work.": "Checking the stamp takes the receiver a single hash. Costly to make, instant to check. That is proof of work.",
  "Put in the coin. The machine tests one rule: is it enough?": "Put in the coin. The machine tests one rule. Is it enough?",
  "If it is, the drink comes out. No clerk and no court: the contract is enforced by the mechanism itself.": "If it is, the drink comes out. No clerk and no court. The contract is enforced by the mechanism itself.",
  "He asked how far protocols on public networks could take that: agreements enforced by code.": "He asked how far protocols on public networks could take that, to agreements enforced by code.",
  "In Bitcoin: every coin is locked by a small script, a condition a spend must meet. Most often: a signature for this key.": "In Bitcoin, every coin is locked by a small script, a condition a spend must meet. Most often, that is a signature for this key.",
  "Meet it and the coin moves; fail, and every node refuses. Bitcoin's scripts are small and deliberately limited: a first answer.": "Meet it and the coin moves. Fail, and every node refuses. Bitcoin's scripts are small and deliberately limited, a first answer.",
  "Szabo's proposal: a club of servers, each keeping a copy of the same register.": "Szabo proposed a club of servers, each keeping a copy of the same register.",
  "A forged transfer fails: it lacks the owner's signature, and the honest servers outvote a cheat…": "A forged transfer fails. It lacks the owner's signature, and the honest servers outvote a cheat…",
  "Every participant keeps their own copy of the accounts: how much money belongs to whom.": "Every participant keeps their own copy of the accounts, showing how much money belongs to whom.",
  "In Bitcoin: b-money is the whitepaper's first reference, [1]. In 2010 Satoshi wrote that Bitcoin is an implementation of Wei Dai's b-money proposal and Nick Szabo's Bitgold.": "In Bitcoin, b-money is the whitepaper's first reference. In 2010 Satoshi wrote that Bitcoin is an implementation of Wei Dai's b-money proposal and Nick Szabo's Bitgold.",
  "What replaced the assumption is the chain of work: blocks put every transfer in one order, the same for everyone.": "What replaced the assumption is the chain of work. Blocks put every transfer in one order, the same for everyone.",
  // ---- the virtual specialist, web points, game gold, BitTorrent, hash tables ----
  "It stands here as context, for its era of software markets: a market kept by one company's program, where Bitcoin's ledger has no keeper.": "It stands here as context, for its era of software markets. It was a market kept by one company's program, where Bitcoin's ledger has no keeper.",
  "Beenz, from London: points you earn at websites. Flooz, from New York: gift money you buy.": "Beenz, from London, were points you earn at websites. Flooz, from New York, was gift money you buy.",
  "They showed the demand: people wanted money native to the web. A company's promise was not enough.": "They showed the demand. People wanted money native to the web. A company's promise was not enough.",
  "Inside an online game the players earn gold: a number on the game company's server.": "Inside an online game the players earn gold, a number on the game company's server.",
  "Nobody can print coins outside the rules, or take a balance away: every node checks every block against the same rules.": "Nobody can print coins outside the rules, or take a balance away. Every node checks every block against the same rules.",
  "Peers favour those who give back: tit for tat. Give, and pieces flow to you.": "Peers favour those who give back. Tit for tat. Give, and pieces flow to you.",
  "Thousands of peers, no server, and one question: who holds this key?": "Thousands of peers, no server, and one question. Who holds this key?",
  "Each peer knows only a few others: its neighbour, and peers ever further round the ring.": "Each peer knows only a few others, its neighbour, and peers ever further round the ring.",
  "In Bitcoin: no hash table. Bitcoin chose gossip over lookup…": "In Bitcoin, there is no hash table. Bitcoin chose gossip over lookup…",
  // ---- RPOW, bit gold, Liberty Reserve ----
  "Finney's reusable proofs of work: send your token to a server…": "With Finney's reusable proofs of work, you send your token to a server…",
  "In Bitcoin: no server at all. Proof of work secures a ledger that every node keeps.": "In Bitcoin, there is no server at all. Proof of work secures a ledger that every node keeps.",
  "Szabo says he conceived it in 1998. It starts with a challenge: a string of bits.": "Szabo says he conceived it in 1998. It starts with a challenge, a string of bits.",
  "Work on it until you find a solution: a proof of work, costly to make and easy to check.": "Work on it until you find a solution, a proof of work, costly to make and easy to check.",
  "Each solved puzzle is a piece of bit gold: scarce, because it cost work.": "Each solved puzzle is a piece of bit gold, scarce because it cost work.",
  "In Bitcoin: Satoshi named Bitgold beside b-money in 2010. The chain of proofs of work is here: each block builds on the last.": "In Bitcoin, Satoshi named Bitgold beside b-money in 2010. The chain of proofs of work is here. Each block builds on the last.",
  "It issued its own units: LR dollars and LR euros.": "It issued its own units, LR dollars and LR euros.",
  // ---- Satoshi, the whitepaper, the genesis block ----
  "What is known is what was published under the name. 18 August 2008: the domain bitcoin.org is registered.": "What is known is what was published under the name. On 18 August 2008, the domain bitcoin.org is registered.",
  "31 October 2008: the whitepaper goes to the cryptography mailing list.": "On 31 October 2008, the whitepaper goes to the cryptography mailing list.",
  "3 January 2009: the genesis block, carrying that day's headline from The Times.": "On 3 January 2009 comes the genesis block, carrying that day's headline from The Times.",
  "8 January 2009: Bitcoin 0.1 is announced to the same list. Block 1 follows the next day.": "On 8 January 2009, Bitcoin 0.1 is announced to the same list. Block 1 follows the next day.",
  "12 December 2010: the last forum post. The software passes to Gavin Andresen and the other developers.": "On 12 December 2010 comes the last forum post. The software passes to Gavin Andresen and the other developers.",
  "Nine pages, posted to the cryptography mailing list: \"a purely peer-to-peer version of electronic cash\".": "Nine pages, posted to the cryptography mailing list, describing, in its own words, a purely peer-to-peer version of electronic cash.",
  "It joins pieces that already stood in this room. First, signatures: a coin is a chain of them, each owner signing it over to the next.": "It joins pieces that already stood in this room. First, signatures. A coin is a chain of them, each owner signing it over to the next.",
  "Third, a rule: the longest chain, the one with the most work, is the record. To rewrite it, an attacker must redo the work and outrun everyone.": "Third, a rule. The longest chain, the one with the most work, is the record. To rewrite it, an attacker must redo the work and outrun everyone.",
  "Eight references stand at its foot: b-money, Massias and others, Haber and Stornetta three times, Hashcash, Merkle, and Feller on probability.": "Eight references stand at its foot. B-money, Massias and others, Haber and Stornetta three times, Hashcash, Merkle, and Feller on probability.",
  "What was missing was the network, nine weeks away: the genesis block is dated 3 January 2009.": "What was missing was the network, nine weeks away. The genesis block is dated 3 January 2009.",
  "Previous block: all zeros. There was none before it.": "The previous block is all zeros. There was none before it.",
  "Time: 3 January 2009, 18:15:05 UTC. Bits: the target, at the easiest difficulty. Nonce: 2083236893, the number that made it work.": "Its time is 3 January 2009, 18:15:05 UTC. Its bits set the target, at the easiest difficulty. Its nonce is 2083236893, the number that made it work.",
  "Hash the header twice, and out comes a hash below the target, starting with ten zero digits: the proof of work.": "Hash the header twice, and out comes a hash below the target, starting with ten zero digits. That is the proof of work.",
  "The block holds one transaction: fifty new bitcoin, paid to one address. The software never lets anyone spend them.": "The block holds one transaction, fifty new bitcoin, paid to one address. The software never lets anyone spend them.",
  "And in that transaction, a line of text: a headline from that morning's Times. It proves the block was not made earlier.": "And in that transaction is a line of text, a headline from that morning's Times. It proves the block was not made earlier."
};
// In order: whole phrases first, then names, then dates, years and what numbers are left, then the punctuation.
export const SPOKEN = [
  // ---- signs and abbreviations ----
  [/\bSHA-256\b/g, "shah two fifty-six"],
  [/\bsecp256k1\b/g, "seck P two five six K one"],
  [/\b256-bit\b/g, "two fifty-six bit"],
  [/\b3,072-bit\b/g, "three thousand and seventy-two bit"],
  [/\bECDSA\b/g, "E.C.D.S.A."],
  [/\bFAQ\b/g, "F.A.Q."],
  [/\becash\b/g, "e-cash"],
  [/\bbitcoin\.org\b/g, "bitcoin dot org"],
  [/\bG, 2G, 3G,?\s*/g, "G, two G, three G, and on. "],
  [/\bport 8333\b/g, "port eighty-three thirty-three"],
  [/\bIBM 4758\b/g, "IBM forty-seven fifty-eight"],
  [/\bCrypto '88\b/g, "Crypto eighty-eight"],
  [/\b5,950,176\b/g, "five million, nine hundred and fifty thousand, one hundred and seventy-six"],
  [/\b18:15:05 UTC\b/g, "eighteen fifteen and five seconds, UTC"],
  [/\b2083236893\b/g, (m) => digits(m)],
  // ---- names the voice would misread ----
  [/\bSzabo/g, "Sabo"],
  [/\bWei Dai/g, "Way Dye"],
  [/\bDai's\b/g, "Dye's"],
  [/\bRivest\b/g, "Rivvest"],
  [/\bShamir\b/g, "Shameer"],
  [/\bAdleman\b/g, "Aidelman"],
  [/\bKademlia\b/g, "Kadem-lia"],
  [/\bMassias\b/g, "Massee-as"],
  [/\b([Nn])once\b/g, "$1onss"],
  [/\bReston\b/g, "Resston"],
  [/\bUsenet\b/g, "Yooz net"],
  [/\bDigiCash\b/g, "Didgy-cash"],
  [/\bCyberCash\b/g, "Cybercash"],
  [/\bCyberCoin\b/g, "Cybercoin"],
  [/\bCyberBucks\b/g, "Cyberbucks"],
  [/\bBitTorrent\b/g, "Bit Torrent"],
  // ---- capitals the voice would spell, shout or misread ----
  [/\bARPANET\b/g, "Arpanet"],
  [/\bRPOW\b/g, "R-POW"],
  [/\bCAN\b/g, "C.A.N."],
  [/\bLR\b/g, "L.R."],
  [/\bPC\b/g, "P.C."],
  [/\bUS\b/g, "U.S."],
  // ---- dates, years, numbers ----
  [/\b(\d{4})–(\d{2})\b/g, (_, a, b) => `${year(+a)} to ${two(+b)}`],
  [new RegExp(`\\b(\\d{1,2}) (${MONTHS})\\b`, "g"), (_, d, m) => `the ${ORDINAL[+d]} of ${m}`],
  [/\b(\d+)\.(\d+)\b/g, (_, a, b) => `${cardinal(+a)} point ${b.split("").map((d) => ONES[+d]).join(" ")}`],
  [/\b(19|20)\d\d\b/g, (m) => year(+m)],
  [/\b\d+\b/g, (m) => cardinal(+m)],
  // ---- punctuation the clean-up leaves ----
  [/–/g, " to "],
  [/\s+,/g, ","],
  [/^[\s,]+|[\s,]+$/g, ""],
  [/\s{2,}/g, " "],
  // ---- a sentence that starts with a date said in words ----
  [/(^|[.!?] )the (\w+ of )/g, "$1The $2"],
  // ---- a show's turn to Bitcoin, said as a sentence opens rather than as a heading ----
  [/^In Bitcoin: /, "In Bitcoin, "]
];
export const spoken = (text, said) => SPOKEN.reduce((out, [from, to]) => out.replace(from, to), said(Object.hasOwn(EAR, text) ? EAR[text] : text)).trim();
// A line as it is said, cut where a speaker breathes: at each sentence's end, and at a colon left in it (a semicolon
// stays inside its take, which the voice pauses at itself).
// Each piece says what comes before it: `sentence`, `turn` (a sentence that turns the argument: But, So, Yet, Still)
// or `clause`; the first piece `start`. A full stop after an initial or a spelled abbreviation (Timothy C. May,
// E.C.D.S.A.) ends no sentence.
export const pieces = (say) => {
  const out = [];
  let from = 0, before = "start";
  const cut = (at, next) => { const text = say.slice(from, at).trim(); if (text) out.push({ text, before }); from = at; before = next; };
  for (const m of say.matchAll(/([.!?:])["\u201d]?\s+(?=["\u201c]?[A-Za-z])/g)) {
    const end = m.index + m[0].length, head = say.slice(from, m.index + 1);
    if (m[1] === "." && /(?:^|[\s(])(?:[A-Z]\.)+$/.test(head)) continue;
    if ((m[1] === "." || m[1] === "!" || m[1] === "?") && !/^["\u201c]?[A-Z]/.test(say.slice(end))) continue;
    cut(m.index + m[0].trimEnd().length, ".!?".includes(m[1]) ? /^["\u201c]?(?:But|So|Yet|Still)\b/.test(say.slice(end)) ? "turn" : "sentence" : "clause");
  }
  cut(say.length, "");
  return out;
};
// The clip's name: FNV-1a (32 bits) of the caption as it is written, as timechain-genesis-shows.js names it.
export const hash = (text) => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); };

// A conservative, dependency-free minifier for the files scripts/distribution-modules.mjs writes
// (js/main-<hash>.js, each data-defer group, the jumbotron's snapshot, css/style-<hash>.css) and the World Map's
// stylesheet. It only takes out comments and whitespace; it renames nothing and rewrites no literal. The portable page
// (oogaboogaland.html) uses the same checks one module at a time.
//
// JavaScript goes through a real tokenizer (strings, template literals with nested `${}`, regular expressions told
// from division by the token before them, comments), and whitespace between two tokens is kept only where it means
// something: one space where the tokens would otherwise run together (`a in b`, `a + +b`, `1 .x`, `/re/ in`), and a
// newline wherever dropping it could change how automatic semicolon insertion reads the code. A newline goes only when
// the token before it cannot end a statement (`=`, `(`, `,`, an operator) or the token after it cannot start one
// (`)`, `.`, `,`, `?`, a binary operator); otherwise it stays. Comments carrying a licence or copyright notice (or
// opening `/*!`) stay where they are, a run of `//` lines as one notice, with the whitespace round them.
// `pack` checks its own work before it returns: the significant tokens of the result must equal the source's, and the
// result must compile, or the build stops.
//
// CSS: comments go (but `/*!`), whitespace collapses to one space, and the space goes beside `{`, `}`, `;` and `,` and
// after `:` (never before, which is a descendant combinator in `a :hover`); strings, escapes and unquoted url() stay
// as they are, and so does whitespace round `+`, `-`, `>`, `~`, `(` and `)` (calc(), media queries, combinators).
import vm from "node:vm";

const KEEP = /licen[cs]e|copyright|\(c\)|spdx|creative commons|cc by|@preserve/i;

// Every punctuator, longest first; `?.` only when no digit follows (`a?.5:b` is a conditional).
const PUNCTUATORS = [">>>=", "...", "===", "!==", "**=", "<<=", ">>=", ">>>", "&&=", "||=", "??=",
  "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**",
  "{", "}", "(", ")", "[", "]", ";", ",", "<", ">", "+", "-", "*", "/", "%", "&", "|", "^", "!", "~", "?", ":", "=", ".", "@"];
// Two characters that would read as the start of a longer token (or a comment) if their tokens touched.
const JOINS = new Set(["//", "/*", "*/", "<!", "->"]);
for (const p of PUNCTUATORS) if (p.length > 1) JOINS.add(p.slice(0, 2));
// The punctuators by their first character, longest first.
const BY_FIRST = new Map();
for (const p of PUNCTUATORS) BY_FIRST.set(p.charCodeAt(0), [...(BY_FIRST.get(p.charCodeAt(0)) || []), p]);
// After these a statement cannot end, so no semicolon can be inserted before the next token.
const OPEN_AFTER = new Set(["{", "(", "[", ",", ";", ":", "?", ".", "?.", "...", "=>", "=", "==", "===", "!=", "!==", "<", ">", "<=", ">=",
  "+", "-", "*", "/", "%", "**", "&", "|", "^", "!", "~", "&&", "||", "??", "<<", ">>", ">>>",
  "+=", "-=", "*=", "/=", "%=", "**=", "&=", "|=", "^=", "<<=", ">>=", ">>>=", "&&=", "||=", "??="]);
// These cannot start a statement, so a newline before them never ends one. `*` is left out (a generator method
// after a class field), as are `+`, `-`, `/`, `<`, `(`, `[` and `` ` ``, which can.
const CLOSE_BEFORE = new Set([")", "]", "}", ",", ";", ":", "?", ".", "?.", "=", "==", "===", "!=", "!==", ">", ">=", "<=",
  "%", "**", "&", "|", "^", "&&", "||", "??", "<<", ">>", ">>>",
  "+=", "-=", "*=", "/=", "%=", "**=", "&=", "|=", "^=", "<<=", ">>=", ">>>=", "&&=", "||=", "??="]);
// Keywords after which `/` opens a regular expression.
const REGEX_AFTER_WORD = new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else",
  "yield", "await", "extends"]);
const CONTROL = new Set(["if", "while", "for", "with"]);

const isLine = (c) => c === 10 || c === 13 || c === 0x2028 || c === 0x2029;
const isSpace = (c) => c === 32 || c === 9 || c === 11 || c === 12 || c === 0xa0 || c === 0xfeff || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x202f || c === 0x205f || c === 0x3000;
const isDigit = (c) => c >= 48 && c <= 57;
// Identifier characters, `\` for \u escapes, `#` for private names; anything past ASCII but whitespace counts.
const isWord = (c) => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || isDigit(c) || c === 36 || c === 95 || c === 92 || c === 35
  || (c >= 0x80 && !isSpace(c) && !isLine(c));

// Splits JavaScript into tokens: { kind, text } with kind word, number, string, template, regex, punct, plus the trivia
// kinds space, line (whitespace holding a line terminator) and comment (with `line` set when it holds one). Throws on
// anything unterminated rather than guess.
export function jsTokens(src) {
  const tokens = [], n = src.length;
  // `{` and `${` openers; `(` openers remember whether a control keyword preceded them.
  const braces = [], parens = [];
  let i = 0, last = null, beforeLast = null;
  const push = (kind, start, end) => {
    const token = { kind, text: src.slice(start, end) };
    tokens.push(token);
    if (kind !== "space" && kind !== "line" && kind !== "comment") { beforeLast = last; last = token; }
    return token;
  };
  const regexAllowed = () => {
    if (!last) return true;
    const t = last.text;
    switch (last.kind) {
      case "number": case "string": case "regex": return false;
      case "template": return t.endsWith("${");
      case "word": return REGEX_AFTER_WORD.has(t) && !(beforeLast && (beforeLast.text === "." || beforeLast.text === "?."));
      default:
        if (t === "]" || t === "++" || t === "--") return false;
        if (t === ")") return last.control === true;
        // `}` closes a block far more often than an object literal; a misread span stays verbatim, and `pack`'s
        // compile check stops the build on one that desynchronises.
        return true;
    }
  };
  // Scans a template's text from just past its opening `` ` `` or `}` to just past `` ` `` or `${`.
  const templateFrom = (start, from) => {
    let j = from;
    for (;;) {
      if (j >= n) throw new Error(`minify: unterminated template at ${start}`);
      const c = src.charCodeAt(j);
      if (c === 92) { j += 2; continue; }
      if (c === 96) { push("template", start, j + 1); return j + 1; }
      if (c === 36 && src.charCodeAt(j + 1) === 123) { push("template", start, j + 2); braces.push("${"); return j + 2; }
      j++;
    }
  };
  while (i < n) {
    const c = src.charCodeAt(i);
    if (isSpace(c) || isLine(c)) {
      let j = i, line = false;
      while (j < n) { const d = src.charCodeAt(j); if (isLine(d)) line = true; else if (!isSpace(d)) break; j++; }
      push(line ? "line" : "space", i, j);
      i = j;
      continue;
    }
    if (c === 47) { // `/`
      const d = src.charCodeAt(i + 1);
      if (d === 47) {
        let j = i + 2;
        while (j < n && !isLine(src.charCodeAt(j))) j++;
        push("comment", i, j);
        i = j;
        continue;
      }
      if (d === 42) {
        const end = src.indexOf("*/", i + 2);
        if (end < 0) throw new Error(`minify: unterminated comment at ${i}`);
        const token = push("comment", i, end + 2);
        token.line = [...token.text].some((ch) => isLine(ch.charCodeAt(0)));
        i = end + 2;
        continue;
      }
      if (regexAllowed()) {
        let j = i + 1, inClass = false, closed = false;
        while (j < n) {
          const e = src.charCodeAt(j);
          if (isLine(e)) break;
          if (e === 92) { j += 2; continue; }
          if (e === 91) inClass = true;
          else if (e === 93) inClass = false;
          else if (e === 47 && !inClass) { closed = true; j++; break; }
          j++;
        }
        if (closed) {
          while (j < n && isWord(src.charCodeAt(j)) && src.charCodeAt(j) !== 92 && src.charCodeAt(j) !== 35) j++;
          push("regex", i, j);
          i = j;
          continue;
        }
        // Not a regular expression after all (no closing `/` on the line): read it as division.
      }
    }
    if (c === 34 || c === 39) { // a string
      let j = i + 1;
      for (;;) {
        if (j >= n) throw new Error(`minify: unterminated string at ${i}`);
        const e = src.charCodeAt(j);
        if (e === 92) { j += src.charCodeAt(j + 1) === 13 && src.charCodeAt(j + 2) === 10 ? 3 : 2; continue; }
        if (e === c) { j++; break; }
        if (e === 10 || e === 13) throw new Error(`minify: unterminated string at ${i}`);
        j++;
      }
      push("string", i, j);
      i = j;
      continue;
    }
    if (c === 96) { i = templateFrom(i, i + 1); continue; }
    if (isDigit(c) || (c === 46 && isDigit(src.charCodeAt(i + 1)))) {
      let j = i;
      if (c === 48 && /[xXoObB]/.test(src[i + 1] || "")) { j += 2; while (j < n && /[0-9a-fA-F_n]/.test(src[j])) j++; }
      else {
        while (j < n && /[0-9_]/.test(src[j])) j++;
        if (src[j] === ".") { j++; while (j < n && /[0-9_]/.test(src[j])) j++; }
        if (src[j] === "e" || src[j] === "E") { j++; if (src[j] === "+" || src[j] === "-") j++; while (j < n && /[0-9_]/.test(src[j])) j++; }
        if (src[j] === "n") j++;
      }
      if (j < n && isWord(src.charCodeAt(j))) throw new Error(`minify: unexpected character after number at ${j}`);
      push("number", i, j);
      i = j;
      continue;
    }
    if (isWord(c)) {
      let j = i + 1;
      while (j < n && isWord(src.charCodeAt(j)) && src.charCodeAt(j) !== 35) j++;
      push("word", i, j);
      i = j;
      continue;
    }
    if (c === 125 && braces.length && braces[braces.length - 1] === "${") { braces.pop(); i = templateFrom(i, i + 1); continue; }
    let p = null;
    for (const q of BY_FIRST.get(c) || []) if (src.startsWith(q, i) && !(q === "?." && isDigit(src.charCodeAt(i + 2)))) { p = q; break; }
    if (!p) throw new Error(`minify: unexpected character ${JSON.stringify(src[i])} at ${i}`);
    const before = last;
    const token = push("punct", i, i + p.length);
    if (p === "{") braces.push("{");
    else if (p === "}") { if (braces.pop() !== "{") throw new Error(`minify: unbalanced } at ${i}`); }
    else if (p === "(") parens.push(!!before && before.kind === "word" && CONTROL.has(before.text));
    else if (p === ")") token.control = parens.pop() === true;
    i += p.length;
  }
  if (braces.length) throw new Error("minify: unbalanced braces at the end");
  return tokens;
}

const trivia = (t) => t.kind === "space" || t.kind === "line" || t.kind === "comment";

// Whether two tokens would read differently with nothing between them.
const needsSpace = (a, b) => {
  const x = a.text.charCodeAt(a.text.length - 1), y = b.text.charCodeAt(0);
  if (isWord(x) && isWord(y)) return true;
  if (a.kind === "regex" && isWord(y)) return true;
  if (a.kind === "number" && y === 46) return true;
  if (x === 46 && isDigit(y)) return true;
  return JOINS.has(a.text[a.text.length - 1] + b.text[0]);
};

// A comment is kept if it opens `/*!` or names a licence or copyright, or if it is one of a run of `//` lines (with
// only whitespace between them) of which one does.
function keepComment(comment, gap) {
  if (comment.text.startsWith("/*!") || KEEP.test(comment.text)) return true;
  if (!comment.text.startsWith("//")) return false;
  const at = gap.indexOf(comment);
  for (const step of [-1, 1]) {
    for (let k = at + step; k >= 0 && k < gap.length; k += step) {
      const g = gap[k];
      if (g.kind === "comment") { if (!g.text.startsWith("//")) break; if (KEEP.test(g.text)) return true; }
      else if (g.kind === "line" && /\n[^\n]*\n/.test(g.text.replace(/\r\n?/g, "\n"))) break; // a blank line ends the run
    }
  }
  return false;
}

export function minifyJs(src, original = null) {
  const tokens = jsTokens(src), out = [];
  let prev = null, gap = [];
  for (const t of tokens) {
    if (trivia(t)) { gap.push(t); continue; }
    if (original) original.push(t.text);
    if (prev) {
      if (gap.some((g) => g.kind === "comment" && keepComment(g, gap))) {
        // A notice stays with the whitespace round it, a newline still a newline.
        for (const g of gap) out.push(g.kind === "comment" ? (keepComment(g, gap) ? g.text : g.line ? "\n" : " ") : g.kind === "line" ? "\n" : " ");
      } else if (gap.length) {
        const line = gap.some((g) => g.kind === "line" || g.line);
        if (line && !(prev.kind === "punct" && OPEN_AFTER.has(prev.text)) && !(t.kind === "punct" && CLOSE_BEFORE.has(t.text))) out.push("\n");
        else if (needsSpace(prev, t)) out.push(" ");
      }
    } else {
      for (const g of gap) if (g.kind === "comment" && keepComment(g, gap)) out.push(g.text, "\n");
    }
    out.push(t.text);
    prev = t;
    gap = [];
  }
  for (const g of gap) if (g.kind === "comment" && keepComment(g, gap)) out.push("\n", g.text);
  return out.join("");
}

// The tokens that carry meaning, comments and whitespace left out.
export const significant = (src) => jsTokens(src).filter((t) => !trivia(t)).map((t) => t.text);

const isIdent = (ch) => /[\w-]/.test(ch) || ch > "\x7f";
export function minifyCss(src) {
  const out = [], n = src.length;
  // `space`: whitespace waiting to be written or dropped; `glued`: a comment stood between the last text and the next.
  let i = 0, space = false, glued = false, escaped = false;
  const lastChar = () => { for (let k = out.length - 1; k >= 0; k--) if (out[k].length) return out[k][out[k].length - 1]; return ""; };
  const emit = (text, isEscape = false) => {
    const a = lastChar(), b = text[0];
    if (space && a) {
      // `a:hover` and `a :hover` differ, so only the space after a colon goes, and not an escaped one (`.a\: b`) or
      // one an empty value needs (`--x: ;`).
      const afterColon = a === ":" && !escaped;
      if (!"{};,".includes(a) && !"{};,".includes(b) && !afterColon) out.push(" ");
      else if (afterColon && (b === ";" || b === "}")) out.push(" ");
    } else if (glued && a && isIdent(a) && isIdent(b)) out.push(" "); // `a/**/b` never becomes `ab`
    space = glued = false;
    escaped = isEscape;
    out.push(text);
  };
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) throw new Error(`minify: unterminated CSS comment at ${i}`);
      if (src[i + 2] === "!") emit(src.slice(i, end + 2));
      else glued = true;
      i = end + 2;
      continue;
    }
    if (c === "\\") { emit(src.slice(i, i + 2), true); i += 2; continue; }
    if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f") { space = true; i++; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      for (;;) {
        if (j >= n) throw new Error(`minify: unterminated CSS string at ${i}`);
        if (src[j] === "\\") { j += 2; continue; }
        if (src[j] === c) { j++; break; }
        if (src[j] === "\n") throw new Error(`minify: unterminated CSS string at ${i}`);
        j++;
      }
      emit(src.slice(i, j));
      i = j;
      continue;
    }
    if (/^url\(/i.test(src.slice(i, i + 4)) && !/[\w-]/.test(src[i - 1] || "")) {
      let j = i + 4;
      while (j < n && /\s/.test(src[j])) j++;
      if (src[j] !== '"' && src[j] !== "'") {
        const end = src.indexOf(")", j);
        if (end < 0) throw new Error(`minify: unterminated url( at ${i}`);
        emit(src.slice(i, end + 1));
        i = end + 1;
        continue;
      }
    }
    // The last declaration's `;` goes before its `}`.
    if (c === "}" && lastChar() === ";" && !escaped) { out[out.length - 1] = out[out.length - 1].slice(0, -1); space = false; }
    emit(c);
    i++;
  }
  return out.join("");
}

// Minifies one staged file's text by kind ("js" or "css"). A JavaScript result is checked before it is returned.
export function pack(text, kind) {
  if (kind === "css") return minifyCss(text);
  if (kind !== "js") throw new Error(`minify: unknown kind ${kind}`);
  // Save the original spelling while reading the input. Only the output needs
  // a second tokenization to verify that every significant token survived.
  const before = [], packed = minifyJs(text, before), after = significant(packed);
  if (before.length !== after.length || before.some((t, k) => t !== after[k])) throw new Error("minify: the tokens changed");
  new vm.Script(packed); // throws on a syntax error
  return packed;
}

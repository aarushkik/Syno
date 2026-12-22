// BM25 keyword search. It matches words, not meanings: "car" will not find "automobile".

const COMMON = new Set(
  "a about after again all also am an and any are as at be been before but by can could did do does for from get give had has have he her here him his how i if in into is it its just like me more my no not of on one or our out please she should so some tell than that the their them then there these they this to up us was we were what when where which who why will with would you your".split(" "),
);

/** Reduces simple word endings so "tests", "testing", and "tested" all match "test". */
export function stem(word: string): string {
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return word;
  let w = word;
  if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "y";
  else if (/(?:ss|x|z|ch|sh|o)es$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) w = w.slice(0, -1);
  const cut = /^(.*[aeiouy].*?)(?:ing|ed|ly)$/.exec(w);
  if (cut?.[1] && cut[1].length >= 3) {
    w = cut[1];
    if (/([b-df-hj-np-tv-z])\1$/.test(w) && !/(?:ll|ss|zz)$/.test(w)) w = w.slice(0, -1);
  }
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

/** Splits text into search words. Keeps each stem next to the word it came from. */
function words(text: string): { stem: string; word: string }[] {
  const spaced = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, "$1 $2")
    .toLowerCase();
  const found: { stem: string; word: string }[] = [];
  for (const [word] of spaced.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (COMMON.has(word)) continue;
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(word)) {
      // These languages don't put spaces between words, so match pairs of characters.
      const chars = [...word];
      if (chars.length === 1) found.push({ stem: word, word });
      for (let i = 0; i + 1 < chars.length; i++) found.push({ stem: chars[i]! + chars[i + 1]!, word: chars[i]! + chars[i + 1]! });
    } else if (word.length > 1 || /\d/.test(word)) {
      found.push({ stem: stem(word), word });
    }
  }
  return found;
}

type Doc = { counts: Map<string, number>; length: number };
const cache = new Map<string, Doc>();

function readDoc(text: string): Doc {
  const known = cache.get(text);
  if (known) return known;
  const counts = new Map<string, number>();
  const list = words(text);
  for (const { stem } of list) counts.set(stem, (counts.get(stem) ?? 0) + 1);
  const doc = { counts, length: list.length };
  if (cache.size > 5_000) cache.clear();
  cache.set(text, doc);
  return doc;
}

/** Scores every text against the query. 0 means no useful word in common. */
export function rank(query: string, texts: string[]): number[] {
  const terms = [...new Set(words(query).map((w) => w.stem))];
  const docs = texts.map(readDoc);
  const scores = docs.map(() => 0);
  const averageLength = docs.reduce((n, d) => n + d.length, 0) / (docs.length || 1) || 1;
  for (const term of terms) {
    const containing = docs.reduce((n, d) => n + (d.counts.has(term) ? 1 : 0), 0);
    if (!containing) continue;
    const rarity = Math.log(1 + (docs.length - containing + 0.5) / (containing + 0.5));
    docs.forEach((doc, i) => {
      const count = doc.counts.get(term);
      if (count) scores[i]! += (rarity * count * 2.2) / (count + 1.2 * (0.25 + (0.75 * doc.length) / averageLength));
    });
  }
  return scores;
}

/** The query's own words that also appear in the text, for explaining a match. */
export function sharedWords(query: string, text: string): string[] {
  const { counts } = readDoc(text);
  return [...new Set(words(query).filter((w) => counts.has(w.stem)).map((w) => w.word))];
}

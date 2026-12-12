import type { NanoContextEntry, NanoContextRanking } from "./types.js";

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "do", "for",
  "from", "has", "have", "he", "her", "his", "how", "if", "in", "into", "is",
  "it", "its", "just", "may", "me", "my", "no", "not", "of", "on", "or", "our",
  "out", "she", "so", "some", "such", "than", "that", "the", "their", "them",
  "then", "there", "these", "they", "this", "to", "too", "up", "us", "use",
  "was", "we", "were", "what", "when", "where", "which", "who", "will", "with",
  "you", "your",
]);

const BM25_K1 = 1.2;
const BM25_B = 0.75;

/** Rank context entries by semantic relevance, length, or a custom scoring function. */
export function rankContextEntries(
  entries: NanoContextEntry[],
  query: string,
  ranker: NanoContextRanking = "semantic",
): Array<NanoContextEntry & { score: number }> {
  if (entries.length === 0) return [];

  if (ranker === "length") {
    return [...entries]
      .sort((a, b) => a.value.length - b.value.length)
      .map((entry) => ({ ...entry, score: 0 }));
  }

  if (typeof ranker === "function") {
    return entries
      .map((entry) => ({ ...entry, score: ranker(entry, query) }))
      .sort((a, b) => {
        if (Math.abs(b.score - a.score) >= 1e-9) return b.score - a.score;
        return a.value.length - b.value.length;
      });
  }

  const queryTerms = uniqueTerms(tokenize(query));
  if (queryTerms.length === 0) {
    return [...entries]
      .sort((a, b) => a.value.length - b.value.length)
      .map((entry) => ({ ...entry, score: 0 }));
  }

  const docs = entries.map((entry) => {
    const tokens = tokenize(`${splitIdentifier(entry.key)} ${entry.value}`);
    const counts = new Map<string, number>();
    for (const token of tokens) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    return { entry, length: tokens.length, counts };
  });

  const avgDocLength = Math.max(
    1,
    docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length,
  );
  const docFreq = new Map<string, number>();
  for (const term of queryTerms) {
    let df = 0;
    for (const doc of docs) {
      if (doc.counts.has(term)) df += 1;
    }
    docFreq.set(term, df);
  }

  const totalDocs = docs.length;
  return docs
    .map((doc) => ({
      ...doc.entry,
      score: computeBm25(queryTerms, doc.counts, doc.length, avgDocLength, docFreq, totalDocs),
    }))
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) >= 1e-9) return b.score - a.score;
      return a.value.length - b.value.length;
    });
}

/** Compute the BM25 semantic relevance score for a single context entry. */
export function scoreContextRelevance(
  entry: NanoContextEntry,
  query: string,
  allEntries: NanoContextEntry[] = [entry],
): number {
  const corpus = allEntries.includes(entry) ? allEntries : [entry, ...allEntries];
  const queryTerms = uniqueTerms(tokenize(query));
  if (queryTerms.length === 0) return 0;

  const docs = corpus.map((item) => {
    const tokens = tokenize(`${splitIdentifier(item.key)} ${item.value}`);
    const counts = new Map<string, number>();
    for (const token of tokens) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    return { item, length: tokens.length, counts };
  });

  const target = docs.find((doc) => doc.item === entry) ?? docs[0];
  const avgDocLength = Math.max(
    1,
    docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length,
  );
  const docFreq = new Map<string, number>();
  for (const term of queryTerms) {
    let df = 0;
    for (const doc of docs) {
      if (doc.counts.has(term)) df += 1;
    }
    docFreq.set(term, df);
  }

  return computeBm25(queryTerms, target.counts, target.length, avgDocLength, docFreq, docs.length);
}

function computeBm25(
  queryTerms: string[],
  termCounts: Map<string, number>,
  docLength: number,
  avgDocLength: number,
  docFreq: Map<string, number>,
  totalDocs: number,
): number {
  if (docLength === 0) return 0;
  let score = 0;
  for (const term of queryTerms) {
    const tf = termCounts.get(term) ?? 0;
    if (tf === 0) continue;
    const df = docFreq.get(term) ?? 0;
    const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
    const norm = (tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * (docLength / avgDocLength)));
    score += idf * norm;
  }
  return score;
}

function splitIdentifier(text: string): string {
  return String(text ?? "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ");
}

function tokenize(text: string): string[] {
  const normalized = splitIdentifier(text).toLowerCase();
  const matches = normalized.match(/[a-z0-9]+/g);
  if (!matches) return [];
  return matches.filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

function uniqueTerms(terms: string[]): string[] {
  return [...new Set(terms)];
}

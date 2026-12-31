import type {Prediction} from './api';

const stop = new Set('java the and for not could how what are does from with this failed can which when should why'.split(' '));
const tokens = (text: string) => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !stop.has(w)));

// Same distinct-token model and smoothing as Classifier.java, using the same TSV.
export async function classify(text: string): Promise<Prediction> {
  const data = await fetch('./training.tsv');
  if (!data.ok) throw Error('Classifier data unavailable. Refresh the page.');
  const classes = new Map<string, Map<string,number>>();
  const vocabulary = new Set<string>();
  for (const row of (await data.text()).trim().split(/\r?\n/)) {
    const [label, sample] = row.split('\t');
    if (!label || !sample) throw Error('Invalid training data.');
    const counts = classes.get(label) ?? new Map<string,number>();
    classes.set(label, counts);
    for (const word of tokens(sample)) {
      counts.set(word, (counts.get(word) ?? 0) + 1);
      vocabulary.add(word);
    }
  }
  const words = [...tokens(text)].filter(w => vocabulary.has(w));
  const [best, next] = [...classes].map(([category, counts]) => {
    const total = [...counts.values()].reduce((a,b) => a+b, 0) + vocabulary.size * 0.25;
    const score = words.reduce((sum,w) => sum + Math.log(((counts.get(w) ?? 0) + 0.25) / total), 0);
    return {category, score, evidence: words.filter(w => counts.has(w)).sort()};
  }).sort((a,b) => b.score - a.score);
  if (!best || !next || best.score - next.score < 1 ||
    (best.evidence.length === 1 && !/(exception|error)$|^oomkilled$/.test(best.evidence[0]!))) {
    return {category:'Unclear', evidence:[]};
  }
  return {category:best.category, evidence:best.evidence};
}

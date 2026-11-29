const examples = {
  creative: ["make pottery clay ceramic bowl workshop craft", "paint build craft hands studio art materials", "creative making handmade ceramics sculpture"],
  outdoors: ["walk garden outdoors nature fresh air park", "sketch outside stroll green drawing trail", "slow walking botanical plants outdoor picnic"],
  quiet: ["quiet low noise coffee books reading bookshop", "calm introvert soft conversation cafe paperback", "small relaxed seated chat tea book"],
  music: ["music record vinyl songs playlist listening", "albums band sound headphones concert music", "turntable tracks tunes jazz guitar"],
};

function tokens(input: string) {
  return input.toLowerCase().match(/[a-z]+/g) ?? [];
}

const classes = Object.entries(examples).map(([topic, samples]) => {
  const words = samples.flatMap(tokens);
  const counts = new Map<string, number>();
  words.forEach(word => counts.set(word, (counts.get(word) ?? 0) + 1));
  return { topic, counts, total: words.length };
});
const vocabulary = new Set(classes.flatMap(label => [...label.counts.keys()]));

// Multinomial naïve Bayes with Laplace smoothing, trained once on the labeled examples.
export function activityMatch(input: string) {
  const known = [...new Set(tokens(input).filter(word => vocabulary.has(word)))];
  if (!known.length) return null;
  const scores = classes.map(({ topic, counts, total }) => ({
    topic,
    score: known.reduce((sum, word) => sum + Math.log((1 + (counts.get(word) ?? 0)) / (total + vocabulary.size)), 0),
    clues: known.filter(word => counts.has(word)),
  }));
  return scores.sort((a, b) => b.score - a.score)[0];
}

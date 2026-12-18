export const TEMPERAMENT_ASSETS = 'demo-covers/temperament';
export const TEMPERAMENT_ASSET_NAMES: Readonly<Record<string, string>> = {
  spark: 'sanguine', engine: 'choleric', anchor: 'phlegmatic', radar: 'melancholic',
};

type Option = { id: string; text: string; category: string; reason: string };
type Question = { id: string; title: string; options: Option[] };
type Archetype = { id: string; title: string; classic: string; signal: string; strength: string; hint: string };
type Source = { title: string; url: string };
type TemperamentManifest = {
  questions: Question[];
  archetypes: Archetype[];
  disclaimer: string;
  scoring: {
    pairResults: { categories: string[]; text: string }[];
    singleWhy: string;
    tieWhy: string;
    threeWay: string;
    fourWay: string;
  };
  share: { single: string; mixed: string };
  sources: Source[];
};

type Answer = { questionId: string; submittedOptionIds: string[] };
type Count = Archetype & { votes: number };
type Evidence = { id: string; scene: string; choice: string; category: string; reason: string };

export const temperamentQuestionAsset = (index: number) => `${TEMPERAMENT_ASSETS}/q${index + 1}.webp`;

export function scoreTemperament(manifest: TemperamentManifest, answers: readonly Answer[], labels?: { mixedTitle: string }) {
  const numeric = new Map(manifest.archetypes.map(item => [item.id, 0]));
  const answersByQuestion = new Map(answers.map(answer => [answer.questionId, answer]));
  if (answers.length !== manifest.questions.length || answersByQuestion.size !== answers.length) {
    throw new Error('Ответь на все восемь ситуаций, чтобы получить итог.');
  }

  const evidence: Evidence[] = manifest.questions.map(question => {
    const ids = answersByQuestion.get(question.id)?.submittedOptionIds;
    const selected = ids?.length === 1 ? question.options.find(option => option.id === ids[0]) : undefined;
    if (!selected || !numeric.has(selected.category)) {
      throw new Error('На каждый вопрос нужен один выбранный ответ.');
    }
    numeric.set(selected.category, (numeric.get(selected.category) || 0) + 1);
    return {
      id: question.id, scene: question.title, choice: selected.text, category: selected.category,
      reason: selected.reason,
    };
  });

  const counts: Count[] = manifest.archetypes.map(item => ({ ...item, votes: numeric.get(item.id) || 0 }));
  const max = Math.max(...counts.map(item => item.votes));
  const leaders = counts.filter(item => item.votes === max);
  const first = leaders[0];
  const mixed = leaders.length > 1;
  const title = mixed ? (labels?.mixedTitle ?? 'Смешанный результат') : first.title;
  const joined = leaders.map(item => `«${item.title}»`).join(', ');
  const why = mixed
    ? manifest.scoring.tieWhy.replace('{votes}', String(max)).replace('{titles}', joined)
    : manifest.scoring.singleWhy.replace('{title}', first.title).replace('{votes}', String(max)).replace('{signal}', first.signal);
  const featured = mixed
    ? leaders.flatMap(leader => evidence.filter(item => item.category === leader.id).slice(0, 1))
    : evidence.filter(item => item.category === first.id).slice(0, 2);
  const take = !mixed ? first.strength : leaders.length === 2
    ? manifest.scoring.pairResults.find(pair => pair.categories.every(id => leaders.some(leader => leader.id === id)))?.text
    : leaders.length === 4 ? manifest.scoring.fourWay : manifest.scoring.threeWay;
  const share = mixed
    ? manifest.share.mixed.replace('{titles}', leaders.map(item => item.title).join(' + '))
    : manifest.share.single.replace('{title}', first.title);

  return {
    title, counts, leaders, why, featured, evidence, share, mixed, take,
    hint: mixed ? undefined : first.hint,
    art: `${TEMPERAMENT_ASSETS}/${mixed ? 'mixed' : TEMPERAMENT_ASSET_NAMES[first.id]}.webp`,
    total: manifest.questions.length, disclaimer: manifest.disclaimer, sources: manifest.sources,
  };
}

export type TemperamentResult = ReturnType<typeof scoreTemperament>;

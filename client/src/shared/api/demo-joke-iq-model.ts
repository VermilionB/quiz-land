export const JOKE_IQ_ART = 'demo-covers/joke-iq';
export const jokeIqSceneArt = (order: number) => `${JOKE_IQ_ART}/q${order + 1}.webp`;

type Choice = { id: string; text: string; correct: boolean };
type Question = { id: string; scene: string; title?: string; prompt: string; options: Choice[]; rationale: string };
type Tier = { lo: number; hi: number; title: string; description: string };
type Bank = { questions: Question[]; tiers: Tier[]; title: string; disclaimer: string };
type Answer = { questionId: string; submittedOptionIds: string[] };

export function scoreJokeIq(bank: Bank, answers: readonly Answer[], labels?: { shareText: (points: number, title: string) => string }) {
  const byQuestion = new Map(answers.map(item => [item.questionId, item]));
  if (answers.length !== bank.questions.length || byQuestion.size !== answers.length) {
    throw new Error('Чтобы закончить тест, ответь на все восемь задач.');
  }
  const breakdown = bank.questions.map(question => {
    const ids = byQuestion.get(question.id)?.submittedOptionIds;
    const pick = ids?.length === 1 ? question.options.find(option => option.id === ids[0]) : undefined;
    const correct = question.options.find(option => option.correct);
    if (!pick || !correct) throw new Error('На каждую задачу нужен один из предложенных ответов.');
    return {
      id: question.id, scene: question.scene,
      choice: pick.text, correctAnswer: correct.text, wasCorrect: pick.id === correct.id,
      rationale: question.rationale,
    };
  });
  const correct = breakdown.filter(item => item.wasCorrect).length;
  const total = bank.questions.length;
  const points = 60 + correct * 15;
  const tierIndex = bank.tiers.findIndex(tier => tier.lo <= correct && correct <= tier.hi);
  const tier = bank.tiers[tierIndex];
  if (!tier) throw new Error('Нет игрового результата для этого счёта.');
  return {
    correct, total, points, title: tier.title, description: tier.description, breakdown,
    disclaimer: bank.disclaimer, art: `${JOKE_IQ_ART}/r${tierIndex + 1}.webp`,
    share: labels?.shareText(points, tier.title) ?? `В «${bank.title}» у меня ${points} игровых баллов: «${tier.title}». Это шуточный тест, не IQ. Попробуешь?`,
  };
}
export type JokeIqOutcome = ReturnType<typeof scoreJokeIq>;

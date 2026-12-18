import { shareURL } from '@tma.js/sdk-react';

import { IS_DEMO, shareDemo } from '@/shared/demo-share';
import { APP_URL } from '@/shared/constants';

import i18n from '@/shared/config/i18n';

export const getTotalPoints = (algorithm, questions) => {
  if (algorithm === 'WEIGHTED_SCALE') {
    return questions.reduce((acc, val) => {
      let point = 0;

      val.options.forEach((v) => {
        point = Math.max(v?.weight || 0, point);
      });

      return acc + point;
    }, 0);
  }

  return questions.length;
};

export const shareResult = ({ sessionId, quizId, quizTitle, score, totalPoints }) => {
  if (IS_DEMO) {
    void shareDemo(i18n.t('quizUi.resultCaption', { title: quizTitle, score, total: totalPoints }), quizId);
    return;
  }
  shareURL(
    `${APP_URL}?startapp=${sessionId}splitcompleted`,
    i18n.t('quizUi.resultCaption', { title: quizTitle, score, total: totalPoints }),
  );
};

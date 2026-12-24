import { Crown, EyeOff, ShieldCheck, Trophy, UserPlus } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  deleteLeaderboardProfile,
  getLeaderboard,
  getLeaderboardProfile,
  getRankableQuizzes,
  updateLeaderboardProfile,
  type TLeaderboardEntry,
} from '@/features/leaderboard/api';
import { PageLayout } from '@/layouts/page-layout';
import { Button } from '@/shared/components/Button';
import { Loader } from '@/shared/components/Loader';
import { Select } from '@/shared/components/Select';
import { Toggle } from '@/shared/components/Toggle';
import { Field, FieldLabel } from '@/shared/shadcn/ui/field';
import { Input } from '@/shared/shadcn/ui/input';
import { buildUrl } from '@/shared/utils/buildUrl';

import styles from './LeaderboardPage.module.css';

type TScope = 'overall' | 'quiz' | 'beta';
type TPeriod = 'week' | 'all';

function formatDate(value: string, locale: string): string {
  try {
    return new Date(value).toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return value;
  }
}

function scoreLabel(
  t: (key: string, options?: Record<string, unknown>) => string,
  scope: TScope,
  entry: TLeaderboardEntry,
): string {
  if (scope === 'overall') {
    return t('leaderboard.scoreOverall', { score: entry.score });
  }
  if (scope === 'beta') {
    return t('leaderboard.scoreBeta', {
      score: entry.score,
      max: entry.maxScore,
    });
  }
  return t('leaderboard.scoreQuiz', {
    percent: entry.percentage ?? entry.score,
  });
}

export default function LeaderboardPage() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language || 'ru';
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<TScope>('overall');
  const [period, setPeriod] = useState<TPeriod>('all');
  const [quizId, setQuizId] = useState('');
  const [nickname, setNickname] = useState('');
  const [showAvatar, setShowAvatar] = useState(false);
  const [formError, setFormError] = useState('');

  const profileQuery = useQuery({
    queryKey: ['leaderboardProfile'],
    queryFn: getLeaderboardProfile,
  });

  const quizzesQuery = useQuery({
    queryKey: ['rankableQuizzes'],
    queryFn: getRankableQuizzes,
  });

  useEffect(() => {
    if (profileQuery.data) {
      setNickname(profileQuery.data.nickname || '');
      setShowAvatar(profileQuery.data.showAvatar);
    }
  }, [profileQuery.data]);

  useEffect(() => {
    if (!quizId && quizzesQuery.data?.length) {
      setQuizId(quizzesQuery.data[0].id);
    }
  }, [quizId, quizzesQuery.data]);

  const boardQuery = useQuery({
    queryKey: ['leaderboard', scope, period, quizId],
    queryFn: () =>
      getLeaderboard({
        scope,
        period,
        ...(scope === 'quiz' ? { quizId } : {}),
      }),
    enabled: scope !== 'quiz' || Boolean(quizId),
    retry: false,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['leaderboardProfile'] });
    void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
  };

  const saveProfileMutation = useMutation({
    mutationFn: () =>
      updateLeaderboardProfile({
        optedIn: true,
        nickname: nickname.trim(),
        showAvatar,
      }),
    onSuccess: () => {
      setFormError('');
      invalidate();
    },
    onError: (error) => {
      setFormError(error instanceof Error ? error.message : 'Ошибка');
    },
  });

  const deleteProfileMutation = useMutation({
    mutationFn: deleteLeaderboardProfile,
    onSuccess: () => {
      setFormError('');
      invalidate();
    },
    onError: (error) => {
      setFormError(error instanceof Error ? error.message : 'Ошибка');
    },
  });

  const profile = profileQuery.data;
  const board = boardQuery.data;
  const rulesKey =
    scope === 'overall'
      ? 'leaderboard.rulesOverall'
      : scope === 'quiz'
        ? 'leaderboard.rulesQuiz'
        : 'leaderboard.rulesBeta';

  const renderEntry = (entry: TLeaderboardEntry) => (
    <div
      key={`${entry.rank}-${entry.nickname}-${entry.isMe ? 'me' : 'x'}`}
      className={`${styles.entry} ${entry.isMe ? styles.entryMe : ''}`}
    >
      <div className={styles.rank}>
        {entry.rank <= 3 ? <Crown size={16} /> : null}
        <span>{entry.rank}</span>
      </div>
      {entry.avatar ? (
        <img
          className={styles.avatar}
          src={buildUrl(entry.avatar)}
          alt=''
        />
      ) : (
        <div className={styles.avatarPlaceholder}>
          {entry.nickname.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className={styles.entryName}>
        <span>{entry.nickname}</span>
        {entry.isMe && <em>{t('leaderboard.you')}</em>}
      </div>
      <div className={styles.entryScore}>{scoreLabel(t, scope, entry)}</div>
    </div>
  );

  return (
    <PageLayout>
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.titleRow}>
            <div className={styles.iconWrap}>
              <Trophy size={28} />
            </div>
            <div>
              <h1>{t('leaderboard.title')}</h1>
              <p>{t('leaderboard.privacyNote')}</p>
            </div>
          </div>
        </header>

        <section className={styles.panel}>
          <div className={styles.tabs}>
            {(['overall', 'quiz', 'beta'] as TScope[]).map((item) => (
              <button
                key={item}
                type='button'
                className={`${styles.tab} ${scope === item ? styles.tabActive : ''}`}
                onClick={() => setScope(item)}
              >
                {t(`leaderboard.scope.${item}`)}
              </button>
            ))}
          </div>
          <div className={styles.tabs}>
            {(['all', 'week'] as TPeriod[]).map((item) => (
              <button
                key={item}
                type='button'
                className={`${styles.periodChip} ${period === item ? styles.periodActive : ''}`}
                onClick={() => setPeriod(item)}
              >
                {t(`leaderboard.period.${item}`)}
              </button>
            ))}
          </div>
          {scope === 'quiz' && (
            <Field>
              <FieldLabel htmlFor='leaderboard-quiz'>{t('leaderboard.selectQuiz')}</FieldLabel>
              <Select
                id='leaderboard-quiz'
                value={quizId}
                onChange={setQuizId}
                placeholder={t('leaderboard.selectQuiz')}
                options={(quizzesQuery.data || []).map((quiz) => ({
                  value: quiz.id,
                  label: quiz.title,
                }))}
                emptyText={t('leaderboard.empty')}
              />
            </Field>
          )}
          <p className={styles.rules}>{t(rulesKey)}</p>
          {period === 'week' && board?.periodStart && (
            <p className={styles.periodStart}>
              {t('leaderboard.periodStart', {
                date: formatDate(board.periodStart, locale),
              })}
            </p>
          )}
        </section>

        <section className={styles.panel}>
          {profileQuery.isLoading ? (
            <div className={styles.center}>
              <Loader />
            </div>
          ) : (
            <>
              <div className={styles.profileHead}>
                <h2>
                  {profile?.optedIn
                    ? t('leaderboard.joined', { nickname: profile.nickname })
                    : t('leaderboard.joinTitle')}
                </h2>
                <ShieldCheck size={18} />
              </div>
              <div className={styles.form}>
                <Field>
                  <FieldLabel htmlFor='leaderboard-nickname'>{t('leaderboard.nickname')}</FieldLabel>
                  <Input
                    id='leaderboard-nickname'
                    className={styles.nicknameInput}
                    value={nickname}
                    maxLength={30}
                    placeholder={t('leaderboard.nicknamePlaceholder')}
                    onChange={(event) => setNickname(event.target.value)}
                  />
                </Field>
                <Field>
                  <Toggle
                    full
                    active={showAvatar}
                    disabled={!profile?.avatarAvailable}
                    onClick={() => setShowAvatar((value) => !value)}
                    label={t('leaderboard.showAvatar')}
                  />
                </Field>
                {formError && <p className={styles.error}>{formError}</p>}
                <div className={styles.actions}>
                  <Button
                    size='sm'
                    loading={saveProfileMutation.isPending}
                    disabled={nickname.trim().length < 2}
                    onClick={() => saveProfileMutation.mutate()}
                    after={<UserPlus />}
                  >
                    {profile?.optedIn
                      ? t('leaderboard.update')
                      : t('leaderboard.join')}
                  </Button>
                  {profile?.optedIn && (
                    <Button
                      size='sm'
                      style='white'
                      loading={deleteProfileMutation.isPending}
                      onClick={() => deleteProfileMutation.mutate()}
                      after={<EyeOff />}
                    >
                      {t('leaderboard.leave')}
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        <section className={styles.panel}>
          {boardQuery.isLoading ? (
            <div className={styles.center}>
              <Loader />
            </div>
          ) : boardQuery.isError ? (
            <div className={styles.center}>
              <p>{t('leaderboard.error')}</p>
              <Button size='sm' style='white' onClick={() => void boardQuery.refetch()}>
                {t('beta.retry')}
              </Button>
            </div>
          ) : board ? (
            <>
              <div className={styles.boardHead}>
                <h2>
                  {scope === 'quiz' && board.title
                    ? board.title
                    : t(`leaderboard.scope.${scope}`)}
                </h2>
                <span>
                  {t('leaderboard.participants', {
                    count: board.totalParticipants,
                  })}
                </span>
              </div>
              {board.entries.length === 0 ? (
                <p className={styles.empty}>{t('leaderboard.empty')}</p>
              ) : (
                <div className={styles.entries}>
                  {board.entries.map(renderEntry)}
                </div>
              )}
              {board.me && (
                <div className={styles.myPlace}>
                  <p>{t('leaderboard.myPlace')}</p>
                  {renderEntry(board.me)}
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>
    </PageLayout>
  );
}

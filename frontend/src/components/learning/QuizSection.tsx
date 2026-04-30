import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type QuizQuestion, type QuizAttempt } from '../../api/client';
import { CheckIcon, CloseIcon } from '../icons';

export function QuizSection({
  videoId,
  questions,
}: {
  videoId: string;
  questions: QuizQuestion[];
}) {
  const { t } = useTranslation();
  const [attempts, setAttempts] = useState<Record<number, QuizAttempt>>({});
  const [current, setCurrent] = useState<Record<number, number>>({});
  const [feedback, setFeedback] = useState<
    Record<number, { correct: boolean; explanation: string; correctIdx: number }>
  >({});

  useEffect(() => {
    api.learningContent.quizAttempts(videoId).then((r) => {
      const map: Record<number, QuizAttempt> = {};
      r.attempts.forEach((a) => (map[a.q_idx] = a));
      setAttempts(map);
    });
  }, [videoId]);

  if (!questions.length) {
    return <p className="text-sm text-notion-sub">{t('quiz.empty')}</p>;
  }

  async function check(qIdx: number) {
    const sel = current[qIdx];
    if (sel == null) return;
    const r = await api.learningContent.quizAnswer(videoId, qIdx, sel);
    setFeedback((f) => ({
      ...f,
      [qIdx]: { correct: r.correct, explanation: r.explanation, correctIdx: r.answerIdx },
    }));
    setAttempts((a) => ({
      ...a,
      [qIdx]: { q_idx: qIdx, selected_idx: sel, is_correct: r.correct ? 1 : 0 },
    }));
  }

  const answered = Object.values(attempts).length;
  const correct = Object.values(attempts).filter((a) => a.is_correct).length;

  return (
    <div>
      <div className="flex items-baseline justify-between text-sm text-notion-sub mb-3">
        <span>
          {t('quiz.progress')}: {answered}/{questions.length}
        </span>
        {answered > 0 && (
          <span>
            {t('quiz.score')}: <strong className="text-notion-fg">{correct}</strong>/{answered}
          </span>
        )}
      </div>

      <ol className="space-y-3">
        {questions.map((q, qIdx) => {
          const att = attempts[qIdx];
          const fb = feedback[qIdx] ?? (att
            ? { correct: !!att.is_correct, explanation: q.explanation, correctIdx: q.answerIdx }
            : null);
          const sel = current[qIdx] ?? att?.selected_idx ?? -1;
          const locked = !!att;

          return (
            <li
              key={qIdx}
              className="border border-notion-border rounded-md bg-white p-4"
            >
              <div className="flex items-start gap-2 mb-3">
                <span className="text-xs font-mono text-notion-sub mt-0.5">Q{qIdx + 1}</span>
                <p className="text-sm font-medium leading-6">{q.q}</p>
              </div>
              <div className="space-y-1.5">
                {q.choices.map((c, i) => {
                  const isSel = sel === i;
                  const isCorrect = fb?.correctIdx === i;
                  const isWrongPick = locked && isSel && !fb?.correct;

                  let cls =
                    'flex items-start gap-2 px-3 py-2 rounded border text-sm cursor-pointer transition-colors';
                  if (locked) {
                    cls += ' cursor-default';
                    if (isCorrect)
                      cls += ' border-emerald-300 bg-emerald-50';
                    else if (isWrongPick)
                      cls += ' border-rose-300 bg-rose-50';
                    else cls += ' border-notion-border bg-white';
                  } else {
                    cls += isSel
                      ? ' border-notion-accent bg-blue-50'
                      : ' border-notion-border hover:bg-notion-hover';
                  }
                  return (
                    <label key={i} className={cls}>
                      <input
                        type="radio"
                        className="mt-0.5"
                        name={`q-${qIdx}`}
                        checked={isSel}
                        disabled={locked}
                        onChange={() => setCurrent((c) => ({ ...c, [qIdx]: i }))}
                      />
                      <span className="font-mono text-xs text-notion-sub mt-0.5">
                        {String.fromCharCode(65 + i)}
                      </span>
                      <span className="flex-1">{c}</span>
                      {locked && isCorrect && <CheckIcon size={14} className="text-emerald-600 mt-0.5" />}
                      {locked && isWrongPick && <CloseIcon size={14} className="text-rose-600 mt-0.5" />}
                    </label>
                  );
                })}
              </div>

              {!locked && (
                <div className="mt-3 flex justify-end">
                  <button
                    className="nt-btn-primary text-xs"
                    disabled={sel < 0}
                    onClick={() => check(qIdx)}
                  >
                    {t('quiz.check')}
                  </button>
                </div>
              )}

              {fb && (
                <div
                  className={`mt-3 text-xs px-3 py-2 rounded ${
                    fb.correct
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  <div className="font-semibold mb-1 flex items-center gap-1.5">
                    {fb.correct ? (
                      <>
                        <CheckIcon size={14} />
                        <span>{t('quiz.correct')}</span>
                      </>
                    ) : (
                      <>
                        <CloseIcon size={14} />
                        <span>{t('quiz.wrong')}</span>
                      </>
                    )}
                  </div>
                  <div className="text-notion-fg">{fb.explanation}</div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

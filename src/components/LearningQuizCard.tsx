import React, { useState } from 'react';
import { BookOpen, CheckCircle2, XCircle } from 'lucide-react';
import type { LearningQuestion } from '../types/workforce';

interface LearningQuizCardProps {
  quiz: LearningQuestion;
  onAnswer: (answerIndex: number) => Promise<void>;
}

export const LearningQuizCard: React.FC<LearningQuizCardProps> = ({
  quiz,
  onAnswer,
}) => {
  const [submitting, setSubmitting] = useState(false);

  const hasAnswered = typeof quiz.answeredIndex === 'number';
  const isCorrect = quiz.answeredIndex === quiz.correctIndex;

  const handleSelect = async (idx: number) => {
    if (hasAnswered || submitting) return;
    setSubmitting(true);
    try {
      await onAnswer(idx);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#111620] p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-white">
            Skill Check (+50 Studio XP · +30 Gold)
          </h3>
        </div>
        {hasAnswered && (
          <span
            className={`inline-flex items-center gap-1 text-xs font-medium ${
              isCorrect ? 'text-emerald-400' : 'text-amber-300'
            }`}
          >
            {isCorrect ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Correct! Bonus Claimed
              </>
            ) : (
              <>
                <XCircle className="w-3.5 h-3.5" />
                Review Takeaway
              </>
            )}
          </span>
        )}
      </div>

      <p className="text-sm text-slate-200 leading-relaxed">{quiz.question}</p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {quiz.options.map((opt, idx) => {
          const isChosen = quiz.answeredIndex === idx;
          const isAnswer = quiz.correctIndex === idx;

          let style =
            'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white';
          if (hasAnswered) {
            if (isAnswer) {
              style = 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200';
            } else if (isChosen) {
              style = 'bg-rose-500/15 border-rose-500/60 text-rose-200';
            } else {
              style = 'bg-[#0B0E14] border-slate-800/60 text-slate-500';
            }
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={hasAnswered || submitting}
              onClick={() => handleSelect(idx)}
              className={`p-3 rounded-lg border text-left text-xs leading-relaxed transition-colors ${style}`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {hasAnswered && (
        <div className="p-3 rounded-lg bg-[#0B0E14] border border-slate-800 text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold text-white">Why this matters: </span>
          {quiz.explanation}
        </div>
      )}
    </section>
  );
};

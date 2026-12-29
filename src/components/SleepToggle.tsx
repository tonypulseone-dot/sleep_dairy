'use client';

import { elapsedLabel } from '@/lib/plan';
import { unwrap } from '@/lib/action-result';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { startSleep, stopSleep } from '@/app/actions';
import { childWords, type ChildSex } from '@/lib/words';
import { haptic } from '@/lib/telegram-client';

interface Props {
  sleepingSince: string | null;
  awakeSince: string | null;
  sinceClock: string | null;
  hint: string | null;
  stale: boolean;
  sex: ChildSex | null;
}

const OFFSETS = [0, 5, 10, 15] as const;

function Stars() {
  return (
    <svg className="stars" aria-hidden="true" viewBox="0 0 380 188" fill="currentColor">
      {[
        [28, 83, 1],
        [88, 28, 0.62],
        [329, 150, 0.9],
        [351, 58, 0.68],
        [68, 166, 0.7],
        [280, 12, 0.8],
      ].map(([x, y, r]) => (
        <path
          key={x}
          transform={`translate(${x} ${y}) scale(${r})`}
          d="M0-9Q1-1 8 0 1 1 0 9-1 1-8 0-1-1 0-9"
        />
      ))}
      {[
        [16, 132, 2],
        [50, 54, 2.4],
        [316, 25, 1.8],
        [362, 119, 2.3],
        [145, 18, 2],
        [33, 156, 1.5],
        [251, 165, 1.8],
        [122, 176, 1.7],
        [342, 92, 1.3],
      ].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} opacity=".7" />
      ))}
    </svg>
  );
}

export function SleepToggle({
  sleepingSince,
  awakeSince,
  sinceClock,
  hint,
  stale,
  sex,
}: Props) {
  const words = childWords(sex);
  const isSleeping = sleepingSince !== null;
  const since = sleepingSince ?? awakeSince;

  const [elapsed, setElapsed] = useState<number | null>(null);
  const [offset, setOffset] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!since) return;
    const from = new Date(since).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - from) / 60_000)));
    tick();
    const timer = setInterval(tick, 5_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [since]);

  const minutes = since ? elapsed : null;
  const showElapsed = minutes !== null && (isSleeping || minutes < 16 * 60);
  const unavailable = (value: number) => isSleeping && value > 0 && minutes !== null && value >= minutes;
  const chosen = unavailable(offset) ? 0 : offset;

  const act = () => {
    haptic('tap');
    setError(null);
    startTransition(async () => {
      try {
        if (isSleeping) unwrap(await stopSleep(chosen));
        else unwrap(await startSleep(chosen));
        haptic('success');
        setOffset(0);
      } catch (cause) {
        haptic('error');
        setError(cause instanceof Error ? cause.message : 'Не получилось сохранить — попробуйте ещё раз');
      }
    });
  };

  return (
    <>
      <section className="hero">
        <div className="nightSky">
          <Stars />
          <button type="button" onClick={act} disabled={pending} className="toggle">
            <strong>{isSleeping ? words.wokeUp : words.fellAsleep}</strong>
            {showElapsed && <small>{elapsedLabel(minutes, isSleeping)}</small>}
          </button>
        </div>

        {error && (
          <p className="errorNote" role="alert">
            {error}
          </p>
        )}

        {!since && <div className="muted">Первый сон ещё не отмечен</div>}

        {stale ? (
          <Link href="/day" className="time">
            Похоже, пробуждение не отметили · вписать время
          </Link>
        ) : (
          hint && <div className="time">{hint}</div>
        )}

        {sinceClock && (
          <Link href="/day" className="muted">
            {showElapsed ? 'с' : 'Последняя отметка'} {sinceClock} · изменить
          </Link>
        )}
      </section>

      <div className="controls">
        <div className="seg" role="group" aria-label="Время отметки">
          {OFFSETS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={chosen === value}
              aria-label={value === 0 ? 'Сейчас' : `${value} мин назад`}
              disabled={unavailable(value)}
              onClick={() => {
                haptic('select');
                setError(null);
                setOffset(value);
              }}
            >
              {value ? `−${value} мин` : 'Сейчас'}
            </button>
          ))}
        </div>

        <Link href="/day?add=1" className="manual">
          <svg
            width="19"
            height="19"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M10 3v14M3 10h14" />
          </svg>
          Внести сон вручную
        </Link>
      </div>
    </>
  );
}

import { useEffect, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { IconForward, IconMoon, IconUser } from '../../src/components/Icons';
import { matchStatusBar, openAccount, signalReady } from './store';
import '../../src/app/fonts.css';
import '../../src/app/globals.css';
import './phone.css';

const root = createRoot(document.getElementById('root')!);
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

function App() {
  const [dark, setDark] = useState(systemTheme.matches);
  const [error, setError] = useState('');

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(signalReady);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const update = () => setDark(systemTheme.matches);
    systemTheme.addEventListener('change', update);
    return () => systemTheme.removeEventListener('change', update);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    matchStatusBar('system');
  }, [dark]);

  return (
    <main className="welcome">
      <div className="screenBody">
        <section className="welcomeIntro">
          <div className="brand" role="img" aria-label="Спи уже." />
          <h1>Вход в приложение</h1>
          <p>Выберите, как вы будете пользоваться дневником</p>
        </section>
        {error && <p role="alert" className="center">{error}</p>}
        <div className="accounts">
          {(['parent', 'consultant'] as const).map((role) => (
            <button
              key={role}
              type="button"
              className="panel account"
              data-role={role}
              onClick={() => {
                setError('');
                openAccount(role).catch(() => setError('Не удалось открыть вход. Повторите попытку.'));
              }}
            >
              <i>{role === 'parent' ? <IconMoon /> : <IconUser />}</i>
              <span>
                <strong>{role === 'parent' ? 'Я родитель' : 'Я консультант'}</strong>
                <small>
                  {role === 'parent'
                    ? 'Дневник малыша и режим сна'
                    : 'Клиенты, статистика и анкета'}
                </small>
              </span>
              <IconForward size={18} />
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}

root.render(<App />);

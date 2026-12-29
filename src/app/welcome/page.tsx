import Link from 'next/link';
import { IconForward, IconMoon, IconUser } from '@/components/Icons';

export default function WelcomePage() {
  return (
    <main className="iosMain welcome">
      <div className="screenBody">
        <section className="welcomeIntro">
          <div className="brand" role="img" aria-label="Спи уже." />
          <h1>Вход в приложение</h1>
          <p>Выберите, как вы будете пользоваться дневником</p>
        </section>
        <div className="accounts">
          <Link href="/login" className="panel account">
            <i><IconMoon /></i>
            <span>
              <strong>Я родитель</strong>
              <small>Дневник малыша и режим сна</small>
            </span>
            <IconForward size={18} />
          </Link>
          <Link href="/pro/login" className="panel account">
            <i><IconUser /></i>
            <span>
              <strong>Я консультант</strong>
              <small>Клиенты, статистика и анкета</small>
            </span>
            <IconForward size={18} />
          </Link>
        </div>
      </div>
    </main>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { accessGrants, children, parents } from '@/db/schema';
import { currentConsultant } from '@/lib/pro-session';
import { ageLabel } from '@/lib/pro-format';
import { localDate } from '@/lib/sleep-day';
import { IconForward } from '@/components/Icons';
import styles from '@/components/Pro.module.css';
import { proLogout } from './actions';

export default async function ProHome() {
  const consultant = await currentConsultant();
  if (!consultant) redirect('/pro/login');

  const clients = await db
    .select({
      id: children.id,
      name: children.name,
      birthDate: children.birthDate,
      dueDate: children.dueDate,
      timeZone: parents.timeZone,
      grantedAt: accessGrants.grantedAt,
    })
    .from(accessGrants)
    .innerJoin(children, eq(children.id, accessGrants.childId))
    .innerJoin(parents, eq(parents.id, children.parentId))
    .where(and(eq(accessGrants.consultantId, consultant.id), isNull(accessGrants.revokedAt)))
    .orderBy(desc(accessGrants.grantedAt));

  const now = new Date();
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });

  return (
    <main className={styles.screen}>
      <header className={styles.top}>
        <h1>Кабинет</h1>
        <nav className={styles.who} aria-label="Кабинет консультанта">
          <span>{consultant.name}</span>
          <Link href="/pro/profile" className={styles.linkish}>Моя анкета</Link>
          {consultant.isModerator && <Link href="/pro/moderation" className={styles.linkish}>Проверка анкет</Link>}
          <form action={proLogout}>
            <button type="submit" className={styles.linkish}>Выйти</button>
          </form>
        </nav>
      </header>

      <section aria-labelledby="clients-title">
        <h2 id="clients-title" className={styles.clientsTitle}>Клиенты</h2>
        {clients.length === 0 ? (
          <p className={styles.empty}>
            Пока никто не подключился. Ссылка для приглашения есть в разделе{' '}
            <Link href="/pro/profile">«Моя анкета»</Link>.
          </p>
        ) : (
          <ul className={styles.clients}>
            {clients.map((client) => {
              const today = localDate(now, client.timeZone);
              const age = ageLabel(client.birthDate, client.dueDate, new Date(today));
              const connectedOn = localDate(client.grantedAt, client.timeZone);
              const date = dateFormat.format(new Date(connectedOn));

              return (
                <li key={client.id}>
                  <Link href={`/pro/${client.id}`} className={styles.client}>
                    <div className={styles.clientInfo}>
                      <span className={styles.clientName}>{client.name}</span>
                      <span className={styles.clientMeta}>{age}</span>
                    </div>
                    <span className={styles.clientDate}>
                      <span>Дата подключения</span>
                      <time dateTime={connectedOn}>{date}</time>
                    </span>
                    <span className={styles.clientArrow} aria-hidden="true"><IconForward size={16} /></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

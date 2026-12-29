import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { parentLogins } from '@/db/schema';
import { redirect } from 'next/navigation';
import { SettingsForm } from '@/components/SettingsForm';
import { TelegramBoot } from '@/components/TelegramBoot';
import { currentChild, currentParent } from '@/lib/session';
import { formatTimeOfDay } from '@/lib/sleep-day';

export default async function SettingsPage() {
  const parent = await currentParent();
  if (!parent) return <TelegramBoot botUsername={process.env.TELEGRAM_BOT_USERNAME} />;

  const child = await currentChild(parent.id);
  if (!child) redirect('/onboarding');

  const [account] = await db.select({login:parentLogins.login}).from(parentLogins)
    .where(eq(parentLogins.parentId,parent.id)).limit(1);
  return (
    <SettingsForm
      login={account?.login ?? null}
      dayBoundary={formatTimeOfDay(child.dayBoundaryMinutes)}
      nightFrom={formatTimeOfDay(child.nightFromMinutes)}
      timeZone={parent.timeZone}
      themePref={parent.themePref}
      childName={child.name}
      sex={child.sex}
      feedingType={child.feedingType}
      feedingLog={child.feedingLog}
    />
  );
}

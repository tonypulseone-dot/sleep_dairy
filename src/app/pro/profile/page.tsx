import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { consultantProfiles } from "@/db/schema";
import { currentConsultant } from "@/lib/pro-session";
import { CopyLink } from "@/components/CopyLink";
import pro from "@/components/Pro.module.css";
import { ConsultantProfileForm } from "@/components/ConsultantProfileForm";
import styles from "@/components/Showcase.module.css";
export default async function ProfilePage() {
  const user = await currentConsultant();
  if (!user) redirect("/pro/login");
  const [draft] = await db
    .select()
    .from(consultantProfiles)
    .where(eq(consultantProfiles.consultantId, user.id));
  const initial = draft?.payload ?? {
    name: user.name,
    approach: user.approach ?? "",
    experienceYears: user.experienceYears ?? 0,
    photoUrl: user.photoUrl ?? "",
    contactUrl: user.contactUrl ?? "",
    services: user.services,
  };
  const botName = process.env.TELEGRAM_BOT_USERNAME;
  const appShortName = process.env.TELEGRAM_APP_SHORT_NAME;
  const slug = encodeURIComponent(user.slug);
  const inviteLink = !botName
    ? `${process.env.APP_URL ?? ""}/connect?c=${slug}`
    : appShortName
      ? `https://t.me/${botName}/${appShortName}?startapp=${slug}`
      : `https://t.me/${botName}?start=${slug}`;

  return (
    <main className={styles.page}>
      <div className={styles.top}>
        <h1>Моя анкета</h1>
        <Link className={styles.link} href="/pro">
          В кабинет
        </Link>
      </div>
      <div className={pro.invite}>
        <b>Ссылка для мам</b>
        <CopyLink link={inviteLink} />
        <span>Отправьте ссылку маме, чтобы она могла открыть вам доступ к дневнику.</span>
      </div>
      <p className={styles.lead}>
        Расскажите о себе родителям. Карточка появится в разделе «Консультанты»
        после одобрения Виктории.
      </p>
      <ConsultantProfileForm
        initial={initial}
        revision={draft?.revision ?? 0}
        status={draft?.status ?? "draft"}
        note={draft?.note ?? null}
        published={user.showcaseStatus === "published"}
      />
    </main>
  );
}

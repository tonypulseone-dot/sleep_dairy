import { redirect } from 'next/navigation';
import { Onboarding } from '@/components/Onboarding';
import { currentChild, currentParent } from '@/lib/session';

export default async function OnboardingPage() {
  const parent = await currentParent();
  if (!parent) redirect('/login');

  const child = await currentChild(parent.id);
  if (child) redirect('/');

  return <Onboarding consultantId={null} consultantName={null} />;
}

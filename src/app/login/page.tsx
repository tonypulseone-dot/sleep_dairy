import { redirect } from 'next/navigation';
import { currentParent } from '@/lib/session';
import styles from '@/components/Pro.module.css';
import { ParentLogin } from './ParentLogin';

export default async function Login() {
  if (await currentParent()) redirect('/');
  return <main className={styles.loginScreen}><ParentLogin/></main>;
}

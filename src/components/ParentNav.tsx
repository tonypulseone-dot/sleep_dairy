'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconHome, IconCalendar, IconSettings, IconUser } from './Icons';

const sections = [
  ['/', 'Главная', IconHome], ['/plan','Мой дневник', IconCalendar],
  ['/settings','Настройки', IconSettings], ['/consultants','Консультанты', IconUser],
] as const;

export function ParentNav() {
  const path = usePathname();
  const active = path==='/day' || path==='/stats' ? '/plan' : path==='/consultant' ? '/consultants' : path;
  if (!sections.some(([href])=>href===active) && !['/activities','/feeding','/import'].includes(path)) return null;
  return <nav aria-label="Основное меню" className="parentNav">
    {sections.map(([href,title,Icon])=><Link key={href} href={href} aria-current={active===href?'page':undefined}><Icon/>{title}</Link>)}
  </nav>;
}

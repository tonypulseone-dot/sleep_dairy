'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconHome, IconCalendar, IconSettings, IconUser } from './Icons';

const sections = [
  ['/', 'Главная', IconHome],
  ['/plan', 'Дневник', IconCalendar],
  ['/settings', 'Настройки', IconSettings],
  ['/consultants', 'Консультанты', IconUser],
] as const;

export function ParentNav() {
  const path = usePathname();
  const active =
    path === '/day' || path === '/stats' || path === '/activities' || path === '/feeding' || path === '/import'
      ? '/plan'
      : path === '/consultant'
        ? '/consultants'
        : path;
  if (!sections.some(([href]) => href === active)) return null;
  return (
    <nav aria-label="Основное меню" className="dock">
      {sections.map(([href, title, Icon]) => (
        <Link key={href} href={href} aria-current={active === href ? 'page' : undefined}>
          <Icon size={23} />
          <span>{title}</span>
        </Link>
      ))}
    </nav>
  );
}

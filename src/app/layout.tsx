import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import Script from 'next/script';
import { currentChild, currentParent } from '@/lib/session';
import { DEFAULT_DAY_BOUNDARY, DEFAULT_NIGHT_FROM } from '@/lib/sleep-day';
import { isDeepNight, resolveTheme } from '@/lib/theme';
import { NightHush } from '@/components/NightHush';
import { THEME_BG } from '@/lib/telegram-client';
import { TelegramChrome } from '@/components/TelegramChrome';
import { BRAND_NAME } from '@/lib/brand';
import './fonts.css';
import './globals.css';
import './parent.css';
import { ParentNav } from '@/components/ParentNav';

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: 'Дневник сна малыша в одно касание',
  applicationName: BRAND_NAME,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Кабинет консультанта всегда светлый и без ночного приглушения (см. proxy.ts).
  const requestHeaders = await headers();
  const pro = requestHeaders.get('x-sd-area') === 'pro';
  const mobile = requestHeaders.get('user-agent')?.includes('StillupAccount/');

  // Тему решаем на сервере, чтобы ночью не мигнуть белым экраном перед отрисовкой.
  const parent = pro ? null : await currentParent();
  const child = parent ? await currentChild(parent.id) : null;
  const dayWindow = {
    dayBoundary: child?.dayBoundaryMinutes ?? DEFAULT_DAY_BOUNDARY,
    nightFrom: child?.nightFromMinutes ?? DEFAULT_NIGHT_FROM,
    timeZone: parent?.timeZone ?? 'Europe/Moscow',
  };
  const theme = pro ? 'light' : resolveTheme(parent?.themePref ?? 'auto', dayWindow);
  const hush = !pro && isDeepNight(dayWindow);

  return (
    <html lang="ru" data-theme={theme} data-hush={hush ? '' : undefined} suppressHydrationWarning>
      <head>
        {/* Шрифты, которые нужны на первом же экране, — заранее, чтобы текст не «прыгал». */}
        <link rel="preload" href="/fonts/montserrat-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/montserrat-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
        <meta name="theme-color" content={THEME_BG[theme]} />
      </head>
      <body>
        {!pro && !mobile && <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />}
        <TelegramChrome theme={theme} />
        {!pro && <NightHush dayBoundary={dayWindow.dayBoundary} timeZone={dayWindow.timeZone} />}
        {children}
        {child && !pro && <ParentNav/>}
      </body>
    </html>
  );
}

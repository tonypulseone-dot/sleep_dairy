'use client';

import { useEffect } from 'react';

export function TelegramBoot() {
  useEffect(() => {
    window.location.replace('/welcome');
  }, []);
  return null;
}

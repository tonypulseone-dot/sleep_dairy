interface Bridge {
  postMessage(body: { action: string; data?: string }): Promise<unknown>;
}

const native = (globalThis as { webkit?: { messageHandlers?: { diary?: Bridge } } }).webkit
  ?.messageHandlers?.diary;

export function rolePath(role: 'parent' | 'consultant'): string {
  return role === 'parent' ? '/login' : '/pro/login';
}

export function signalReady() {
  void native?.postMessage({ action: 'ready' }).catch(() => {});
}

export function matchStatusBar(theme: 'light' | 'dark' | 'system') {
  void native?.postMessage({ action: 'appearance', data: theme }).catch(() => {});
}

export async function openAccount(role: 'parent' | 'consultant') {
  if (native) {
    await native.postMessage({ action: 'account', data: role });
  } else {
    window.location.assign('https://stillup.ru' + rolePath(role));
  }
}

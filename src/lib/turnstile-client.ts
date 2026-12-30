interface Widget {
  render(element: HTMLElement, options: Record<string, unknown>): string | undefined;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: Widget } }
let loader: Promise<Widget> | undefined;

function load(): Promise<Widget> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loader) return loader;
  loader = new Promise<Widget>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      loader = undefined;
      reject(new Error('Verification unavailable'));
    };
    const timer = window.setTimeout(fail, 8000);
    script.async = true;
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    document.head.append(script);
  });
  return loader;
}

export function prepareVerification(form: HTMLFormElement) {
  const container = form.querySelector<HTMLElement>('[data-challenge]')!;
  const sitekey = container.dataset.challenge;
  const warm = () => {
    observer?.disconnect();
    if (sitekey) void load().catch(() => { /* Retry on submit. */ });
  };
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) warm();
  }) : undefined;
  observer?.observe(form);
  for (const event of ['focusin', 'pointerdown']) form.addEventListener(event, warm, {once:true});

  // No token while typing: a new managed challenge for each submission, including retries.
  return async (): Promise<string> => {
    if (!sitekey) throw new Error('Missing verification configuration');
    const api = await load();
    let id: string | undefined;
    let timer: number | undefined;
    try {
      return await new Promise<string>((resolve,reject) => {
        const fail = () => { reject(new Error('Verification failed')); return true; };
        timer = window.setTimeout(fail, 90000);
        id = api.render(container, {
          sitekey, action: 'contact', appearance: 'interaction-only', retry: 'never',
          size: container.clientWidth < 305 ? 'compact' : 'flexible',
          'response-field': false,
          'before-interactive-callback': () => container.scrollIntoView({block:'center'}),
          callback: (token: string) => token ? resolve(token) : fail(),
          'error-callback': fail, 'expired-callback': fail, 'timeout-callback': fail,
          'unsupported-callback': fail,
        });
        if (id === undefined) fail();
      });
    } finally {
      clearTimeout(timer);
      if (id !== undefined) api.remove(id);
    }
  };
}

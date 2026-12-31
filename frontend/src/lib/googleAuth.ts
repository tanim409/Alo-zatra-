let gsiInitialized = false;
let activeCallback: ((credential: string) => void) | null = null;

export function renderGoogleButton(
  container: HTMLElement,
  clientId: string,
  onCredential: (credential: string) => void,
  opts: { width?: number; text?: 'continue_with' | 'signup_with' | 'signin_with' } = {}
): () => void {
  activeCallback = onCredential;

  const initAndRender = () => {
    const idApi = window.google?.accounts?.id;
    if (!idApi) return;
    if (!gsiInitialized) {
      idApi.initialize({
        client_id: clientId,
        callback: (resp: { credential?: string }) => {
          if (resp.credential && activeCallback) {
            activeCallback(resp.credential);
          }
        },
      });
      gsiInitialized = true;
    }
    container.innerHTML = '';
    idApi.renderButton(container, {
      theme: 'outline',
      size: 'large',
      width: opts.width ?? 320,
      text: opts.text ?? 'continue_with',
    });
  };

  if (window.google?.accounts?.id) {
    initAndRender();
  } else {
    const existing = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', initAndRender);
    } else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = initAndRender;
      document.head.appendChild(script);
    }
  }

  return () => {
    if (activeCallback === onCredential) {
      activeCallback = null;
    }
  };
}

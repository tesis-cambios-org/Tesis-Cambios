export function initialLinkToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
}
// Token stays in component memory; preserve React Router history metadata when removing the fragment.
export function observeLinkToken(receive: (token: string) => void) {
  const clear = () =>
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + window.location.search,
    );
  if (initialLinkToken()) clear();
  const incoming = () => {
    const token = initialLinkToken();
    if (token) {
      clear();
      receive(token);
    }
  };
  window.addEventListener('hashchange', incoming);
  return () => window.removeEventListener('hashchange', incoming);
}

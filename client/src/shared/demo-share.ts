import { IS_DEMO } from '@/shared/constants';
export { IS_DEMO };
export async function shareDemo(text: string, quizId?: string) {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  if (quizId && !quizId.startsWith('local-')) url.hash = '/quiz/' + encodeURIComponent(quizId);
  try {
    if (navigator.share) {
      await navigator.share({ text, url: url.toString() });
      return;
    }
    await navigator.clipboard.writeText(text + '\n' + url.toString());
    window.alert('Ссылка скопирована');
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    window.prompt('Скопируйте ссылку', url.toString());
  }
}

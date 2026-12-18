import { IS_DEMO } from '@/shared/constants';
import { demoTelegramLink } from '@/shared/demo-links';
export { IS_DEMO };
export async function shareDemo(text: string, quizId?: string) {
  const url = demoTelegramLink(quizId);
  try {
    if (navigator.share) {
      await navigator.share({ text, url: url });
      return;
    }
    await navigator.clipboard.writeText(text + '\n' + url);
    window.alert('Ссылка скопирована');
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    window.prompt('Скопируйте ссылку', url);
  }
}

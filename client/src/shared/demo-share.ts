import { IS_DEMO } from '@/shared/constants';
import { demoTelegramLink } from '@/shared/demo-links';
import i18n from '@/shared/config/i18n';
export { IS_DEMO };
export async function shareDemo(text: string, quizId?: string) {
  const url = demoTelegramLink(quizId);
  try {
    if (navigator.share) {
      await navigator.share({ text, url: url });
      return;
    }
    await navigator.clipboard.writeText(text + '\n' + url);
    window.alert(i18n.t('quizUi.copied'));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    window.prompt(i18n.t('quizUi.copyLink'), url);
  }
}

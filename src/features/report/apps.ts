// Apps cujo tempo de tela entra no relatório. TikTok e Kwai vêm da lista de
// alvos do rules-engine; Instagram e YouTube contam o app inteiro (o Android não
// separa o tempo de Reels e Shorts do resto do app).
import { APP_TARGET_PACKAGES } from '@/core/rules-engine';

export type ReportAppKey = 'tiktok' | 'kwai' | 'instagram' | 'youtube';

export interface ReportApp {
  key: ReportAppKey;
  label: string;
  package: string;
}

export const REPORT_APPS: readonly ReportApp[] = [
  { key: 'tiktok', label: 'TikTok', package: APP_TARGET_PACKAGES.tiktok },
  { key: 'kwai', label: 'Kwai', package: APP_TARGET_PACKAGES.kwai },
  { key: 'instagram', label: 'Instagram', package: 'com.instagram.android' },
  { key: 'youtube', label: 'YouTube', package: 'com.google.android.youtube' },
];

export const REPORT_PACKAGES: readonly string[] = REPORT_APPS.map((app) => app.package);

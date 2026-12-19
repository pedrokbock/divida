// API do relatório (fase 6) para as telas e a inicialização.
// - aggregate.ts: agregação pura (tempo de tela, aberturas evitadas, dívidas, saúde);
// - period.ts: semana (segunda a domingo, fuso local) e período do contrato;
// - usage-sync.ts: copia o tempo de tela do Android pra usage_daily;
// - service.ts / use-report.ts: leitura do banco e hook da tela.
export type { Report, Trend } from './aggregate';
export { compare } from './aggregate';
export type { ReportPeriodKind } from './period';
export type { ReportData } from './service';
export { formatCountDiff, formatDuration, formatDurationDiff } from './format';
export { syncUsageDaily } from './usage-sync';
export { useReport } from './use-report';

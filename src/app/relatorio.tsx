import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale/pt-BR';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useContractState } from '@/features/contract';
import {
  compare,
  formatCountDiff,
  formatDuration,
  formatDurationDiff,
  useReport,
  type ReportData,
  type ReportPeriodKind,
} from '@/features/report';
import { useTheme } from '@/hooks/use-theme';

// Relatório (fase 6): semana atual, semana anterior ou período do contrato vigente.
export default function ReportScreen() {
  const [kind, setKind] = useState<ReportPeriodKind>('this_week');
  const { active } = useContractState();
  const { data, loading } = useReport(kind);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Relatório' }} />
      <ChoiceChips
        accessibilityLabel="Período do relatório"
        layout="segmented"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'this_week', label: 'Esta semana' },
          { value: 'last_week', label: 'Semana passada' },
          { value: 'contract', label: 'Contrato', disabled: active === null },
        ]}
      />

      {data ? (
        <ReportBody data={data} />
      ) : loading ? (
        <Hint text="Carregando…" />
      ) : kind !== 'contract' ? (
        <Notice tone="danger" title="Não deu pra montar o relatório">
          Feche e abra a tela de novo.
        </Notice>
      ) : (
        <Notice title="Sem contrato valendo">
          O período do contrato só existe com um contrato ativo. Escolha os alvos na aba Contrato.
        </Notice>
      )}
    </Screen>
  );
}

function periodLabel(data: ReportData): string {
  const { period } = data;
  const day = (at: number) => format(at, "d 'de' MMMM", { locale: ptBR });
  if (period.kind === 'contract') {
    const lock = data.lockedUntil;
    return `Desde ${day(period.range.from)}${lock !== null && lock > period.range.to ? `, contrato travado até ${day(lock)}` : ''}`;
  }
  const lastDay = period.nominalEnd - 1;
  const label = `${day(period.range.from)} a ${day(lastDay)}`;
  return period.kind === 'this_week' ? `${label} (em andamento)` : label;
}

function ReportBody({ data }: { data: ReportData }) {
  const { current, previous, period } = data;
  const compareLabel =
    period.kind === 'this_week' ? 'semana passada até o mesmo ponto' : 'semana retrasada';
  const st = current.screenTime;

  return (
    <View style={styles.body}>
      <Hint text={periodLabel(data)} />
      {previous ? <Hint text={`Comparação com a ${compareLabel}.`} /> : null}

      <Section
        title="Tempo de tela"
        hint="Instagram e YouTube contam o app inteiro: o Android não separa Reels e Shorts."
      >
        {st.daysWithData === 0 ? (
          <Notice tone="warning" title="Sem dados de uso neste período">
            O tempo de tela vem do &quot;Acesso ao uso&quot;. Confira em Ajustes, Permissões do
            bloqueio.
          </Notice>
        ) : null}
        <Stat
          label="Total nos apps de vídeo curto"
          value={formatDuration(st.totalMs)}
          diff={previous ? diffTime(st.totalMs, previous.screenTime.totalMs, 'lower') : undefined}
          big
        />
        <View style={styles.grid}>
          {st.apps.map((app, i) => (
            <Stat
              key={app.key}
              label={app.label}
              value={formatDuration(app.foregroundMs)}
              detail={`${app.opens} ${app.opens === 1 ? 'abertura' : 'aberturas'}`}
              diff={
                previous
                  ? diffTime(app.foregroundMs, previous.screenTime.apps[i].foregroundMs, 'lower')
                  : undefined
              }
            />
          ))}
        </View>
      </Section>

      <Section title="Aberturas evitadas">
        <Stat
          label="Total evitado"
          value={String(current.avoided.total)}
          diff={
            previous
              ? diffCount(current.avoided.total, previous.avoided.total, 'neutral')
              : undefined
          }
          big
        />
        <View style={styles.grid}>
          <Stat label="TikTok e Kwai bloqueados" value={String(current.avoided.blockedApp)} />
          <Stat label="Reels e Shorts bloqueados" value={String(current.avoided.blockedContent)} />
          <Stat label="Desistiu no respiro" value={String(current.avoided.frictionBack)} />
          <Stat
            label="Abriu mesmo assim"
            value={String(current.avoided.frictionContinued)}
            diff={
              previous
                ? diffCount(
                    current.avoided.frictionContinued,
                    previous.avoided.frictionContinued,
                    'lower',
                  )
                : undefined
            }
          />
        </View>
      </Section>

      <Section title="Dívidas">
        <View style={styles.grid}>
          <Stat
            label="Venceram sem estar feitas"
            value={String(current.debts.overdue)}
            diff={
              previous
                ? diffCount(current.debts.overdue, previous.debts.overdue, 'lower')
                : undefined
            }
          />
          <Stat
            label="Concluídas"
            value={String(current.debts.completed)}
            detail={`${current.debts.completedOnTime} no prazo, ${current.debts.paidLate} com atraso`}
            diff={
              previous
                ? diffCount(current.debts.completed, previous.debts.completed, 'higher')
                : undefined
            }
          />
          <Stat
            label="Arquivadas com justificativa"
            value={String(current.debts.archived)}
            diff={
              previous
                ? diffCount(current.debts.archived, previous.debts.archived, 'lower')
                : undefined
            }
          />
          <Stat
            label="Tempo em dívida"
            value={formatDuration(current.debts.debtMs)}
            diff={
              previous ? diffTime(current.debts.debtMs, previous.debts.debtMs, 'lower') : undefined
            }
          />
        </View>
      </Section>

      <Section title="Saúde do bloqueio">
        <View style={styles.grid}>
          <Stat
            label="Bloqueio desligado"
            value={formatDuration(current.health.guardOffMs)}
            diff={
              previous
                ? diffTime(current.health.guardOffMs, previous.health.guardOffMs, 'lower')
                : undefined
            }
          />
          <Stat label="Serviço parou" value={String(current.health.serviceStopped)} />
          <Stat label="Permissão faltando" value={String(current.health.permissionMissing)} />
          <Stat label="Hora do aparelho mudou" value={String(current.health.timeChanged)} />
        </View>
      </Section>
    </View>
  );
}

// ---------- Peças ----------

type Better = 'lower' | 'higher' | 'neutral';
type Diff = { text: string; tone: 'good' | 'bad' | 'neutral' };

function toneFor(trend: 'up' | 'down' | 'same', better: Better): Diff['tone'] {
  if (trend === 'same' || better === 'neutral') return 'neutral';
  return (trend === 'down') === (better === 'lower') ? 'good' : 'bad';
}

function diffCount(current: number, previous: number, better: Better): Diff {
  const { diff, trend } = compare(current, previous);
  return { text: `${formatCountDiff(diff)} (antes: ${previous})`, tone: toneFor(trend, better) };
}

function diffTime(current: number, previous: number, better: Better): Diff {
  const { diff, trend } = compare(current, previous);
  const text = formatDurationDiff(diff);
  return {
    text: `${text} (antes: ${formatDuration(previous)})`,
    tone: text === 'igual' ? 'neutral' : toneFor(trend, better),
  };
}

function Stat({
  label,
  value,
  detail,
  diff,
  big = false,
}: {
  label: string;
  value: string;
  detail?: string;
  diff?: Diff;
  big?: boolean;
}) {
  const theme = useTheme();
  const diffColor =
    diff?.tone === 'good'
      ? theme.success
      : diff?.tone === 'bad'
        ? theme.danger
        : theme.textSecondary;
  return (
    <View
      accessible
      style={[
        styles.card,
        big ? styles.cardBig : styles.cardSmall,
        { backgroundColor: theme.backgroundElement },
      ]}
    >
      <Text style={[styles.cardLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[big ? styles.valueBig : styles.value, { color: theme.text }]}>{value}</Text>
      {detail ? (
        <Text style={[styles.detail, { color: theme.textSecondary }]}>{detail}</Text>
      ) : null}
      {diff ? <Text style={[styles.detail, { color: diffColor }]}>{diff.text}</Text> : null}
    </View>
  );
}

function Hint({ text }: { text: string }) {
  const theme = useTheme();
  return <Text style={[styles.hint, { color: theme.textSecondary }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  body: { gap: Spacing.four },
  hint: { fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  card: { padding: Spacing.three, borderRadius: 12, gap: 2 },
  cardBig: { width: '100%' },
  cardSmall: { flexGrow: 1, flexBasis: '45%' },
  cardLabel: { fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase' },
  value: { fontSize: 22, fontFamily: DisplayFont.bold },
  valueBig: { fontSize: 32, fontFamily: DisplayFont.bold },
  detail: { fontSize: 13, fontWeight: 600 },
});

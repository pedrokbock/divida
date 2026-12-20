// API pública do rules-engine. Quem está fora da pasta importa só daqui.
// Assinaturas fixadas no início da fase 2. Implementações por assunto:
// task.ts (tarefas), contract.ts (contrato de rigidez), timeline.ts (snapshot
// lido pelo Kotlin), rules.ts (regras por app do contrato), focus.ts (eventos "[foco]" da agenda), routine.ts (rotinas), time.ts (horário local com fuso explícito).
export * from './types';
export { isOverdue } from './overdue';
export {
  computeDueAt,
  dueAtFor,
  taskPhase,
  canEdit,
  canDelete,
  completeTask,
  archiveOverdue,
  rescheduleTask,
  hasDebt,
  repeatTomorrowInput,
} from './task';
export { activeContract, pendingContract, planContractChange } from './contract';
export type { ContractChange } from './contract';
export { compileTimeline } from './timeline';
export {
  KNOWN_APP_LABELS,
  PROTECTED_PACKAGES,
  defaultRules,
  hasRuleScope,
  isProtectedPackage,
  legacyRules,
  loosensRules,
  loosensUsageRules,
  mergeUsageRules,
  normalizeRules,
  normalizeUsageRules,
  ruleTargets,
  sameRules,
  shortVideoTarget,
} from './rules';
export type { RuleTargets } from './rules';
export {
  ABSENCE_CAUSE_SCOPE,
  absenceTask,
  assessOffInterval,
  contractCoverageMs,
  planAbsenceDebts,
  reconstructOffIntervals,
} from './absence';
export type {
  AbsenceCharge,
  AbsenceRecord,
  AbsenceScope,
  AbsenceVerdict,
  GuardSignal,
  OffInterval,
} from './absence';
export {
  ALL_WEEKDAYS,
  ROUTINE_CREATED_KEEP_DAYS,
  WORKDAYS,
  describeWeekdays,
  localDayKey,
  markRoutineDays,
  normalizeRoutine,
  routineOccurrences,
} from './routine';
export type { Routine, RoutineCreatedDays, RoutineOccurrence, Weekday } from './routine';
export { FOCUS_TAG, focusEventsAt, focusStatus, isFocusEvent, isFocusTitle } from './focus';
export type { FocusEvent, FocusStatus } from './focus';

// API pública do rules-engine. Quem está fora da pasta importa só daqui.
// Assinaturas fixadas no início da fase 2. Implementações por assunto:
// task.ts (tarefas), subtasks.ts (passos), undo.ts (desfazer conclusão), organize.ts (projetos, prioridade, datas), recurrence.ts (ocorrências), contract.ts (contrato de rigidez), timeline.ts (snapshot
// lido pelo Kotlin), layers.ts (duas camadas: controle e dívida), categories.ts (bloqueio por categoria), rules.ts (regras por app do contrato), focus.ts (eventos "[foco]" da agenda), routine.ts (rotinas), time.ts (horário local com fuso explícito).
export * from './types';
export { isOverdue } from './overdue';
export {
  computeDueAt,
  dueAtFor,
  firstDeadlineFor,
  plannedAtFor,
  taskPhase,
  canEdit,
  canDelete,
  completeTask,
  archiveOverdue,
  rescheduleTask,
  hasDebt,
  repeatTomorrowInput,
} from './task';
export type { PhaseOptions } from './task';
export {
  activeParentOf,
  chargingTasks,
  completeWithSteps,
  descendantsOf,
  isActiveStep,
  overdueTasks,
} from './subtasks';
export type { DatedTask } from './subtasks';
export { isUndoFree, stepsToReopen, uncompleteTask, undoWindowEndsAt } from './undo';
export type { UndoKind, UndoOutcome } from './undo';
export { overdueByRecurrence } from './recurrence';
export { findDatePhrases } from './date-phrases';
export {
  DESCRIPTION_MAX_LENGTH,
  DURATION_MAX_MINUTES,
  DURATION_MIN_MINUTES,
  DURATION_PRESETS,
  formatDuration,
  normalizeDescription,
  normalizeDuration,
} from './task-details';
export type { DatePhrase } from './date-phrases';
export {
  COLOR_PALETTE,
  DEFAULT_COLOR,
  MAX_NAME_LENGTH,
  canChangeProject,
  canSetParent,
  changePlannedAt,
  giveFirstDate,
  isPriority,
  isValidColor,
  moveTask,
  normalizeColor,
  normalizeName,
  setPriority,
} from './organize';
export { activeContract, pendingContract, planContractChange } from './contract';
export type { ContractChange } from './contract';
export { compileTimeline } from './timeline';
export {
  compileTimeLimits,
  formatLimit,
  formatRemaining,
  limitPackages,
  limitedCategories,
  loosensTimeLimits,
  newTimeLimitId,
  normalizeTimeLimits,
  sameTimeLimits,
  targetKey,
  targetLabel,
  timeLimitKey,
  timeLimitLabel,
  upgradeTimeLimit,
  usedFraction,
  withTimeLimit,
} from './time-limits';
export { allRules, controlRules, debtRules, layerTargets } from './layers';
export type { ControlLayer, LayerInput } from './layers';
export {
  ANDROID_CATEGORY,
  CATEGORY_LABELS,
  EXEMPT_PACKAGES,
  KNOWN_PACKAGE_CATEGORIES,
  categoryFromAndroid,
  effectiveCategory,
  expandCategoryRules,
  isCategory,
  isCategoryExempt,
  loosensCategoryRules,
  normalizeCategoryRules,
  sameCategoryRules,
} from './categories';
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

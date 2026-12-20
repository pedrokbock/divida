import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

/** Um ícone semântico: o símbolo de cada plataforma (Material no Android/web, SF no iOS). */
export interface IconSpec {
  ios: SFSymbol;
  android: AndroidSymbol;
}

const def = (ios: SFSymbol, android: AndroidSymbol): IconSpec => ({ ios, android });

/**
 * Mapa de nomes por PAPEL. As telas usam `<Icon name="check" />` e nunca o nome do
 * símbolo, então trocar a biblioteca de ícones mexe só aqui. Os tipos garantem que
 * cada nome existe de verdade em cada plataforma.
 */
export const ICONS = {
  today: def('calendar', 'today'),
  upcoming: def('calendar.badge.clock', 'event'),
  usage: def('chart.bar', 'bar_chart'),
  shield: def('shield', 'shield'),
  'shield-check': def('checkmark.shield', 'verified_user'),
  'menu-nav': def('square.grid.2x2', 'grid_view'),
  plus: def('plus', 'add'),
  check: def('checkmark', 'check'),
  close: def('xmark', 'close'),
  'chevron-right': def('chevron.right', 'chevron_right'),
  'chevron-left': def('chevron.left', 'chevron_left'),
  'chevron-down': def('chevron.down', 'expand_more'),
  mic: def('mic', 'mic'),
  send: def('arrow.up', 'arrow_upward'),
  flag: def('flag', 'flag'),
  label: def('tag', 'sell'),
  folder: def('folder', 'folder'),
  clock: def('clock', 'schedule'),
  calendar: def('calendar', 'calendar_month'),
  alert: def('exclamationmark.triangle', 'warning'),
  lock: def('lock', 'lock'),
  'lock-open': def('lock.open', 'lock_open'),
  archive: def('archivebox', 'archive'),
  trash: def('trash', 'delete'),
  search: def('magnifyingglass', 'search'),
  settings: def('gearshape', 'settings'),
  more: def('ellipsis', 'more_horiz'),
  subtask: def('list.bullet.indent', 'subdirectory_arrow_right'),
  play: def('play', 'play_arrow'),
  pause: def('pause', 'pause'),
  info: def('info.circle', 'info'),
  grid: def('square.grid.2x2', 'apps'),
  video: def('play.rectangle', 'smart_display'),
  'check-circle': def('checkmark.circle', 'check_circle'),
  edit: def('pencil', 'edit'),
  bell: def('bell', 'notifications'),
  block: def('hand.raised', 'block'),
} as const;

export type IconName = keyof typeof ICONS;

/** Lista de nomes válidos (útil em testes e catálogos). */
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

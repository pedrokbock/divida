# Design system: Grafite 2

Princípio: "disciplina sem cadeia". Lima só para ação, laranja só para dívida. Detalhes e justificativas em `auditoria/visual.md` (fora do repo).

## Tokens (fonte única)

Tudo nasce em `tokens.json` (raiz). **Não escreva cor, raio ou medida solta nas telas.**

```bash
npm run tokens         # gera os arquivos abaixo
npm run tokens:check   # só confere se estão em dia (falha se não)
```

Gera (e commita):

- `src/constants/tokens.generated.ts`: dados puros (paletas, prioridades, cores de projeto, `Space`, `Radius`, `Duration`, `FontFamily`, `TypeScale`). Não importa React, então serve ao rules-engine e aos testes.
- `modules/focus-guard/.../focusguard/theme/DividaTheme.kt` e `modules/p1-alarm/.../p1alarm/theme/DividaTheme.kt`: cores ARGB (`DividaTheme.Dark.BG`...), prioridades, raios, espaços e durações. As Activities passam a ler daqui.

`src/constants/theme.ts` reexporta tudo para o app, mantendo a API antiga (`Colors`, `Spacing`, `DisplayFont`, `Fonts`, `BottomTabInset`).

### Cores (por papel)

`useTheme()` devolve a paleta ativa. Papéis: `bg`, `surface`, `surfaceRaised`, `surfaceSunken`, `surfaceActive`, `border`, `borderStrong`, `text`, `textMuted`, `textFaint`, `primary`, `onPrimary`, `primarySoft`, `primaryInk`, `danger`, `onDanger`, `dangerSoft`, `success`, `successSoft`, `warning`, `warningSoft`, `info`, `scrim`. Os nomes antigos continuam como apelidos: `background` = `bg`, `backgroundElement` = `surface`, `backgroundSelected` = `surfaceActive`, `textSecondary` = `textMuted`.

Regras: `primary` só em ação (botão principal, FAB, aba ativa, check concluído). `danger` só em dívida, atraso, bloqueio e ação destrutiva. Sem dívida, o laranja não aparece. `textFaint` só em placeholder e ícone desativado.

O app continua **fixo no escuro**: `Colors.light` aponta para a paleta escura. A paleta clara está pronta em `Themes.light`. Para ligar: `Colors.light = Themes.light`, `userInterfaceStyle: automatic` no `app.json` e varrer cores literais (`#...`) nas telas antigas.

### Prioridade (paleta única)

`PriorityColors[1..4]` (theme.ts) ou `priorityPalettes` (tokens.generated). P1 coral, P2 âmbar, P3 azul, P4 cinza. `PRIORITY_COLOR` (view-extra) e `PRIORITY_COLORS` (navigate/group) apontam para ela. Cores de projeto/etiqueta: `ProjectColors` (12 chaves, 2 variantes por tema); o banco ainda guarda hex (migração para chave fica para depois).

### Espaço, raio, tipografia, movimento

- `Space.s1..s16` (4, 8, 12, 16, 20, 24, 32, 40, 64). Margem de tela 20, entre seções 32. `Spacing` antigo continua.
- `Radius`: `xs` 8, `sm` 12, `md` 16, `lg` 24, `full` 999.
- Tipografia: `TypeScale` com `display` (Space Grotesk, só número grande), `titleL`, `titleM`, `titleS`, `body`, `bodyMedium`, `bodyStrong`, `label`, `caption`, `micro` (Inter). **No Android o peso vem do nome da fonte: nunca use `fontWeight` num texto novo.** Mínimo 12sp.
- `Duration`: `fast` 120, `base` 220, `slow` 320, `emphasized` 420 ms.

Fontes (Inter 400/500/600/700 e Space Grotesk 600/700) carregam no `_layout` raiz com timeout de 2,5 s: se falhar, segue com a fonte do sistema.

## Componentes (`src/components/ui`)

Importe do barril: `import { Button, Card, Icon } from '@/components/ui';`

| Componente                    | Uso                                                                                                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Icon`                        | `<Icon name="check" size={20} color={...} label? />`. Nome semântico de `icon-map.ts` (Material Symbols no Android, SF no iOS). Sem `label` é decorativo. |
| `AppText`                     | `<AppText variant="body" color="textMuted">`. Texto tipado pela escala.                                                                                   |
| `Button`                      | `label`, `onPress`, `variant` (primary/secondary/danger/ghost), `size` (lg 52, md 44, sm 36), `icon`, `loading`, `fullWidth`.                             |
| `Chip`                        | Selo de leitura (altura 24): `label`, `icon`, `tint`.                                                                                                     |
| `FilterChip`                  | Chip tocável (altura 36): `label`, `onPress`, `selected`, `icon`.                                                                                         |
| `Card`                        | `variant` (default/tonal/hero), `tone` (danger/success/warning/primary), `onPress`.                                                                       |
| `Checkbox`                    | Círculo de conclusão: `checked`, `onChange`, `priority`, `label` (título), `locked`, `onLockedPress`. Anima e vibra.                                      |
| `ListRow`                     | Linha de 64dp: `title`, `subtitle`, `leading`, `trailing`, `chevron`, `onPress`, `divider`, `destructive`.                                                |
| `Fab`                         | `label`, `onPress`, `icon`, `extended`, `visible`, `bottom`. Com `useHideOnScroll()` some ao rolar.                                                       |
| `EmptyState`                  | `kind` (today/upcoming/search/blocks), `title`, `message`, filhos = ação. Ilustração só com Views.                                                        |
| `Sheet`                       | Folha inferior: `visible`, `onClose`, `title`, filhos. Arrasta para fechar, empurrada pelo teclado.                                                       |
| `hapticLight/Success/Warning` | Vibração segura (não quebra sem o módulo nativo).                                                                                                         |

Acessibilidade: toda área de toque tem 48dp ou mais (hitSlop nos menores), todo botão tem `accessibilityRole` e rótulo, textos respeitam a fonte do sistema (até 1,3x). Ícone sozinho nunca é botão: envolva num `Pressable` com rótulo.

Testes: a lógica pura (contraste, folga de toque, decisão de fechar a folha, aparência do check) está em `ui-logic.ts` com testes em `ui-logic.test.ts`, incluindo a conferência de contraste WCAG de toda a paleta.

## Tab bar

`src/app/(tabs)/_layout.tsx` usa `NativeTabs`: barra em `surface`, pílula `primarySoft` na aba ativa, ícone e rótulo `primaryInk`, inativas `textMuted`. Ícones pelo `icon-map`.

## Pendências conhecidas

- `expo-haptics` tem código nativo: precisa de novo dev build (`npm run android`) para vibrar; antes disso as chamadas são ignoradas sem erro.
- Telas ainda usam `components/button.tsx`, `fab.tsx` e `empty-state.tsx` antigos; a migração é por tela.
- Cores de projeto no banco seguem em hex.

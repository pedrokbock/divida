// Folhas pequenas da organização: menu de ações (⋮), nome (criar/renomear) e reordenar.
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { TextField } from '@/components/text-field';
import { AppText, Button, Card, Icon, ListRow, Sheet, type IconName } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ReorderableList } from './reorderable-list';

export type MenuAction = {
  key: string;
  label: string;
  icon?: IconName;
  subtitle?: string;
  destructive?: boolean;
  onPress: () => void;
};

/**
 * Menu ⋮ numa folha inferior. Fecha antes de executar a ação (assim um Alert ou outra
 * folha abre limpo por cima).
 */
export function ActionSheet({
  visible,
  title,
  actions,
  onClose,
}: {
  visible: boolean;
  title?: string;
  actions: MenuAction[];
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          {actions.map((a, i) => (
            <ListRow
              key={a.key}
              title={a.label}
              subtitle={a.subtitle}
              destructive={a.destructive}
              divider={i < actions.length - 1}
              leading={
                a.icon ? (
                  <Icon name={a.icon} size={22} color={a.destructive ? theme.danger : theme.text} />
                ) : undefined
              }
              onPress={() => {
                onClose();
                a.onPress();
              }}
            />
          ))}
        </Card>
      </ScrollView>
    </Sheet>
  );
}

/** Folha com um campo de nome. `onSubmit` devolve a mensagem de erro, ou null se deu certo. */
export function NameSheet({
  visible,
  title,
  initial = '',
  placeholder,
  submitLabel,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  initial?: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<string | null>;
  onClose: () => void;
}) {
  // O Sheet desmonta o conteúdo ao fechar: o formulário nasce limpo a cada abertura.
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <NameForm
        initial={initial}
        placeholder={placeholder}
        submitLabel={submitLabel}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    </Sheet>
  );
}

function NameForm({
  initial,
  placeholder,
  submitLabel,
  onSubmit,
  onClose,
}: {
  initial: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const message = await onSubmit(name);
    setBusy(false);
    if (message) setError(message);
    else onClose();
  }

  return (
    <View style={styles.form}>
      <TextField
        label="Nome"
        value={name}
        onChangeText={setName}
        maxLength={60}
        autoFocus
        placeholder={placeholder}
        helper={error ?? undefined}
        helperTone={error ? 'danger' : 'default'}
        onSubmitEditing={() => void submit()}
      />
      <Button label={submitLabel} onPress={() => void submit()} loading={busy} fullWidth />
    </View>
  );
}

/** Folha pra reordenar uma lista curta (seções, projetos) arrastando a alça. */
export function ReorderSheet<T extends { id: string; name: string }>({
  visible,
  title,
  items,
  renderLeading,
  onReorder,
  onClose,
}: {
  visible: boolean;
  title: string;
  items: readonly T[];
  renderLeading?: (item: T) => ReactNode;
  onReorder: (orderedIds: string[]) => void;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.form}>
        <AppText variant="caption" color="textMuted">
          Segure a alça à direita e arraste.
        </AppText>
        <ScrollView style={styles.reorderScroll}>
          <ReorderableList
            items={items}
            keyOf={(i) => i.id}
            handleLabel={(i) => `Reordenar ${i.name}`}
            onReorder={onReorder}
            renderItem={(i) => (
              <View style={styles.reorderRow}>
                {renderLeading?.(i)}
                <AppText variant="bodyMedium" numberOfLines={1} style={styles.flex}>
                  {i.name}
                </AppText>
              </View>
            )}
          />
        </ScrollView>
        <Button label="Pronto" onPress={onClose} fullWidth />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, overflow: 'hidden' },
  form: { gap: Space.s3, paddingTop: Space.s3 },
  reorderScroll: { maxHeight: 360 },
  reorderRow: { flexDirection: 'row', alignItems: 'center', gap: Space.s3, minHeight: 44 },
  flex: { flex: 1 },
});

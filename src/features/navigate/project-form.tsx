// Criar ou editar projeto: nome, cor e favorito. A Entrada não troca de nome.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { DEFAULT_COLOR, INBOX_PROJECT_ID, type Project } from '@/core/rules-engine';
import { Spacing } from '@/constants/theme';
import { createProject, updateProject, useProjects } from '@/features/tasks';
import { useTheme } from '@/hooks/use-theme';

import { ColorPicker } from './ui';

// Rota /projeto/novo (sem parâmetro cria; com ?id= edita).
export function ProjectFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const projects = useProjects();
  const editing = id ? projects.find((p) => p.id === id) : undefined;

  if (id && !editing) {
    // Lista ainda carregando (vazia) ou projeto inexistente.
    return projects.length === 0 ? (
      <Screen>{null}</Screen>
    ) : (
      <Screen>
        <Notice tone="warning" title="Projeto não encontrado." />
      </Screen>
    );
  }
  return <ProjectForm editing={editing} />;
}

function ProjectForm({ editing }: { editing: Project | undefined }) {
  const theme = useTheme();
  const id = editing?.id;
  const isInbox = id === INBOX_PROJECT_ID;

  const [name, setName] = useState(editing?.name ?? '');
  const [color, setColor] = useState(editing?.color ?? DEFAULT_COLOR);
  const [favorite, setFavorite] = useState(editing?.favorite ?? false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setError(null);
    const result = editing
      ? await updateProject(editing.id, { name: isInbox ? undefined : name, color, favorite })
      : await createProject(name, { color, favorite });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.back();
  }

  return (
    <Screen footer={<Button label="Salvar" onPress={() => void save()} loading={saving} />}>
      <Stack.Screen options={{ title: editing ? 'Editar projeto' : 'Novo projeto' }} />
      <TextField
        label="Nome"
        value={name}
        onChangeText={setName}
        editable={!isInbox}
        maxLength={60}
        autoFocus={!editing}
        placeholder="Ex.: Casa, Faculdade"
        helper={isInbox ? 'A Entrada não pode ser renomeada.' : undefined}
      />
      <View style={styles.block}>
        <Text style={[styles.label, { color: theme.text }]}>Cor</Text>
        <ColorPicker value={color} onChange={setColor} />
      </View>
      <View style={styles.switchRow}>
        <Text style={[styles.label, { color: theme.text }]}>Favorito</Text>
        <Switch
          accessibilityLabel="Favorito"
          value={favorite}
          onValueChange={setFavorite}
          trackColor={{ true: theme.primary, false: theme.backgroundSelected }}
        />
      </View>
      {error ? <Notice tone="danger" title={error} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  label: { fontSize: 14, fontWeight: 700 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});

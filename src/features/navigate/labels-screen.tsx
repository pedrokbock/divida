// Rota /etiquetas: lista de etiquetas e formulário pra criar uma nova.
import { useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Card } from '@/components/ui';
import { TextField } from '@/components/text-field';
import { DEFAULT_COLOR } from '@/core/rules-engine';
import { createLabel, useLabels, useOpenTasks, useTaskLabelMap } from '@/features/tasks';

import { openCountByLabel, taskCountLabel } from './group';
import { ColorPicker, NavRow } from './ui';

export function LabelsScreen() {
  const labels = useLabels();
  const tasks = useOpenTasks();
  const labelMap = useTaskLabelMap();
  const counts = openCountByLabel(tasks, labelMap);

  const [name, setName] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function add() {
    setSaving(true);
    setError(null);
    const result = await createLabel(name, color);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setName('');
  }

  return (
    <Screen>
      <Section title="Nova etiqueta">
        <TextField
          label="Nome"
          value={name}
          onChangeText={setName}
          maxLength={60}
          placeholder="Ex.: casa, ligações"
          autoCapitalize="none"
        />
        <ColorPicker value={color} onChange={setColor} />
        {error ? <Notice tone="danger" title={error} /> : null}
        <Button label="Criar etiqueta" onPress={() => void add()} loading={saving} />
      </Section>
      <Section title="Etiquetas" count={labels.length}>
        {labels.length === 0 ? (
          <EmptyState
            title="Nenhuma etiqueta"
            message="Etiquetas marcam tarefas de projetos diferentes, como @casa."
          />
        ) : (
          <Card style={{ padding: 0 }}>
            {labels.map((l, i) => (
              <NavRow
                key={l.id}
                label={l.name}
                color={l.color}
                glyph="@"
                divider={i < labels.length - 1}
                trailing={taskCountLabel(counts[l.id] ?? 0)}
                href={{ pathname: '/etiqueta/[id]', params: { id: l.id } }}
              />
            ))}
          </Card>
        )}
      </Section>
    </Screen>
  );
}

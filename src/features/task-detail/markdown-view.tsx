// Desenha a descrição (Markdown básico, ver markdown.ts) com os componentes do app.
import { useMemo } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { parseMarkdown, type Inline } from './markdown';

function Inlines({ items }: { items: Inline[] }) {
  const theme = useTheme();
  return (
    <>
      {items.map((it, i) => {
        if (it.href) {
          const href = it.href;
          return (
            <AppText
              key={i}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(href).catch(() => {})}
              style={{ color: theme.primaryInk, textDecorationLine: 'underline' }}
            >
              {it.text}
            </AppText>
          );
        }
        if (it.code) {
          return (
            <AppText
              key={i}
              style={{
                fontFamily: Fonts?.mono,
                backgroundColor: theme.surfaceSunken,
                color: theme.text,
              }}
            >
              {it.text}
            </AppText>
          );
        }
        return (
          <AppText
            key={i}
            variant={it.bold ? 'bodyStrong' : 'body'}
            style={it.italic ? { fontStyle: 'italic' } : undefined}
          >
            {it.text}
          </AppText>
        );
      })}
    </>
  );
}

export function MarkdownView({ source }: { source: string }) {
  const theme = useTheme();
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return (
    <View style={styles.root}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'heading':
            return (
              <AppText
                key={i}
                accessibilityRole="header"
                variant={b.level === 1 ? 'titleM' : 'titleS'}
              >
                <Inlines items={b.inlines} />
              </AppText>
            );
          case 'bullet':
            return (
              <View key={i} style={styles.item}>
                <AppText color="textMuted" style={styles.marker}>
                  {b.checked === null ? '•' : b.checked ? '☑' : '☐'}
                </AppText>
                <AppText style={styles.itemText}>
                  <Inlines items={b.inlines} />
                </AppText>
              </View>
            );
          case 'number':
            return (
              <View key={i} style={styles.item}>
                <AppText color="textMuted" style={styles.marker}>
                  {`${b.index}.`}
                </AppText>
                <AppText style={styles.itemText}>
                  <Inlines items={b.inlines} />
                </AppText>
              </View>
            );
          case 'code':
            return (
              <View
                key={i}
                style={[
                  styles.code,
                  { backgroundColor: theme.surfaceSunken, borderColor: theme.border },
                ]}
              >
                <AppText style={{ fontFamily: Fonts?.mono }}>{b.text}</AppText>
              </View>
            );
          default:
            return (
              <AppText key={i}>
                <Inlines items={b.inlines} />
              </AppText>
            );
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Space.s2 },
  item: { flexDirection: 'row', gap: Space.s2 },
  marker: { width: 24 },
  itemText: { flex: 1 },
  code: { borderWidth: 1, borderRadius: Radius.xs, padding: Space.s3 },
});

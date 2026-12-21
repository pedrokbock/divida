// Lista de apps de uma categoria (ícone e nome), com os isentos marcados "nunca bloqueia".
// Usada na folha de adicionar limite e na confirmação da regra por categoria.
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { CategoryMember, CategoryMembers } from './category-members';

/** Quantos apps aparecem antes de "Ver todos". */
const PREVIEW = 6;

export function MemberRow({ member }: { member: CategoryMember }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={member.exempt ? `${member.label}, nunca bloqueia` : member.label}
      style={[styles.row, member.exempt ? styles.dim : null]}
    >
      {member.icon ? (
        <Image
          source={{ uri: `data:image/png;base64,${member.icon}` }}
          style={styles.icon}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.icon, { backgroundColor: theme.surfaceActive }]} />
      )}
      <AppText variant="body" numberOfLines={1} style={styles.name}>
        {member.label}
      </AppText>
      {member.exempt ? (
        <View style={[styles.tag, { borderColor: theme.border }]}>
          <Icon name="lock" size={12} color={theme.textMuted} />
          <AppText variant="caption" color="textMuted">
            nunca bloqueia
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Apps da categoria: os alcançados primeiro, depois os isentos. Mostra os primeiros e
 * deixa expandir pra ver todos.
 */
export function CategoryMembersList({ members }: { members: CategoryMembers }) {
  const [all, setAll] = useState(false);
  const rows = [...members.blocked, ...members.exempt];
  if (rows.length === 0) {
    return (
      <AppText variant="caption" color="textMuted">
        Nenhum app instalado nesta categoria agora. A regra vale pros que você instalar depois.
      </AppText>
    );
  }
  const shown = all ? rows : rows.slice(0, PREVIEW);
  return (
    <View style={styles.list}>
      {shown.map((m) => (
        <MemberRow key={m.packageName} member={m} />
      ))}
      {rows.length > PREVIEW ? (
        <Pressable accessibilityRole="button" onPress={() => setAll((v) => !v)} style={styles.more}>
          <AppText variant="bodyMedium" color="primaryInk">
            {all ? 'Ver menos' : `Ver todos os ${rows.length} apps`}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "12 apps" + "(2 isentos)" pra legenda curta. */
export function membersSummary(members: CategoryMembers): string {
  const n = members.blocked.length;
  const e = members.exempt.length;
  const base = `${n} ${n === 1 ? 'app' : 'apps'}`;
  return e > 0 ? `${base} · ${e} ${e === 1 ? 'isento' : 'isentos'} (nunca bloqueiam)` : base;
}

const styles = StyleSheet.create({
  list: { gap: Space.s1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.s3, minHeight: 44 },
  dim: { opacity: 0.7 },
  icon: { width: 32, height: 32, borderRadius: Radius.xs },
  name: { flex: 1 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Space.s2,
    paddingVertical: 2,
  },
  more: { minHeight: 44, justifyContent: 'center' },
});

import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { Icon } from './icon';

export type IllustrationKind = 'today' | 'upcoming' | 'search' | 'blocks';

type IllustrationProps = {
  kind: IllustrationKind;
  /** Lado em dp. Desenhada em 160 e escalada. Padrão 160. */
  size?: number;
};

const BASE = 160;

/**
 * Ilustrações de estado vazio desenhadas só com Views (traço de 3px, duas cores:
 * `textFaint` + `primary`). Sem SVG nem imagem: não depende de decodificador nenhum,
 * então não tem como falhar em aparelho. São decorativas (somem pro leitor de tela).
 */
export function Illustration({ kind, size = BASE }: IllustrationProps) {
  const scale = size / BASE;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <View
        style={{
          width: BASE,
          height: BASE,
          transform: [{ scale }],
          transformOrigin: 'top left',
        }}
      >
        <Disc />
        {kind === 'today' ? <ShieldCheck /> : null}
        {kind === 'upcoming' ? <CalendarArt /> : null}
        {kind === 'search' ? <SearchArt /> : null}
        {kind === 'blocks' ? <ShieldOpen /> : null}
      </View>
    </View>
  );
}

function useArt() {
  const t = useTheme();
  return { disc: t.surface, fill: t.surfaceRaised, line: t.textFaint, accent: t.primary };
}

function Disc() {
  const c = useArt();
  return (
    <>
      <View style={[styles.disc, { backgroundColor: c.disc }]} />
      <View
        style={[styles.dot, { left: 30, top: 34, width: 8, height: 8, backgroundColor: c.accent }]}
      />
      <View
        style={[styles.dot, { left: 126, top: 122, width: 6, height: 6, backgroundColor: c.line }]}
      />
    </>
  );
}

function Shield({ children }: { children?: React.ReactNode }) {
  const c = useArt();
  return (
    <View style={[styles.shield, { backgroundColor: c.fill, borderColor: c.line }]}>
      {children}
    </View>
  );
}

function ShieldCheck() {
  const c = useArt();
  return (
    <Shield>
      <View style={[styles.check, { borderColor: c.accent }]} />
    </Shield>
  );
}

function ShieldOpen() {
  const c = useArt();
  return (
    <Shield>
      <Icon name="lock-open" size={38} color={c.accent} />
    </Shield>
  );
}

function CalendarArt() {
  const c = useArt();
  return (
    <View style={[styles.calendar, { backgroundColor: c.fill, borderColor: c.line }]}>
      <View style={[styles.calHeader, { backgroundColor: c.line }]} />
      <View style={[styles.ring, { left: 18, backgroundColor: c.accent }]} />
      <View style={[styles.ring, { right: 18, backgroundColor: c.accent }]} />
      <View style={styles.cells}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View
            key={i}
            style={[
              styles.cell,
              { backgroundColor: i === 4 ? c.accent : c.line, opacity: i === 4 ? 1 : 0.5 },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

function SearchArt() {
  const c = useArt();
  return (
    <>
      <View style={[styles.lens, { backgroundColor: c.fill, borderColor: c.line }]} />
      <View style={[styles.handle, { backgroundColor: c.accent }]} />
    </>
  );
}

const styles = StyleSheet.create({
  disc: { position: 'absolute', left: 18, top: 22, width: 124, height: 124, borderRadius: 62 },
  dot: { position: 'absolute', borderRadius: 4 },
  shield: {
    position: 'absolute',
    left: 40,
    top: 30,
    width: 80,
    height: 92,
    borderWidth: 3,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 38,
    height: 20,
    borderLeftWidth: 6,
    borderBottomWidth: 6,
    borderRadius: 3,
    transform: [{ rotate: '-45deg' }, { translateY: -4 }],
  },
  calendar: {
    position: 'absolute',
    left: 34,
    top: 42,
    width: 92,
    height: 80,
    borderWidth: 3,
    borderRadius: 12,
    overflow: 'visible',
  },
  calHeader: { height: 20, borderTopLeftRadius: 8, borderTopRightRadius: 8, opacity: 0.35 },
  ring: { position: 'absolute', top: -10, width: 6, height: 18, borderRadius: 3 },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 10 },
  cell: { width: 20, height: 12, borderRadius: 4 },
  lens: {
    position: 'absolute',
    left: 40,
    top: 36,
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 5,
  },
  handle: {
    position: 'absolute',
    left: 106,
    top: 94,
    width: 9,
    height: 36,
    borderRadius: 4.5,
    transform: [{ rotate: '-45deg' }],
  },
});

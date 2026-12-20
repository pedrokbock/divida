import { Platform, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { useTheme } from '@/hooks/use-theme';

import { ICONS, type IconName } from './icon-map';

type IconProps = {
  name: IconName;
  /** Tamanho em dp. Padrão 24. */
  size?: number;
  /** Cor (hex). Padrão: texto do tema. */
  color?: string;
  /** Rótulo de acessibilidade. Sem rótulo, o ícone é decorativo e some pro leitor de tela. */
  label?: string;
};

/**
 * Ícone de traço único (Material Symbols no Android, SF Symbols no iOS) pelo nome
 * semântico de `icon-map.ts`. Se o símbolo não renderizar, mostra um ponto no lugar
 * (nunca quebra a tela). Ícone sozinho NÃO é botão: use `IconButton`/`Pressable` em volta.
 */
export function Icon({ name, size = 24, color, label }: IconProps) {
  const theme = useTheme();
  const tint = color ?? theme.text;
  const spec = ICONS[name];

  return (
    <View
      accessible={label != null}
      accessibilityLabel={label}
      accessibilityRole={label != null ? 'image' : undefined}
      importantForAccessibility={label != null ? 'yes' : 'no-hide-descendants'}
      style={{ width: size, height: size }}
    >
      <SymbolView
        name={spec}
        size={size}
        tintColor={tint}
        fallback={<IconFallback size={size} color={tint} />}
      />
    </View>
  );
}

function IconFallback({ size, color }: { size: number; color: string }) {
  return (
    <Text
      style={{
        width: size,
        height: size,
        color,
        fontSize: size * 0.6,
        lineHeight: size,
        textAlign: 'center',
        includeFontPadding: Platform.OS === 'android' ? false : undefined,
      }}
    >
      •
    </Text>
  );
}

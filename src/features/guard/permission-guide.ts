// Guia das permissões por aparelho: o que cada uma faz e onde tocar, com os
// nomes dos menus do fabricante. Função pura (sem React nem módulo nativo):
// quem chama passa o fabricante e o nível da API.
import type { PermissionKind } from 'focus-guard';

/** Famílias de Android com menus diferentes o bastante pra mudar o passo a passo. */
export type DeviceFamily = 'samsung' | 'xiaomi' | 'motorola' | 'stock';

export interface DeviceRef {
  manufacturer: string;
  /** Nível da API do Android (33 = Android 13, 36 = Android 16). */
  sdk: number;
}

export interface PermissionGuide {
  title: string;
  /** Uma frase: por que o Dívida precisa disto. */
  why: string;
  /** O que fazer na tela que o botão abre, em ordem (sempre 3). */
  steps: string[];
  /** Caminho dos menus até o item do Dívida (vira a ilustração do guia). */
  trail: string[];
  /** O botão "abrir" cai direto na tela do Dívida? Falso: cai numa lista geral. */
  opensExact: boolean;
  /** Aviso extra deste aparelho (ex.: configuração restrita, bateria da Samsung). */
  tip?: string;
}

/** Android 13: a partir dele, app instalado fora da loja tem "configurações restritas". */
const RESTRICTED_SETTINGS_SDK = 33;

export function deviceFamily(manufacturer: string): DeviceFamily {
  const m = manufacturer.trim().toLowerCase();
  if (m.includes('samsung')) return 'samsung';
  if (m.includes('xiaomi') || m.includes('redmi') || m.includes('poco')) return 'xiaomi';
  if (m.includes('motorola') || m.includes('lenovo')) return 'motorola';
  return 'stock';
}

/** "Android 16" a partir da API (só as versões que o app suporta de fato). */
export function androidVersionName(sdk: number): string {
  const names: Record<number, string> = {
    29: '10',
    30: '11',
    31: '12',
    32: '12L',
    33: '13',
    34: '14',
    35: '15',
    36: '16',
  };
  return `Android ${names[sdk] ?? (sdk > 36 ? `${sdk - 20}` : `API ${sdk}`)}`;
}

/** Nome do aparelho pra mostrar: "Samsung, Android 16". */
export function describeDevice(device: DeviceRef): string {
  const family = deviceFamily(device.manufacturer);
  const brand =
    family === 'stock'
      ? device.manufacturer.trim() || 'Android'
      : family.charAt(0).toUpperCase() + family.slice(1);
  return `${brand}, ${androidVersionName(device.sdk)}`;
}

const WHY: Record<PermissionKind, string> = {
  usageAccess:
    'Deixa o Dívida saber qual app está aberto, pra bloquear os apps da sua lista na hora certa.',
  overlay: 'Permite mostrar a tela de bloqueio por cima do app bloqueado.',
  batteryOptimization:
    'Impede que o Android desligue o serviço de bloqueio em segundo plano pra economizar bateria.',
  notifications:
    'Mostra a notificação fixa do serviço, avisa se o bloqueio desligar e lembra antes de uma tarefa vencer.',
  accessibility:
    'Lê a tela do Instagram e do YouTube pra bloquear só Reels e Shorts, deixando o feed e o direct livres.',
};

const TITLE: Record<PermissionKind, string> = {
  usageAccess: 'Acesso ao uso',
  overlay: 'Sobrepor a outros apps',
  batteryOptimization: 'Bateria sem restrição',
  notifications: 'Notificações',
  accessibility: 'Acessibilidade',
};

/** Passos (sempre 3) e o caminho dos menus, que vira a ilustração. */
interface Route {
  steps: string[];
  /** Menus em ordem, do primeiro toque até o item do Dívida. */
  trail: string[];
}

const APP = 'Dívida';

function usageAccessRoute(family: DeviceFamily): Route {
  switch (family) {
    case 'samsung':
      return {
        trail: ['Configurações', 'Apps', 'Acesso especial', 'Acesso aos dados de uso', APP],
        steps: [
          'Na lista "Acesso aos dados de uso", toque em Dívida.',
          'Ligue "Permitir acesso aos dados de uso".',
          'Volte pro Dívida com o botão voltar.',
        ],
      };
    case 'xiaomi':
      return {
        trail: ['Configurações', 'Privacidade', 'Acesso ao uso', APP],
        steps: [
          'Na lista "Apps com acesso ao uso", toque em Dívida.',
          'Ligue "Permitir rastreamento de uso".',
          'Volte pro Dívida.',
        ],
      };
    case 'motorola':
      return {
        trail: ['Configurações', 'Apps', 'Acesso especial a apps', 'Acesso ao uso', APP],
        steps: [
          'Na lista de apps, toque em Dívida.',
          'Ligue "Permitir acesso ao uso".',
          'Volte pro Dívida.',
        ],
      };
    default:
      return {
        trail: ['Configurações', 'Apps', 'Acesso especial', 'Acesso ao uso', APP],
        steps: [
          'Na lista "Acesso ao uso", toque em Dívida.',
          'Ligue "Permitir acesso ao uso".',
          'Volte pro Dívida.',
        ],
      };
  }
}

function overlayRoute(family: DeviceFamily): Route {
  switch (family) {
    case 'samsung':
      return {
        trail: ['Configurações', 'Apps', 'Acesso especial', 'Aparecer na parte superior', APP],
        steps: [
          'Na tela "Aparecer na parte superior", ligue a chave do Dívida.',
          'Se abrir a lista de apps, procure Dívida e ligue a chave ao lado.',
          'Volte pro Dívida.',
        ],
      };
    case 'xiaomi':
      return {
        trail: ['Configurações', 'Apps', 'Permissões', 'Exibir sobre outros apps', APP],
        steps: [
          'Em "Exibir sobre outros apps", ligue a chave do Dívida.',
          'Na Xiaomi, confira também Permissões > Outras permissões > "Exibir janelas pop-up em segundo plano".',
          'Volte pro Dívida.',
        ],
      };
    case 'motorola':
      return {
        trail: ['Configurações', 'Apps', 'Acesso especial a apps', 'Exibir sobre outros apps', APP],
        steps: [
          'Na lista "Exibir sobre outros apps", toque em Dívida.',
          'Ligue "Permitir exibição sobre outros apps".',
          'Volte pro Dívida.',
        ],
      };
    default:
      return {
        trail: ['Configurações', 'Apps', 'Acesso especial', 'Sobrepor a outros apps', APP],
        steps: [
          'Na tela "Sobrepor a outros apps" (ou "Mostrar sobre outros apps"), ligue a chave do Dívida.',
          'Se pedir confirmação, toque em "Permitir".',
          'Volte pro Dívida.',
        ],
      };
  }
}

function batteryRoute(family: DeviceFamily): Route {
  switch (family) {
    case 'samsung':
      return {
        trail: ['Configurações', 'Apps', APP, 'Bateria', 'Sem restrições'],
        steps: [
          'Na janela que abrir, toque em "Permitir".',
          'Se abrir a página do app: Bateria > "Sem restrições".',
          'Volte pro Dívida.',
        ],
      };
    case 'xiaomi':
      return {
        trail: ['Configurações', 'Apps', APP, 'Economia de bateria', 'Sem restrições'],
        steps: [
          'Na janela que abrir, toque em "Permitir".',
          'Depois, na página do app: Economia de bateria > "Sem restrições".',
          'Volte pro Dívida.',
        ],
      };
    default:
      return {
        trail: ['Configurações', 'Apps', APP, 'Bateria', 'Sem restrição'],
        steps: [
          'Na janela que abrir, toque em "Permitir".',
          'Se abrir a página do app: Bateria > "Sem restrição" (ou "Não otimizar").',
          'Volte pro Dívida.',
        ],
      };
  }
}

function batteryTip(family: DeviceFamily): string | undefined {
  switch (family) {
    case 'samsung':
      return 'No Samsung, confira também Configurações > Bateria > Limites de uso em segundo plano: o Dívida não pode estar em "Apps em suspensão" nem em "Apps em suspensão profunda".';
    case 'xiaomi':
      return 'Na Xiaomi, ligue também a "Inicialização automática" do Dívida (Configurações > Apps > Gerenciar apps > Dívida).';
    default:
      return undefined;
  }
}

function notificationRoute(): Route {
  return {
    trail: ['Configurações', 'Apps', APP, 'Notificações'],
    steps: [
      'Na tela do Dívida, ligue "Permitir notificações".',
      'Se houver categorias, deixe as do Dívida ligadas.',
      'Volte pro Dívida.',
    ],
  };
}

function accessibilityRoute(family: DeviceFamily, sdk: number): Route {
  switch (family) {
    case 'samsung':
      return {
        trail: ['Configurações', 'Acessibilidade', 'Apps instalados', APP],
        steps: [
          'Em Acessibilidade, toque em "Apps instalados".',
          'Toque em Dívida, ligue a chave e confirme em "Permitir".',
          'Volte pro Dívida.',
        ],
      };
    case 'xiaomi':
      return {
        trail: ['Configurações', 'Acessibilidade', 'Apps baixados', APP],
        steps: [
          'Em Acessibilidade, toque em "Apps baixados" (ou "Serviços instalados").',
          'Toque em Dívida e ligue a chave.',
          'Confirme em "Permitir" e volte pro Dívida.',
        ],
      };
    case 'motorola': {
      // Do Android 14 em diante a Motorola mostra "Apps baixados"; antes, "Serviços baixados".
      const list = sdk === 0 || sdk >= 34 ? 'Apps baixados' : 'Serviços baixados';
      return {
        trail: ['Configurações', 'Acessibilidade', list, APP],
        steps: [
          `Em Acessibilidade, toque em "${list}".`,
          'Toque em Dívida e ligue "Usar Dívida".',
          'Confirme em "Permitir" e volte pro Dívida.',
        ],
      };
    }
    default:
      return {
        trail: ['Configurações', 'Acessibilidade', 'Apps baixados', APP],
        steps: [
          'Em Acessibilidade, toque em "Apps baixados" (ou "Apps instalados").',
          'Toque em Dívida e ligue "Usar Dívida".',
          'Confirme em "Permitir" e volte pro Dívida.',
        ],
      };
  }
}

function accessibilityTip(family: DeviceFamily, sdk: number): string | undefined {
  if (sdk < RESTRICTED_SETTINGS_SDK) return undefined;
  const menu =
    family === 'samsung' ? 'Configurações > Aplicativos > Dívida' : 'Configurações > Apps > Dívida';
  return `Se a chave estiver cinza ou aparecer "Configuração restrita": abra ${menu}, toque nos três pontinhos no canto de cima e escolha "Permitir configurações restritas". Depois volte aqui e tente de novo. Isso acontece com apps instalados fora da Play Store.`;
}

/** O botão abre a tela exata do Dívida? Acessibilidade só abre a lista geral. */
const OPENS_EXACT: Record<PermissionKind, boolean> = {
  usageAccess: true,
  overlay: true,
  batteryOptimization: true,
  notifications: true,
  accessibility: false,
};

/** Guia de uma permissão pra este aparelho. */
export function permissionGuide(kind: PermissionKind, device: DeviceRef): PermissionGuide {
  const family = deviceFamily(device.manufacturer);
  let route: Route;
  let tip: string | undefined;
  switch (kind) {
    case 'usageAccess':
      route = usageAccessRoute(family);
      break;
    case 'overlay':
      route = overlayRoute(family);
      break;
    case 'batteryOptimization':
      route = batteryRoute(family);
      tip = batteryTip(family);
      break;
    case 'notifications':
      route = notificationRoute();
      break;
    case 'accessibility':
      route = accessibilityRoute(family, device.sdk);
      tip = accessibilityTip(family, device.sdk);
      break;
  }
  return {
    title: TITLE[kind],
    why: WHY[kind],
    steps: route.steps,
    trail: route.trail,
    opensExact: OPENS_EXACT[kind],
    ...(tip ? { tip } : {}),
  };
}

/** Aparelho desconhecido (módulo nativo ausente): passos genéricos, sem dicas por versão. */
export const UNKNOWN_DEVICE: DeviceRef = { manufacturer: '', sdk: 0 };

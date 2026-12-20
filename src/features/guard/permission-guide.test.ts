import type { PermissionKind } from 'focus-guard';

import {
  androidVersionName,
  describeDevice,
  deviceFamily,
  permissionGuide,
  UNKNOWN_DEVICE,
} from './permission-guide';

const M35 = { manufacturer: 'samsung', sdk: 36 };
const MOTO = { manufacturer: 'motorola', sdk: 34 };
const OLD = { manufacturer: 'Google', sdk: 31 };

const KINDS: PermissionKind[] = [
  'usageAccess',
  'overlay',
  'batteryOptimization',
  'notifications',
  'accessibility',
];

describe('deviceFamily', () => {
  it('reconhece as marcas com menus próprios, sem ligar pra maiúsculas', () => {
    expect(deviceFamily('samsung')).toBe('samsung');
    expect(deviceFamily(' Samsung ')).toBe('samsung');
    expect(deviceFamily('Xiaomi')).toBe('xiaomi');
    expect(deviceFamily('Redmi')).toBe('xiaomi');
    expect(deviceFamily('POCO')).toBe('xiaomi');
    expect(deviceFamily('motorola')).toBe('motorola');
    expect(deviceFamily('Google')).toBe('stock');
    expect(deviceFamily('')).toBe('stock');
  });
});

describe('androidVersionName e describeDevice', () => {
  it('traduz a API pra versão do Android', () => {
    expect(androidVersionName(36)).toBe('Android 16');
    expect(androidVersionName(33)).toBe('Android 13');
    expect(androidVersionName(32)).toBe('Android 12L');
    expect(androidVersionName(37)).toBe('Android 17');
    expect(androidVersionName(20)).toBe('Android API 20');
  });

  it('mostra marca e versão', () => {
    expect(describeDevice(M35)).toBe('Samsung, Android 16');
    expect(describeDevice(MOTO)).toBe('Motorola, Android 14');
    expect(describeDevice(OLD)).toBe('Google, Android 12');
    expect(describeDevice({ manufacturer: '', sdk: 34 })).toBe('Android, Android 14');
  });
});

describe('permissionGuide', () => {
  it('todo guia tem título, motivo, 3 passos e o caminho dos menus, em qualquer aparelho', () => {
    for (const device of [M35, MOTO, OLD, UNKNOWN_DEVICE, { manufacturer: 'xiaomi', sdk: 34 }]) {
      for (const kind of KINDS) {
        const guide = permissionGuide(kind, device);
        expect(guide.title.length).toBeGreaterThan(0);
        expect(guide.why.length).toBeGreaterThan(0);
        expect(guide.steps).toHaveLength(3);
        expect(guide.trail.length).toBeGreaterThanOrEqual(3);
        expect(guide.trail[guide.trail.length - 1]).toMatch(/Dívida|Sem restri|Notificações/);
      }
    }
  });

  it('só a acessibilidade não abre a tela exata do Android', () => {
    for (const kind of KINDS) {
      expect(permissionGuide(kind, M35).opensExact).toBe(kind !== 'accessibility');
    }
  });

  it('usa os nomes dos menus da Motorola', () => {
    expect(permissionGuide('accessibility', MOTO).steps[0]).toContain('Apps baixados');
    expect(permissionGuide('accessibility', { manufacturer: 'motorola', sdk: 32 }).trail).toContain(
      'Serviços baixados',
    );
    expect(permissionGuide('usageAccess', MOTO).trail).toContain('Acesso especial a apps');
    expect(permissionGuide('overlay', MOTO).trail).toContain('Exibir sobre outros apps');
  });

  it('usa os nomes dos menus da Samsung', () => {
    expect(permissionGuide('overlay', M35).steps[0]).toContain('Aparecer na parte superior');
    expect(permissionGuide('accessibility', M35).steps[0]).toContain('Apps instalados');
    expect(permissionGuide('usageAccess', M35).steps[0]).toContain('Acesso aos dados de uso');
  });

  it('dá a dica da bateria só onde o fabricante mata o serviço', () => {
    expect(permissionGuide('batteryOptimization', M35).tip).toContain('suspensão');
    expect(
      permissionGuide('batteryOptimization', { manufacturer: 'xiaomi', sdk: 34 }).tip,
    ).toContain('Inicialização automática');
    expect(permissionGuide('batteryOptimization', MOTO).tip).toBeUndefined();
  });

  it('avisa da configuração restrita na acessibilidade a partir do Android 13', () => {
    expect(permissionGuide('accessibility', M35).tip).toContain('Permitir configurações restritas');
    expect(permissionGuide('accessibility', M35).tip).toContain('Aplicativos');
    expect(permissionGuide('accessibility', MOTO).tip).toContain('Apps > Dívida');
    expect(permissionGuide('accessibility', OLD).tip).toBeUndefined();
    expect(permissionGuide('accessibility', UNKNOWN_DEVICE).tip).toBeUndefined();
  });

  it('não põe dica nas permissões que não precisam', () => {
    expect(permissionGuide('notifications', M35)).not.toHaveProperty('tip');
    expect(permissionGuide('usageAccess', M35)).not.toHaveProperty('tip');
  });
});

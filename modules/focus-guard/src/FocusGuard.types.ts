export type DeviceInfo = {
  manufacturer: string;
  model: string;
  /** Nível da API do Android (36 = Android 16). */
  sdk: number;
  release: string;
};

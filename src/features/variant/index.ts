// Variante deste build (pessoal ou loja), lida do extra do app.config.js.
import Constants from 'expo-constants';

import { parseVariant, VARIANT_FEATURES, type AppVariant, type VariantFeatures } from './config';

export { parseVariant, VARIANT_FEATURES, type AppVariant, type VariantFeatures } from './config';

export const appVariant: AppVariant = parseVariant(Constants.expoConfig?.extra?.variant);

export const variantFeatures: VariantFeatures = VARIANT_FEATURES[appVariant];

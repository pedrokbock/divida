// API do "Apagar todos os meus dados" (tela em src/app/apagar-dados.tsx).
// A espera depende da variante: na hora na loja, 24h na pessoal.
import { variantFeatures } from '@/features/variant';

import { deviceWipePorts } from './platform';
import { createDataWipe } from './wipe';

export {
  CONFIRMATION_WORD,
  isConfirmationValid,
  type WipeReport,
  type WipeStatus,
  type WipeStep,
} from './wipe';

export const dataWipe = createDataWipe(deviceWipePorts, variantFeatures.dataWipeDelayMs);

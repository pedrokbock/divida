import { NativeModule, requireNativeModule } from 'expo';

import type { DeviceInfo } from './FocusGuard.types';

declare class FocusGuardModule extends NativeModule<{}> {
  getDeviceInfo(): DeviceInfo;
}

export default requireNativeModule<FocusGuardModule>('FocusGuard');

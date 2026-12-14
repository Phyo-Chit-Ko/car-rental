import { config } from '@gluestack-ui/config';
import { GluestackUIProvider as Provider } from '@gluestack-ui/themed';
import type { PropsWithChildren } from 'react';

type Props = PropsWithChildren<{ mode?: 'light' | 'dark' }>;

export function GluestackUIProvider({ children, mode = 'light' }: Props) {
  return (
    <Provider config={config} colorMode={mode}>
      {children}
    </Provider>
  );
}

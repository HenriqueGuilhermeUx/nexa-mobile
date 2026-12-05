import { Stack } from 'expo-router';

import { colors } from '@/theme';
import { ServicePushInvite } from '@/components/ServicePushInvite';

export default function AuthenticatedLayout() {
  return (
    <>
    <ServicePushInvite />
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="new-order" options={{ title: 'Adicionar com Pix' }} />
      <Stack.Screen name="external-wallets" options={{ title: 'Carteiras externas' }} />
      <Stack.Screen name="activity" options={{ title: 'Histórico' }} />
      <Stack.Screen name="rewards" options={{ title: 'Rewards' }} />
      <Stack.Screen name="aave-info" options={{ title: 'Nexa Rewards' }} />
      <Stack.Screen name="pay" options={{ title: 'Pagar conta' }} />
    </Stack>
    </>
  );
}

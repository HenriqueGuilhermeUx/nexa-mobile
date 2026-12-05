import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { ensureNexaNotificationPermission } from '@/lib/nexaNotifications';
import { registerNexaCentralServicePush } from '@/lib/nexaCentralPush';

const INVITE_KEY = 'nexa.servicePushInvite.v1';
const ASK_AGAIN_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const FIRST_ASK_DELAY_MS = 4000;

type InviteState = { state: 'accepted' | 'declined'; at: number };

async function readState(): Promise<InviteState | null> {
  try {
    const raw = await SecureStore.getItemAsync(INVITE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.state === 'accepted' || parsed?.state === 'declined') return parsed;
  } catch {
    // Estado ilegível: tratamos como nunca perguntado.
  }
  return null;
}

async function writeState(state: InviteState['state']) {
  try {
    await SecureStore.setItemAsync(INVITE_KEY, JSON.stringify({ state, at: Date.now() }));
  } catch {
    // Sem persistência, o convite pode reaparecer depois; nunca bloqueia o app.
  }
}

async function enableServiceAlerts() {
  const permission = await ensureNexaNotificationPermission();
  if (!permission.granted) {
    await writeState('declined');
    return;
  }
  const result = await registerNexaCentralServicePush();
  await writeState(result.registered ? 'accepted' : 'declined');
}

/**
 * Convite explícito, dentro do app, para avisos de serviço (verificação,
 * carteira, Pix). Aparece para quem está logado, uma vez; se a pessoa
 * recusar, só volta a perguntar depois de 7 dias. O registro do aparelho só
 * acontece depois do "Ativar" — nunca em silêncio — e não inclui propaganda.
 */
export function ServicePushInvite() {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const saved = await readState();
        if (cancelled) return;
        if (saved?.state === 'accepted') return;
        if (saved?.state === 'declined' && Date.now() - saved.at < ASK_AGAIN_AFTER_MS) return;

        Alert.alert(
          'Quer receber avisos da Nexa?',
          'Avisamos quando seu Pix cair e quando sua conta precisar de algo, como verificação ou carteira. Sem propaganda, e você pode desligar quando quiser na Central Nexa.',
          [
            { text: 'Agora não', style: 'cancel', onPress: () => void writeState('declined') },
            { text: 'Ativar avisos', onPress: () => void enableServiceAlerts().catch(() => writeState('declined')) },
          ],
          { cancelable: true, onDismiss: () => void writeState('declined') },
        );
      } catch {
        // O convite é opcional; qualquer falha é silenciosa.
      }
    }, FIRST_ASK_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return null;
}

import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { config } from '@/config';
import { colors, spacing } from '@/theme';

/**
 * Banner global de conexão (30/12/2026), sem dependência nova: um ping
 * leve na API ao abrir e ao voltar para o app. Qualquer resposta HTTP =
 * online; falha/timeout = banner. Saldo que não atualizou nunca deve
 * parecer saldo zero — as telas mostram "não atualizado" (TwoPocketsCard).
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function ping() {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        await fetch(config.apiUrl, { method: 'GET', signal: controller.signal });
        if (!cancelled) setOffline(false);
      } catch {
        if (!cancelled) setOffline(true);
      } finally {
        clearTimeout(timer);
      }
    }
    void ping();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void ping();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  if (!offline) return null;
  return (
    <View
      accessibilityLiveRegion="assertive"
      accessibilityLabel="Sem conexão. Seus saldos podem estar desatualizados."
      style={styles.banner}
    >
      <Text style={styles.text}>
        Sem conexão agora. Saldos e status podem estar desatualizados —
        nada foi perdido; tente de novo quando a internet voltar.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  text: { color: colors.danger, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});

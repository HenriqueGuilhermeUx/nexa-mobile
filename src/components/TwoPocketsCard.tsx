import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';
import { formatBrl, interfaceLine } from '@/lib/nexaPricing';
import { Phase2QaLauncher } from '@/components/phase2/Phase2QaLauncher';

/**
 * Home dois bolsos: "Conta em reais" + "Cofre em dólar digital".
 * Estado honesto: o bolso em reais está em preparação (abertura em ondas,
 * lista de espera) — nunca mostramos saldo inventado nem "0,00" carregando.
 * Se já existir saldo legado em reais, ele aparece como saldo real.
 */
export function TwoPocketsCard({
  brlBalance,
  usdcBalance,
  loading = false,
  stale = false,
}: {
  brlBalance?: number | null;
  usdcBalance?: number | null;
  loading?: boolean;
  /** Leitura falhou: mostrar "não atualizado", nunca saldo 0 falso. */
  stale?: boolean;
}) {
  const hasBrl = typeof brlBalance === 'number' && brlBalance > 0;
  const usdcLabel = loading || stale
    ? '—'
    : `US$ ${Number(usdcBalance || 0).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

  return (
    <View
      style={styles.wrap}
      accessibilityLabel="Seus dois bolsos: Conta em reais e Cofre em dólar digital"
    >
      <View style={styles.pocket}>
        <Text style={styles.pocketKicker}>CONTA EM REAIS</Text>
        {loading || stale ? (
          <Text style={styles.pocketAmount}>—</Text>
        ) : hasBrl ? (
          <Text style={styles.pocketAmount}>{formatBrl(brlBalance as number)}</Text>
        ) : (
          <Text style={styles.pocketAmountSmall}>Em preparação</Text>
        )}
        <Text style={styles.pocketHint}>
          {hasBrl
            ? 'Para gastar no dia a dia.'
            : 'Para gastar no dia a dia. Abre em ondas, para quem estiver na lista de espera e concluir a verificação de identidade — sem data prometida e sem depósito agora.'}
        </Text>
      </View>

      <View style={[styles.pocket, styles.pocketVault]}>
        <Text style={styles.pocketKicker}>COFRE EM DÓLAR DIGITAL</Text>
        <Text style={styles.pocketAmount}>{usdcLabel}</Text>
        <Text style={styles.pocketHint}>
          {stale
            ? 'Saldo não atualizado agora — não é zero, é a leitura que falhou. Puxe para atualizar.'
            : 'USDC guardado por você. A Nexa não move esse dinheiro sem você.'}
        </Text>
      </View>

      <Text style={styles.priceLine}>
        Converter entre os bolsos custa 3,99% (Premium: 2,99%), mínimo de
        R$ 150. O preço completo aparece antes de confirmar.
      </Text>
      <Text style={styles.priceLine}>{interfaceLine()}</Text>
      <Phase2QaLauncher />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, marginBottom: spacing.md },
  pocket: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 44,
  },
  pocketVault: { borderColor: colors.borderStrong },
  pocketKicker: {
    color: colors.cyan,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  pocketAmount: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    marginTop: spacing.sm,
  },
  pocketAmountSmall: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
    marginTop: spacing.sm,
  },
  pocketHint: { color: colors.muted, lineHeight: 20, marginTop: spacing.sm },
  priceLine: { color: colors.muted, lineHeight: 20, fontSize: 13 },
});

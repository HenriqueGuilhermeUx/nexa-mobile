import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Badge, Screen } from '@/components/ui';
import { config } from '@/config';
import { colors, spacing } from '@/theme';
import { phase2QaEnabled, PHASE2_QA_CAPABILITIES, PHASE2_QA_CATALOG, type Phase2Section } from '@/lib/phase2Qa';
import { Phase2ProductsPreview } from './Phase2ProductsPreview';

const sections: ReadonlyArray<{ id: Phase2Section; title: string; detail: string }> = [
  { id: 'giftCards', title: 'Loja', detail: 'Gift cards e mercearia' },
  { id: 'earn', title: 'Rewards', detail: 'Rendimento em USDC' },
];

/**
 * Mounted only on the authenticated wallet-first home. No new Expo route,
 * backend requests, purchases, vault actions, KYC, card numbers or secrets.
 * The deferred card is omitted from the launcher. Changing sections resets only local QA.
 * Both a dev build and an explicit opt-in are required, with execution OFF.
 */
export function Phase2QaLauncher() {
  const [section, setSection] = useState<Phase2Section | null>(null);
  const [showDemo, setShowDemo] = useState(true);
  if (!phase2QaEnabled({
    development: __DEV__,
    optIn: process.env.EXPO_PUBLIC_NEXA_PHASE2_QA,
    financialExecution: config.financialExecutionEnabled,
  })) return null;

  const close = () => { setSection(null); setShowDemo(true); };
  return (
    <View style={styles.wrap}>
      <Badge tone="warning">Prévia interna · QA</Badge>
      <Text style={styles.title}>Serviços Nexa</Text>
      <View style={styles.grid}>
        {sections.map(item => (
          <Pressable key={item.id}
            accessibilityRole="button"
            accessibilityLabel={'Prévia interna de ' + item.title}
            onPress={() => { setSection(item.id); setShowDemo(true); }}
            style={styles.tile}>
            <Text style={styles.label}>{item.title}</Text>
            <Text style={styles.detail}>{item.detail}</Text>
          </Pressable>
        ))}
      </View>
      <Modal visible={section !== null} animationType="slide" onRequestClose={close}>
        <Screen>
          <ActionButton label="Fechar prévia" variant="secondary" onPress={close} />
          <Badge tone="warning">Demonstração · sem operações reais</Badge>
          <Text style={styles.detail}>Fechar ou trocar seção reinicia somente a simulação local.</Text>
          <View style={styles.tabs}>
            {sections.map(item => (
              <Pressable key={item.id} accessibilityRole="button"
                accessibilityState={{ selected: section === item.id }}
                accessibilityLabel={'Exibir prévia de ' + item.title}
                onPress={() => setSection(item.id)}
                style={[styles.tab, section === item.id && styles.selected]}>
                <Text style={styles.label}>{item.title}</Text>
              </Pressable>
            ))}
          </View>
          {section === 'giftCards' ? (
            <ActionButton label={showDemo ? 'Testar catálogo indisponível' : 'Mostrar catálogo fictício'}
              onPress={() => setShowDemo(value => !value)} variant="secondary" />
          ) : null}
          {section !== null ? (
            <Phase2ProductsPreview key={section + ':' + String(showDemo)}
              section={section} illustrative={true}
              capabilities={showDemo ? PHASE2_QA_CAPABILITIES : null}
              catalog={showDemo ? PHASE2_QA_CATALOG : []} />
          ) : null}
        </Screen>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, marginTop: spacing.md },
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexGrow: 1, flexBasis: 105, minHeight: 76, padding: spacing.sm, borderRadius: 12,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.panel },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  detail: { fontSize: 12, lineHeight: 16, color: colors.muted, marginTop: 4 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tab: { minHeight: 48, paddingHorizontal: spacing.sm, justifyContent: 'center',
    borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  selected: { borderColor: colors.cyan, backgroundColor: colors.panel },
});

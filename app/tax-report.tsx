import { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ActionButton, Badge, Card, Eyebrow, Paragraph, Screen, Title } from '@/components/ui';
import { CryptoTaxReport, nexaApi } from '@/lib/api';
import { loadNexaSession } from '@/lib/session';
import { ensureNexaNotificationPermission, scheduleNexaReminder } from '@/lib/nexaNotifications';
import { colors, radius, spacing } from '@/theme';

const REMINDER_KEY = 'nexa_darf_reminders_v1';
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function brl(value: unknown) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function qty(value: unknown) {
  return Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 8 });
}

function monthLabel(key: string) {
  return `${MONTHS[Number(key.slice(5, 7)) - 1]}/${key.slice(0, 4)}`;
}

function dateLabel(iso?: string | null) {
  return iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR') : '';
}

function summaryText(report: CryptoTaxReport) {
  const lines = [
    `Nexa · criptoativos · ano ${report.year}`,
    `Total vendido: ${brl(report.totals.alienationsBrl)}`,
    `Ganho isento: ${brl(report.totals.exemptGainBrl)}`,
    `Ganho tributável: ${brl(report.totals.taxableGainBrl)} · imposto ${brl(report.totals.taxBrl)}`,
    '',
    'Mês a mês:',
    ...report.months.map((m) =>
      `${monthLabel(m.month)}: vendido ${brl(m.alienationsBrl)}, ganho ${brl(m.gainsBrl + m.lossesBrl)}, ${m.exempt ? 'isento' : `DARF ${brl(m.taxBrl)} (código ${m.darfCode}, até ${dateLabel(m.darfDueDate)})`}`),
    '',
    `Bens e Direitos em 31/12/${report.year}:`,
    ...report.closingHoldings.map((h) => `Grupo ${h.irpfGroup}, código ${h.irpfCode}: ${h.discriminacao} Custo: ${brl(h.costBrl)}.`),
  ];
  return lines.join('\n');
}

export default function TaxReportScreen() {
  const params = useLocalSearchParams<{ year?: string }>();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(Number(params.year) || currentYear);
  const [report, setReport] = useState<CryptoTaxReport | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const session = await loadNexaSession();
      if (!session?.accessToken) throw new Error('Entre na sua conta para ver o relatório.');
      setReport(await nexaApi.getCryptoTaxReport(session.accessToken, year));
    } catch (err: any) {
      setReport(null);
      setError(err?.message || 'Não foi possível gerar o relatório agora.');
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => { void load(); }, [load]);

  const [reminders, setReminders] = useState<Record<string, boolean>>({});

  useEffect(() => {
    AsyncStorage.getItem(REMINDER_KEY).then((raw) => setReminders(raw ? JSON.parse(raw) : {})).catch(() => undefined);
  }, []);

  async function remindDarf(month: string, due: string, amount: number, code: string | null) {
    const permission = await ensureNexaNotificationPermission();
    if (!permission.granted) {
      setError('Ative as notificações da Nexa nas configurações do celular para receber o lembrete.');
      return;
    }
    const dueDate = new Date(`${due}T10:00:00`);
    const at = new Date(dueDate.getTime() - 3 * 86_400_000);
    const when = at.getTime() > Date.now() + 60_000 ? at : new Date(Date.now() + 60 * 60_000);
    await scheduleNexaReminder({
      title: 'DARF de cripto vence em breve',
      body: `Imposto de ${brl(amount)} sobre as vendas de ${monthLabel(month)}, código ${code}, até ${dateLabel(due)}.`,
      at: when,
      data: { type: 'darf_reminder', route: '/tax-report', month },
    });
    const next = { ...reminders, [month]: true };
    setReminders(next);
    await AsyncStorage.setItem(REMINDER_KEY, JSON.stringify(next));
  }

  async function copy(text: string, key: string) {
    await Clipboard.setStringAsync(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  }

  const years = [currentYear, currentYear - 1, currentYear - 2];
  const taxable = report?.months.filter((m) => m.taxBrl > 0) || [];

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading && !!report} onRefresh={load} tintColor={colors.cyan} />}>
      <Eyebrow>IMPOSTO DE RENDA</Eyebrow>
      <Title>Seus criptoativos no IR.</Title>
      <Paragraph>
        A Nexa calcula o custo médio, o ganho de cada mês e o que vai na sua declaração, com base nas operações feitas aqui.
      </Paragraph>

      <Card>
        <Text style={styles.title}>Seu limite de R$ 10 mil (WBTC/WETH/PAXG/Earn)</Text>
        <Text style={styles.text}>
          Limite atual: R$ 10.000 somados, contando a exposição e o acumulado
          bruto do mês (vender reduz a exposição, mas não devolve espaço no
          mês). O limite só sobe com imposto de renda apresentado e
          analisado pela Nexa.
        </Text>
        <Text style={styles.text}>
          Estado do seu IR: ainda não apresentado nesta conta. Quando a
          apresentação abrir, você envia pelo canal seguro indicado aqui e
          acompanha: apresentado → em análise → analisado/recusado. Nunca
          envie documento de IR por e-mail comum ou WhatsApp.
        </Text>
        <ActionButton
          label="Apresentar IR — abre no gate"
          variant="secondary"
          onPress={() =>
            setError(
              'A apresentação do IR abre junto com WBTC/WETH/Earn, no gate de abertura. Nada foi enviado agora.',
            )
          }
        />
        {report ? (
          <ActionButton
            label="Exportar informe em CSV"
            variant="secondary"
            onPress={() => {
              const csv = [
                'mes;vendido_brl;ganho_brl;isento;darf_brl;codigo_darf;vencimento',
                ...report.months.map((m) =>
                  [
                    m.month,
                    m.alienationsBrl.toFixed(2).replace('.', ','),
                    (m.gainsBrl + m.lossesBrl).toFixed(2).replace('.', ','),
                    m.exempt ? 'sim' : 'nao',
                    m.taxBrl.toFixed(2).replace('.', ','),
                    m.darfCode || '',
                    m.darfDueDate || '',
                  ].join(';'),
                ),
              ].join('\n');
              void Share.share({ title: `Nexa IR ${report.year} (CSV)`, message: csv });
            }}
          />
        ) : null}
      </Card>

      <View style={styles.years}>
        {years.map((y) => (
          <Pressable
            key={y}
            accessibilityRole="button"
            accessibilityLabel={`Ano ${y}`}
            accessibilityState={{ selected: y === year }}
            onPress={() => setYear(y)}
            style={[styles.yearChip, y === year && styles.yearChipActive]}
          >
            <Text style={[styles.yearText, y === year && styles.yearTextActive]}>{y}</Text>
          </Pressable>
        ))}
      </View>

      {loading && !report ? <ActivityIndicator color={colors.cyan} style={{ marginVertical: spacing.xl }} /> : null}

      {error ? (
        <Card>
          <Text style={styles.text}>{error}</Text>
          <ActionButton label="Tentar de novo" variant="secondary" onPress={load} />
        </Card>
      ) : null}

      {report ? (
        <>
          <View style={styles.grid}>
            <Metric label="Vendido no ano" value={brl(report.totals.alienationsBrl)} />
            <Metric label="Ganho isento" value={brl(report.totals.exemptGainBrl)} />
            <Metric label="Ganho tributável" value={brl(report.totals.taxableGainBrl)} />
            <Metric label="Imposto estimado" value={brl(report.totals.taxBrl)} />
          </View>

          {taxable.map((m) => (
            <Card key={m.month} style={styles.warningCard}>
              <Text style={styles.warningTitle}>DARF de {monthLabel(m.month)}</Text>
              <Text style={styles.warningText}>
                Você vendeu {brl(m.alienationsBrl)} no mês, acima do limite de isenção de R$ 35 mil. Imposto de {brl(m.taxBrl)}, código {m.darfCode}, até {dateLabel(m.darfDueDate)}.
              </Text>
              <Text style={styles.hint}>Emita o DARF no programa GCAP ou no Sicalc da Receita.</Text>
              {m.darfDueDate && new Date(`${m.darfDueDate}T23:59:00`).getTime() > Date.now() ? (
                <ActionButton
                  label={reminders[m.month] ? 'Lembrete agendado' : 'Me lembrar 3 dias antes'}
                  variant="secondary"
                  disabled={reminders[m.month]}
                  onPress={() => remindDarf(m.month, m.darfDueDate as string, m.taxBrl, m.darfCode)}
                />
              ) : null}
            </Card>
          ))}

          <Card>
            <Text style={styles.title}>Mês a mês</Text>
            {report.months.length === 0 ? (
              <Text style={styles.text}>Nenhuma venda ou troca de cripto em {report.year}. Não há ganho a apurar.</Text>
            ) : report.months.map((m) => (
              <View key={m.month} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{monthLabel(m.month)}</Text>
                  <Text style={styles.rowSub}>Vendido {brl(m.alienationsBrl)} · ganho {brl(m.gainsBrl + m.lossesBrl)}</Text>
                </View>
                <Badge tone={m.exempt ? 'success' : 'warning'}>{m.exempt ? 'ISENTO' : brl(m.taxBrl)}</Badge>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={styles.title}>Bens e Direitos em 31/12/{report.year}</Text>
            {report.closingHoldings.length === 0 ? (
              <Text style={styles.text}>Sem saldo registrado na Nexa no fim do ano.</Text>
            ) : report.closingHoldings.map((h) => (
              <View key={h.asset} style={styles.holding}>
                <View style={styles.holdingHead}>
                  <Text style={styles.rowTitle}>Grupo {h.irpfGroup} · Código {h.irpfCode}</Text>
                  <Badge tone={h.mustDeclare ? 'warning' : 'info'}>{h.mustDeclare ? 'DECLARAR' : 'OPCIONAL'}</Badge>
                </View>
                <Text style={styles.rowSub}>{h.irpfCodeLabel}</Text>
                <Text style={styles.text}>{qty(h.quantity)} {h.asset} · custo {brl(h.costBrl)}</Text>
                <Text selectable style={styles.discriminacao}>{h.discriminacao}</Text>
                <ActionButton
                  label={copied === h.asset ? 'Copiado' : 'Copiar discriminação'}
                  variant="secondary"
                  onPress={() => copy(h.discriminacao, h.asset)}
                />
              </View>
            ))}
            {report.openingHoldings.length > 0 ? (
              <Text style={styles.hint}>
                Em 31/12/{report.year - 1}: {report.openingHoldings.map((h) => `${qty(h.quantity)} ${h.asset} (${brl(h.costBrl)})`).join(' · ')}
              </Text>
            ) : null}
          </Card>

          {report.pending.length > 0 ? (
            <Card>
              <Text style={styles.title}>Para revisar ({report.pending.length})</Text>
              {report.pending.slice(0, 15).map((p, index) => (
                <Text key={`${p.operationId}-${index}`} style={styles.pending}>• {dateLabel(p.at)} · {p.reason}</Text>
              ))}
            </Card>
          ) : null}

          <ActionButton
            label="Enviar resumo ao contador"
            onPress={() => Share.share({ message: summaryText(report) }).then(() => undefined)}
          />

          <View style={{ marginTop: spacing.md }}>
            {report.notes.map((note) => <Text key={note} style={styles.note}>• {note}</Text>)}
          </View>
        </>
      ) : null}

      <View style={{ marginTop: spacing.lg }}>
        <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  years: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  yearChip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 },
  yearChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  yearText: { color: colors.muted, fontWeight: '700' },
  yearTextActive: { color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  metric: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.panel, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  metricLabel: { color: colors.muted, fontSize: 12 },
  metricValue: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 4 },
  warningCard: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  warningTitle: { color: colors.warning, fontSize: 16, fontWeight: '900', marginBottom: spacing.xs },
  warningText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  title: { color: colors.text, fontSize: 17, fontWeight: '900', marginBottom: spacing.sm },
  text: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  hint: { color: colors.mutedStrong, fontSize: 12, marginTop: spacing.sm, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  rowSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  holding: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: spacing.md, gap: 6 },
  holdingHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  discriminacao: { color: colors.silver, fontSize: 12, lineHeight: 18, backgroundColor: colors.backgroundSecondary, borderRadius: radius.sm, padding: spacing.sm },
  pending: { color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 4 },
  note: { color: colors.mutedStrong, fontSize: 12, lineHeight: 18, marginBottom: 4 },
});

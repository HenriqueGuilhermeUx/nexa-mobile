import { Redirect } from 'expo-router';

// Preserve historical in-app/deep-link route compatibility.
// Nexa now presents optional Privy Earn/Morpho through Rewards;
// the archived protocol research remains in its own backend modules.
export default function LegacyInvestmentsRedirect() {
  return <Redirect href="/rewards-info" />;
}

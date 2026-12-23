import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Contatos de transferência (@username) guardados só no aparelho.
 * Não há tabela nova no backend: recentes + favoritos vivem em AsyncStorage.
 * Favoritos ficam sempre no topo; recentes são os 8 mais recentes.
 */
export interface TransferContact {
  username: string;
  fullName?: string;
  walletAddress?: string;
  favorite: boolean;
  lastUsedAt: string;
}

const STORAGE_KEY = 'nexa_transfer_contacts_v1';
const MAX_RECENTS = 8;

function normalizeUsername(value: string) {
  return value.trim().replace(/^@/, '').toLowerCase();
}

export async function loadTransferContacts(): Promise<TransferContact[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is TransferContact =>
        !!entry && typeof (entry as TransferContact).username === 'string',
    );
  } catch {
    return [];
  }
}

async function saveTransferContacts(contacts: TransferContact[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
}

function sortContacts(contacts: TransferContact[]): TransferContact[] {
  const favorites = contacts.filter((contact) => contact.favorite);
  const recents = contacts
    .filter((contact) => !contact.favorite)
    .sort((a, b) => (a.lastUsedAt < b.lastUsedAt ? 1 : -1))
    .slice(0, MAX_RECENTS);
  return [...favorites, ...recents];
}

export async function recordTransferContact(
  contact: Omit<TransferContact, 'favorite' | 'lastUsedAt'> & {
    favorite?: boolean;
  },
): Promise<TransferContact[]> {
  const username = normalizeUsername(contact.username);
  if (!username) return loadTransferContacts();
  const contacts = await loadTransferContacts();
  const existing = contacts.find((entry) => entry.username === username);
  const updated: TransferContact = {
    username,
    fullName: contact.fullName || existing?.fullName,
    walletAddress: contact.walletAddress || existing?.walletAddress,
    favorite: contact.favorite ?? existing?.favorite ?? false,
    lastUsedAt: new Date().toISOString(),
  };
  const merged = sortContacts([
    updated,
    ...contacts.filter((entry) => entry.username !== username),
  ]);
  await saveTransferContacts(merged);
  return merged;
}

export async function toggleTransferContactFavorite(
  username: string,
): Promise<TransferContact[]> {
  const clean = normalizeUsername(username);
  const contacts = await loadTransferContacts();
  const merged = sortContacts(
    contacts.map((entry) =>
      entry.username === clean ? { ...entry, favorite: !entry.favorite } : entry,
    ),
  );
  await saveTransferContacts(merged);
  return merged;
}

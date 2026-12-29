import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from 'firebase/functions';
import { emulatorHost, getFirebase, useEmulators } from './firebase';
import type { ContactFormData } from './contact';

let functions: Functions | null = null;

export function getContactFunctions(): Functions {
  if (functions) return functions;
  functions = getFunctions(getFirebase().app, 'us-central1');
  if (useEmulators) connectFunctionsEmulator(functions, emulatorHost, 5001);
  return functions;
}

export async function sendContact(data: ContactFormData, website: string): Promise<void> {
  const submitContact = httpsCallable<ContactFormData & { website: string }, { ok: boolean }>(
    getContactFunctions(),
    'submitContact',
    { timeout: 70_000 },
  );
  await submitContact({ ...data, website });
}

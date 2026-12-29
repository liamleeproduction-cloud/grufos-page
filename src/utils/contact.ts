export interface ContactFormData {
  name: string;
  email: string;
  subject: string;
  message: string;
}

// Keep in sync with CONTACT_LIMITS in functions/src/contact.ts.
export const CONTACT_LIMITS = { name: 100, email: 254, subject: 150, message: 5000 } as const;

export const CONTACT_EMAIL_PATTERN = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;

const loadClient = () => import('./contactClient');

/** Starts loading Firebase and App Check before the visitor submits. */
export function prepareContact(): void {
  loadClient()
    .then((client) => client.getContactFunctions())
    .catch(() => {});
}

export async function submitContact(data: ContactFormData, website: string): Promise<void> {
  try {
    const client = await loadClient();
    await client.sendContact(data, website);
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    console.error('Error sending the contact message:', err);
    switch (code) {
      case 'functions/resource-exhausted':
        throw new Error('Has enviado demasiados mensajes. Inténtalo de nuevo más tarde.');
      case 'functions/invalid-argument':
        throw new Error('Revisa los datos del formulario e inténtalo de nuevo.');
      case 'functions/unauthenticated':
        throw new Error('No pudimos verificar tu navegador. Recarga la página e inténtalo de nuevo.');
      default:
        throw new Error('No se pudo enviar tu mensaje. Inténtalo de nuevo en unos minutos.');
    }
  }
}

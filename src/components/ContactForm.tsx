import React, { useEffect, useState } from 'react';
import './ContactForm.scss';
import {
  CONTACT_EMAIL_PATTERN,
  CONTACT_LIMITS,
  prepareContact,
  submitContact,
  type ContactFormData,
} from '../utils/contact';

const EMPTY_FORM: ContactFormData = {
  name: '',
  email: '',
  subject: '',
  message: '',
};

export const ContactForm: React.FC = () => {
  const [formData, setFormData] = useState<ContactFormData>(EMPTY_FORM);
  const [website, setWebsite] = useState('');
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    setReady(true);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((current) => ({ ...current, [name]: value }));
    setSuccess(false);
  };

  const resetForm = () => {
    setFormData(EMPTY_FORM);
    setWebsite('');
    setError('');
    setSuccess(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess(false);

    const data: ContactFormData = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      subject: formData.subject.trim(),
      message: formData.message.trim(),
    };

    if (!data.name || !data.email || !data.subject || !data.message) {
      setError('Por favor completa todos los campos.');
      return;
    }

    if (!CONTACT_EMAIL_PATTERN.test(data.email)) {
      setError('Por favor ingresa un correo electrónico válido.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContact(data, website);
      setFormData(EMPTY_FORM);
      setWebsite('');
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar tu mensaje.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} onFocus={prepareContact} method="post" className="contact-form">
      <div className="form-group">
        <label htmlFor="name">Nombre</label>
        <input
          type="text"
          name="name"
          id="name"
          placeholder="Tu nombre"
          autoComplete="name"
          maxLength={CONTACT_LIMITS.name}
          value={formData.name}
          onChange={handleChange}
          required
          disabled={submitting}
        />
      </div>

      <div className="form-group">
        <label htmlFor="email">Correo electrónico</label>
        <input
          type="email"
          name="email"
          id="email"
          placeholder="tu@email.com"
          autoComplete="email"
          maxLength={CONTACT_LIMITS.email}
          value={formData.email}
          onChange={handleChange}
          required
          disabled={submitting}
        />
      </div>

      <div className="form-group">
        <label htmlFor="subject">Asunto</label>
        <input
          type="text"
          name="subject"
          id="subject"
          placeholder="Asunto"
          maxLength={CONTACT_LIMITS.subject}
          value={formData.subject}
          onChange={handleChange}
          required
          disabled={submitting}
        />
      </div>

      <div className="form-group">
        <label htmlFor="message">Mensaje</label>
        <textarea
          name="message"
          id="message"
          placeholder="Escribe tu mensaje aquí..."
          rows={4}
          maxLength={CONTACT_LIMITS.message}
          value={formData.message}
          onChange={handleChange}
          required
          disabled={submitting}
        ></textarea>
      </div>

      <div className="contact-form__trap" aria-hidden="true">
        <label htmlFor="website">Sitio web</label>
        <input
          type="text"
          name="website"
          id="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="form-actions">
        <button
          type="submit"
          className="btn btn--primary"
          disabled={!ready || submitting}
        >
          <span key={submitting ? 'busy' : 'idle'}>{submitting ? 'Enviando...' : 'Enviar mensaje'}</span>
        </button>
        <button
          type="button"
          className="btn btn--outline"
          onClick={resetForm}
          disabled={submitting}
        >
          Limpiar
        </button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}
      {success && (
        <div className="form-success" role="status">
          ¡Gracias! Tu mensaje ha sido enviado correctamente. Nos pondremos en contacto pronto.
        </div>
      )}
    </form>
  );
};

export default ContactForm;

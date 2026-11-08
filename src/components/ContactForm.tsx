import React, { useState } from 'react';
import './ContactForm.scss';

interface ContactFormData {
  name: string;
  email: string;
  subject: string;
  message: string;
}

interface ContactFormProps {
  onSubmit: (data: ContactFormData) => void;
}

export const ContactForm: React.FC<ContactFormProps> = ({ onSubmit }) => {
  const [formData, setFormData] = useState<ContactFormData>({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string>('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const { name, email, subject, message } = formData;

    // Simple validation
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      setError('Por favor completa todos los campos.');
      setSubmitting(false);
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Por favor ingresa un correo electrónico válido.');
      setSubmitting(false);
      return;
    }

    // Call the onSubmit callback (parent can handle form submission)
    onSubmit(formData);
    setSuccess(true);

    // Reset form after a delay
    setTimeout(() => {
      setFormData({
        name: '',
        email: '',
        subject: '',
        message: '',
      });
      setSubmitting(false);
      setSuccess(false);
    }, 3000);
  };

  return (
    <form onSubmit={handleSubmit} className="contact-form">
      <div className="form-group">
        <label htmlFor="name">Nombre</label>
        <input
          type="text"
          name="name"
          id="name"
          placeholder="Tu nombre"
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
          value={formData.message}
          onChange={handleChange}
          required
          disabled={submitting}
        ></textarea>
      </div>

      <div className="form-actions">
        <button
          type="submit"
          className="btn btn--primary"
          disabled={submitting}
        >
          {submitting ? 'Enviando...' : 'Enviar mensaje'}
        </button>
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => {
            resetForm();
          }}
        >
          Limpiar
        </button>
      </div>

      {error && <div className="form-error">{error}</div>}
      {success && (
        <div className="form-success">
          ¡Gracias! Tu mensaje ha sido enviado correctamente. Nos pondremos en contacto pronto.
        </div>
      )}
    </form>
  );
};

function resetForm() {
  // Reset will be handled by state in the component
}
export default ContactForm;

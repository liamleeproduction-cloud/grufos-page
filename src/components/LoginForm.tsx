import React, { useState, useEffect } from 'react';
import {
  getCurrentPhotographer,
  loginPhotographer,
  logoutPhotographer,
  resetPhotographerPassword,
  subscribeToAuthChange,
  type PhotographerSession,
} from '../utils/auth';
import './LoginForm.scss';

export const LoginForm: React.FC = () => {
  const [session, setSession] = useState<PhotographerSession | null>(null);
  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    getCurrentPhotographer(true).then((existing) => {
      setSession(existing);
      setMounted(true);
    });
    return subscribeToAuthChange(setSession);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setIsSubmitting(true);

    try {
      const newSession = await loginPhotographer(email, password);
      setPassword('');
      setSession(newSession);
      setSuccessMsg(`¡Bienvenido/a, ${newSession.name}! Redirigiendo a tu perfil...`);
      setTimeout(() => {
        window.location.href = `/fotografos/${newSession.uniqueId}`;
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
      setIsSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setError('');
    setSuccessMsg('');
    if (!email.trim()) {
      setError('Ingresa tu correo electrónico para recuperar tu contraseña.');
      return;
    }
    setIsSubmitting(true);
    try {
      await resetPhotographerPassword(email);
      setSuccessMsg('Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el correo de recuperación.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setError('');
    setSuccessMsg('');
    setIsSubmitting(true);
    try {
      await logoutPhotographer();
      setSession(null);
    } catch {
      setError('No se pudo cerrar la sesión. Inténtalo de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!mounted) {
    return (
      <div className="login-container">
        <div className="login-card login-card--loading">Cargando formulario de acceso...</div>
      </div>
    );
  }

  if (session) {
    return (
      <div className="login-container">
        <div className="login-card login-card--logged-in">
          <div className="login-card__active-badge">
            <span className="login-card__pulse-dot" /> Sesión Activa
          </div>

          <div className="login-card__user-preview">
            <div className="login-card__avatar-box">
              <img src={session.image} alt={session.name} className="login-card__user-avatar" />
              <span className="login-card__user-dot" />
            </div>
            <h2>{session.name}</h2>
            <p className="login-card__user-email">{session.email}</p>
            {session.location && <p className="login-card__user-location">📍 {session.location}</p>}
          </div>

          <p className="login-card__notice">
            Ya has iniciado sesión como fotógrafo miembro. Tu avatar y estado activo ahora se muestran en el encabezado de todas las páginas.
          </p>

          {error && <div className="login-alert login-alert--error" role="alert">{error}</div>}
          {successMsg && <div className="login-alert login-alert--success" role="status">{successMsg}</div>}

          <div className="login-card__actions">
            <a href={`/fotografos/${session.uniqueId}`} className="login-card__btn login-card__btn--primary">
              Ver Mi Galería & Perfil
            </a>
            <button type="button" onClick={handleLogout} disabled={isSubmitting} className="login-card__btn login-card__btn--outline">
              Cerrar Sesión / Cambiar de cuenta
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-card__header">
          <div className="login-card__icon-badge">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
              <circle cx="12" cy="13" r="4"></circle>
            </svg>
          </div>
          <h1>Acceso para Fotógrafos</h1>
          <p>Inicia sesión con tu cuenta de fotógrafo para identificarte en el colectivo.</p>
        </div>

        {error && <div className="login-alert login-alert--error" role="alert">{error}</div>}
        {successMsg && <div className="login-alert login-alert--success" role="status">{successMsg}</div>}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="email">Correo electrónico</label>
            <div className="input-wrapper">
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isSubmitting}
              />
              <span className="input-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                  <circle cx="12" cy="7" r="4"></circle>
                </svg>
              </span>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="password">Contraseña</label>
            <div className="input-wrapper">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Tu contraseña"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
              />
              <button
                type="button"
                className="input-icon input-icon--btn"
                onClick={() => setShowPassword((p) => !p)}
                title={showPassword ? 'Ocultar' : 'Mostrar'}
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                    <line x1="1" y1="1" x2="23" y2="23"></line>
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                )}
              </button>
            </div>
            <button type="button" className="login-form__reset" onClick={handlePasswordReset} disabled={isSubmitting}>
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          <button
            type="submit"
            className="login-card__btn login-card__btn--primary login-card__btn--block"
            disabled={isSubmitting}
          >
            <span key={isSubmitting ? 'busy' : 'idle'}>
              {isSubmitting ? 'Iniciando sesión...' : 'Iniciar sesión'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};

export default LoginForm;

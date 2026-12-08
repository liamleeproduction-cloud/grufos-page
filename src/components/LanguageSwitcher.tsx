import React, { useEffect, useState } from 'react';
import './LanguageSwitcher.scss';

const PAGE_LANGUAGE = 'es';

const LANGUAGES = [
  { code: 'es', label: 'ES', name: 'Español' },
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'fr', label: 'FR', name: 'Français' },
] as const;

type LanguageCode = (typeof LANGUAGES)[number]['code'];

interface LanguageSwitcherProps {
  variant?: 'header' | 'mobile';
}

/** Read the language Google Translate is currently applying (defaults to the page language). */
const getCurrentLanguage = (): LanguageCode => {
  if (typeof document === 'undefined') return PAGE_LANGUAGE;

  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]+)/);
  if (!match) return PAGE_LANGUAGE;

  const parts = decodeURIComponent(match[1]).split('/');
  const target = parts[parts.length - 1];
  const language = LANGUAGES.find((l) => l.code === target);
  return language ? language.code : PAGE_LANGUAGE;
};

let googleTranslateRequested = false;

/** Load Google Translate's widget once per page (it powers the translation, our UI stays custom). */
const ensureGoogleTranslate = () => {
  if (typeof window === 'undefined' || googleTranslateRequested) return;
  googleTranslateRequested = true;

  if (document.getElementById('google-translate-script')) return;

  if (!document.getElementById('google_translate_element')) {
    const container = document.createElement('div');
    container.id = 'google_translate_element';
    container.setAttribute('aria-hidden', 'true');
    document.body.appendChild(container);
  }

  const win = window as unknown as Record<string, unknown>;
  win.googleTranslateElementInit = () => {
    const google = win.google as {
      translate: { TranslateElement: new (options: Record<string, unknown>, id: string) => unknown };
    };
    new google.translate.TranslateElement(
      {
        pageLanguage: PAGE_LANGUAGE,
        includedLanguages: 'en,fr',
        autoDisplay: false,
      },
      'google_translate_element'
    );
  };

  const script = document.createElement('script');
  script.id = 'google-translate-script';
  script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
  script.async = true;
  document.body.appendChild(script);
};

/** Clear any Google Translate cookie (including host/domain-scoped variants set by Google's script). */
const clearGoogTransCookie = () => {
  const expiry = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
  const hostname = window.location.hostname;
  document.cookie = `googtrans=; ${expiry}; path=/`;
  if (hostname) {
    document.cookie = `googtrans=; ${expiry}; path=/; domain=${hostname}`;
    document.cookie = `googtrans=; ${expiry}; path=/; domain=.${hostname}`;
  }
};

const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ variant = 'header' }) => {
  const [current, setCurrent] = useState<LanguageCode>(PAGE_LANGUAGE);

  useEffect(() => {
    const language = getCurrentLanguage();
    setCurrent(language);

    // Only pull in Google Translate when a translation is (or is about to be) active.
    if (language !== PAGE_LANGUAGE) ensureGoogleTranslate();
  }, []);

  const changeLanguage = (code: LanguageCode) => {
    if (code === current) return;

    clearGoogTransCookie();
    if (code !== PAGE_LANGUAGE) {
      // Format understood by Google Translate: /source/target
      document.cookie = `googtrans=/${PAGE_LANGUAGE}/${code}; path=/`;
    }

    // Reload so Google Translate applies the new language to every page.
    window.location.reload();
  };

  return (
    <div
      className={`language-switcher notranslate${variant === 'mobile' ? ' language-switcher--mobile' : ''}`}
      translate="no"
    >
      {variant === 'mobile' && <span className="language-switcher__label">Idioma</span>}

      <div className="language-switcher__group">
        <svg
          className="language-switcher__icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>

        {LANGUAGES.map((language, index) => (
          <React.Fragment key={language.code}>
            {index > 0 && <span className="language-switcher__sep" aria-hidden="true">/</span>}
            <button
              type="button"
              className={`language-switcher__btn${current === language.code ? ' language-switcher__btn--active' : ''}`}
              onClick={() => changeLanguage(language.code)}
              aria-pressed={current === language.code}
              aria-label={`Ver la página en ${language.name}`}
              title={language.name}
            >
              {language.label}
            </button>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

export default LanguageSwitcher;

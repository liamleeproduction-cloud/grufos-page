import React, { useEffect, useState } from 'react';
import { subscribeToAuthChange, type PhotographerSession } from '../utils/auth';
import './PhotographerProfileHeader.scss';

interface Props {
  photographerId: string;
  editing?: boolean;
  onEdit?: () => void;
  onCancelEdit?: () => void;
}

export const PhotographerProfileHeader: React.FC<Props> = ({
  photographerId,
  editing = false,
  onEdit,
  onCancelEdit,
}) => {
  const [session, setSession] = useState<PhotographerSession | null>(null);
  const isOwner = session?.uniqueId === photographerId;

  useEffect(() => subscribeToAuthChange(setSession), []);

  if (!session) return null;

  return (
    <div className="profile-banner">
      <div className="profile-banner__content">
        <div className="profile-banner__info">
          <span className="profile-banner__dot" />
          <span>
            {isOwner ? (
              <strong>
                {editing
                  ? `Estás editando la información de tu perfil público.`
                  : `👋 ¡Hola, ${session.name}! Estás viendo tu perfil público.`}
              </strong>
            ) : (
              <span>Sesión activa como <strong>{session.name}</strong>.</span>
            )}
          </span>
        </div>

        <div className="profile-banner__actions">
          {isOwner && editing ? (
            <button type="button" className="profile-banner__btn profile-banner__btn--ghost" onClick={onCancelEdit}>
              Cancelar edición
            </button>
          ) : isOwner ? (
            <button type="button" className="profile-banner__btn" onClick={onEdit}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
              <span>Modificar información</span>
            </button>
          ) : (
            <a href="/perfil" className="profile-banner__btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
              <span>Ir a mi panel</span>
            </a>
          )}
          {isOwner ? (
            <a href="/perfil" className="profile-banner__btn profile-banner__btn--ghost">
              Gestionar fotos
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default PhotographerProfileHeader;

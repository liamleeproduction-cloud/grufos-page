import React, { useEffect, useState } from 'react';
import PhotographerAvatar from './PhotographerAvatar';
import PhotographerProfileHeader from './PhotographerProfileHeader';
import ProfileInlineEditor from './ProfileInlineEditor';
import SocialLinks from './SocialLinks';
import { aboutToHtml } from '../utils/aboutHtml';
import { subscribeToAuthChange, type PhotographerSession } from '../utils/auth';
import { getPhotographer, type PublicPhotographer } from '../utils/photographerService';

interface Props {
  photographerId: string;
}

function fitName(name: string) {
  const svg = document.querySelector<SVGSVGElement>('.photographer-header svg');
  if (!svg) return;
  const tspans = svg.querySelectorAll<SVGTSpanElement>('tspan');
  const svgWidth = svg.viewBox.baseVal.width || 50;
  let maxFontSize = 0;

  tspans.forEach((tspan) => {
    tspan.style.fontSize = '10px';
    const textLength = tspan.getComputedTextLength();
    if (textLength > 0) {
      const newFontSize = (svgWidth / textLength) * 10;
      tspan.style.fontSize = `${newFontSize}px`;
      if (newFontSize > maxFontSize) maxFontSize = newFontSize;
    }
  });

  const totalTextHeight = maxFontSize * tspans.length * 1.2;
  const currentViewBox = svg.viewBox.baseVal;
  svg.setAttribute('viewBox', `0 0 ${currentViewBox.width} ${totalTextHeight}`);
  const textElement = svg.querySelector('text');
  if (textElement) textElement.setAttribute('y', `${totalTextHeight / 2}`);
  document.title = name;
}

const PhotographerPublicProfile: React.FC<Props> = ({ photographerId }) => {
  const [photographer, setPhotographer] = useState<PublicPhotographer | null | undefined>(undefined);
  const [session, setSession] = useState<PhotographerSession | null>(null);
  const [editing, setEditing] = useState(false);
  const isOwner = Boolean(session && photographer && session.uniqueId === photographer.uniqueId);

  useEffect(() => subscribeToAuthChange(setSession), []);

  useEffect(() => {
    let cancelled = false;
    getPhotographer(photographerId)
      .then((data) => {
        if (cancelled) return;
        if (!data || !data.isActive) {
          window.location.replace('/404');
          return;
        }
        setPhotographer(data);
      })
      .catch((err) => {
        console.error('Error loading photographer from Firebase:', err);
        if (!cancelled) setPhotographer(null);
      });
    return () => {
      cancelled = true;
    };
  }, [photographerId]);

  useEffect(() => {
    if (!photographer) return;
    const frame = window.requestAnimationFrame(() => fitName(photographer.name));
    return () => window.cancelAnimationFrame(frame);
  }, [photographer]);

  if (photographer === undefined) {
    return <p className="photographer-status">Cargando perfil…</p>;
  }

  if (!photographer) {
    return <p className="photographer-status">No se pudo cargar el perfil del fotógrafo.</p>;
  }

  const words = photographer.name.split(' ');

  return (
    <>
      <PhotographerProfileHeader
        photographerId={photographer.uniqueId}
        editing={editing}
        onEdit={() => setEditing(true)}
        onCancelEdit={() => setEditing(false)}
      />
      <div className="photographer-header">
        <svg viewBox="0 0 50 50">
          <defs>
            <pattern id="image-fill" patternUnits="userSpaceOnUse" width="100%" height="100%">
              <image width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
            </pattern>
          </defs>
          <text y="0%" dominantBaseline="middle">
            {words.map((word, idx) => (
              <tspan key={`${word}-${idx}`} x="50%" dy={idx === 0 ? '0em' : '1em'}>
                {word}
              </tspan>
            ))}
          </text>
        </svg>
      </div>

      <div className={`photographer-content${editing ? ' photographer-content--editing' : ''}`}>
        {editing && isOwner ? (
          <ProfileInlineEditor
            photographer={photographer}
            onCancel={() => setEditing(false)}
            onSaved={(next) => {
              setPhotographer(next);
              setEditing(false);
            }}
          />
        ) : (
          <>
            {isOwner ? (
              <div className="photographer-edit-bar">
                <button type="button" className="photographer-edit-btn" onClick={() => setEditing(true)}>
                  Modificar información
                </button>
              </div>
            ) : null}
            <div className="photographer-avatar-wrap">
              <PhotographerAvatar
                photographerId={photographer.uniqueId}
                name={photographer.name}
                fallback={photographer.image}
              />
            </div>
            <h1>{photographer.name}</h1>
            {photographer.location ? (
              <span className="photographer-location-badge">📍 {photographer.location}</span>
            ) : null}
            {photographer.about ? (
              <div className="photographer-about" dangerouslySetInnerHTML={{ __html: aboutToHtml(photographer.about) }} />
            ) : null}
            <SocialLinks social={photographer.social} />
          </>
        )}
      </div>
    </>
  );
};

export default PhotographerPublicProfile;

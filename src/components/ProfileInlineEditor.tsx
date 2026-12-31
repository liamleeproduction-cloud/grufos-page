import React, { lazy, Suspense, useEffect, useState } from 'react';
import { updatePhotographerSession } from '../utils/auth';
import { aboutToHtml } from '../utils/aboutHtml';
import { describeFirebaseError } from '../utils/firebase';
import { savePhotographerProfile, type PublicPhotographer } from '../utils/photographerService';
import { MAX_SOURCE_BYTES, uploadAvatar } from '../utils/photoService';
import { invalidateProfileImages } from '../utils/profileImages';
import './ProfileInlineEditor.scss';
import 'quill/dist/quill.snow.css';

const RichTextEditor = lazy(() => import('./RichTextEditor'));

const SOCIAL_FIELDS = [
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/tu-usuario', type: 'text' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/tu-usuario', type: 'text' },
  { key: 'twitter', label: 'Twitter / X', placeholder: 'https://twitter.com/tu-usuario', type: 'text' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/tu-usuario', type: 'text' },
  { key: 'email', label: 'Correo electrónico', placeholder: 'correo@ejemplo.com', type: 'email' },
  { key: 'website', label: 'Sitio web', placeholder: 'https://tuportafolio.com', type: 'url' },
] as const;

type SocialKey = (typeof SOCIAL_FIELDS)[number]['key'];

interface Props {
  photographer: PublicPhotographer;
  onSaved: (next: PublicPhotographer) => void;
  onCancel: () => void;
}

function socialFrom(photographer: PublicPhotographer): Record<SocialKey, string> {
  return {
    instagram: photographer.social.instagram ?? '',
    facebook: photographer.social.facebook ?? '',
    twitter: photographer.social.twitter ?? '',
    linkedin: photographer.social.linkedin ?? '',
    email: photographer.social.email ?? '',
    website: photographer.social.website ?? '',
  };
}

export const ProfileInlineEditor: React.FC<Props> = ({ photographer, onSaved, onCancel }) => {
  const [name, setName] = useState(photographer.name);
  const [location, setLocation] = useState(photographer.location);
  const [about, setAbout] = useState(() => aboutToHtml(photographer.about));
  const [image, setImage] = useState(photographer.image);
  const [social, setSocial] = useState(() => socialFrom(photographer));
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (avatarFile && image.startsWith('blob:')) URL.revokeObjectURL(image);
    };
  }, [avatarFile, image]);

  const handleAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_SOURCE_BYTES) {
      setError('La imagen excede el límite de 20MB.');
      event.target.value = '';
      return;
    }
    if (avatarFile && image.startsWith('blob:')) URL.revokeObjectURL(image);
    setAvatarFile(file);
    setImage(URL.createObjectURL(file));
    setError('');
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('El nombre no puede estar vacío.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      let nextImage = photographer.image;
      if (avatarFile) {
        nextImage = await uploadAvatar(avatarFile, photographer.uniqueId);
        invalidateProfileImages();
      }

      const nextSocial = Object.fromEntries(
        SOCIAL_FIELDS.map(({ key }) => [key, social[key].trim()]),
      ) as PublicPhotographer['social'];

      await savePhotographerProfile(photographer.uniqueId, {
        name: trimmedName,
        location: location.trim(),
        about,
        social: {
          ...photographer.social,
          ...nextSocial,
        },
      });

      updatePhotographerSession({
        name: trimmedName,
        image: nextImage,
        location: location.trim(),
      });

      onSaved({
        ...photographer,
        name: trimmedName,
        location: location.trim(),
        about,
        image: nextImage,
        social: {
          ...photographer.social,
          ...nextSocial,
        },
      });
    } catch (err) {
      console.error('Error saving photographer profile:', err);
      setError(`No se pudo guardar el perfil: ${describeFirebaseError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="profile-inline-editor" onSubmit={handleSubmit}>
      <div className="profile-inline-editor__intro">
        <h2>Editar información del perfil</h2>
        <p>Los cambios se publican en esta página al guardar.</p>
      </div>

      {error ? <div className="profile-inline-editor__error">{error}</div> : null}

      <div className="profile-inline-editor__grid">
        <label className="profile-inline-editor__field">
          <span>Nombre completo *</span>
          <input
            id="profile-edit-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>

        <label className="profile-inline-editor__field">
          <span>Ubicación</span>
          <input
            id="profile-edit-location"
            type="text"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="ej. Madrid, España"
          />
        </label>
      </div>

      <div className="profile-inline-editor__avatar">
        <img src={image} alt="" className="profile-inline-editor__avatar-preview" />
        <label className="profile-inline-editor__field">
          <span>Foto de perfil</span>
          <input
            id="profile-edit-avatar"
            type="file"
            accept="image/*"
            onChange={handleAvatar}
          />
          <small>{avatarFile ? 'La nueva foto se sube al guardar.' : 'Elige una imagen de tu equipo.'}</small>
        </label>
      </div>

      <div className="profile-inline-editor__field">
        <span>Acerca de mí</span>
        <Suspense fallback={<div className="profile-inline-editor__rte-fallback">Cargando editor…</div>}>
          <RichTextEditor
            value={about}
            onChange={setAbout}
            placeholder="Escribe tu historia, especialidad fotográfica o visión artística..."
          />
        </Suspense>
      </div>

      <div className="profile-inline-editor__grid">
        {SOCIAL_FIELDS.map((field) => (
          <label key={field.key} className="profile-inline-editor__field">
            <span>{field.label}</span>
            <input
              id={`profile-edit-${field.key}`}
              type={field.type}
              value={social[field.key]}
              onChange={(event) => setSocial((prev) => ({ ...prev, [field.key]: event.target.value }))}
              placeholder={field.placeholder}
            />
          </label>
        ))}
      </div>

      <div className="profile-inline-editor__actions">
        <button type="submit" className="profile-inline-editor__save" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar cambios'}
        </button>
        <button type="button" className="profile-inline-editor__cancel" onClick={onCancel} disabled={saving}>
          Cancelar
        </button>
      </div>
    </form>
  );
};

export default ProfileInlineEditor;

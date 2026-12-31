import React, { useState, useEffect, lazy, Suspense } from 'react';
import {
  getCurrentPhotographer,
  subscribeToAuthChange,
  updatePhotographerSession,
  type PhotographerSession,
  type PhotographerUser,
} from '../utils/auth';
import {
  getCustomPhotos,
  removeCustomPhoto,
  type CustomPhoto,
} from '../utils/profileStorage';
import {
  MAX_SOURCE_BYTES,
  uploadPhoto,
  uploadAvatar,
  getPhotosByPhotographer,
  getDeletedPhotoIds,
  findProfilePhoto,
  deletePhoto,
} from '../utils/photoService';
import { getPhotographer, savePhotographerProfile } from '../utils/photographerService';
import { describeFirebaseError } from '../utils/firebase';
import './ProfileEditor.scss';
// Quill CSS — loaded globally so styles apply even after lazy load
import 'quill/dist/quill.snow.css';

// Lazy-load the rich text editor (Quill needs `window`)
const RichTextEditor = lazy(() => import('./RichTextEditor'));

export interface PhotographerDetail extends PhotographerUser {
  about?: string;
  social?: {
    twitter?: string;
    instagram?: string;
    email?: string;
    facebook?: string;
    linkedin?: string;
    website?: string;
  };
}

export interface PhotoItem {
  id: string;
  title: string;
  photographerId: string;
  category: string;
  year: number;
  image: string;
  featured?: boolean;
  isCustom?: boolean;
  storagePath?: string;
  source?: CustomPhoto['source'];
  width?: number;
  height?: number;
  sizeBytes?: number;
}

const toPhotoItem = (cp: CustomPhoto, isCustom: boolean): PhotoItem => ({
  id: cp.id,
  title: cp.title,
  photographerId: cp.photographerId,
  category: cp.category,
  year: cp.year,
  image: cp.image,
  featured: cp.featured,
  isCustom,
  storagePath: cp.storagePath,
  source: cp.source,
  width: cp.width,
  height: cp.height,
  sizeBytes: cp.sizeBytes,
});

interface Props {
  initialPhotographers: PhotographerDetail[];
  initialPhotos: PhotoItem[];
}

export const ProfileEditor: React.FC<Props> = ({ initialPhotographers, initialPhotos }) => {
  const [session, setSession] = useState<PhotographerSession | null>(null);
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'gallery'>('profile');

  // Profile fields to modify
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [image, setImage] = useState('');
  const [location, setLocation] = useState('');
  const [social, setSocial] = useState({
    instagram: '',
    twitter: '',
    email: '',
    website: '',
  });

  // Gallery images
  const [galleryPhotos, setGalleryPhotos] = useState<PhotoItem[]>([]);
  const [newPhoto, setNewPhoto] = useState({
    title: '',
    category: 'Nature',
    year: new Date().getFullYear(),
    image: '',
    featured: false,
  });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profilePhotoId, setProfilePhotoId] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<string[]>([]);

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;

    getCurrentPhotographer(true).then((currentSession) => {
      if (cancelled) return;
      setMounted(true);
      setSession(currentSession);
      if (currentSession) loadPhotographerData(currentSession);

      unsubscribe = subscribeToAuthChange((next) => {
        setSession(next);
        if (next && next.uid !== currentSession?.uid) loadPhotographerData(next);
      });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const ownerId = session?.uniqueId;
  const savedAvatar = session?.image;
  useEffect(() => {
    if (activeTab !== 'gallery' || !ownerId || !savedAvatar) return;
    let cancelled = false;
    findProfilePhoto(ownerId, savedAvatar, galleryPhotos)
      .catch((err) => {
        console.error('Error matching the profile photo:', err);
        return null;
      })
      .then((id) => {
        if (!cancelled) setProfilePhotoId(id);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, ownerId, savedAvatar, galleryPhotos]);

  const loadPhotographerData = (owner: PhotographerSession) => {
    const photographerId = owner.uniqueId;
    const base = initialPhotographers.find((p) => p.uniqueId === photographerId);

    setName(base?.name ?? owner.name);
    setAbout(base?.about ?? '');
    setImage(owner.image || base?.image || '');
    setLocation(base?.location ?? owner.location ?? '');
    setSocial({
      instagram: base?.social?.instagram ?? '',
      twitter: base?.social?.twitter ?? '',
      email: base?.social?.email ?? base?.email ?? '',
      website: base?.social?.website ?? '',
    });

    getPhotographer(photographerId)
      .then((remote) => {
        if (!remote) return;
        setName(remote.name || owner.name);
        setAbout(remote.about || '');
        setImage(remote.image || owner.image || '');
        setLocation(remote.location || '');
        setSocial({
          instagram: remote.social.instagram ?? '',
          twitter: remote.social.twitter ?? '',
          email: remote.social.email ?? '',
          website: remote.social.website ?? '',
        });
      })
      .catch((err) => console.error('Error loading photographer from Firebase:', err));

    // 3. Load photos
    const basePhotos = initialPhotos.filter((p) => p.photographerId === photographerId);
    const customPhotos = getCustomPhotos(photographerId);

    const mergedPhotos: PhotoItem[] = [
      ...customPhotos.map((cp) => toPhotoItem(cp, true)),
      ...basePhotos.map((bp) => ({ ...bp, isCustom: false })),
    ];

    setGalleryPhotos(mergedPhotos);

    // 4. Photos stored in Firebase replace the build-time copies with the same id,
    // and build-time copies of deleted photos are dropped
    Promise.all([
      getPhotosByPhotographer(photographerId),
      getDeletedPhotoIds(photographerId).catch((err) => {
        console.error('Error loading deleted photos from Firebase:', err);
        return new Set<string>();
      }),
    ])
      .then(([remote, deletedIds]) => {
        if (remote.length === 0 && deletedIds.size === 0) return;
        const remoteIds = new Set(remote.map((p) => p.id));
        setGalleryPhotos((prev) => [
          ...remote.map((p) => toPhotoItem(p, p.source === 'upload')),
          ...prev.filter((p) => !remoteIds.has(p.id) && !deletedIds.has(p.id)),
        ]);
      })
      .catch((err) => console.error('Error loading photos from Firebase:', err));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'avatar' | 'photo') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_SOURCE_BYTES) {
      setNotification({ type: 'error', message: 'La imagen excede el límite de 20MB.' });
      e.target.value = '';
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    if (target === 'avatar') {
      if (avatarFile) URL.revokeObjectURL(image);
      setAvatarFile(file);
      setImage(previewUrl);
    } else {
      if (photoFile) URL.revokeObjectURL(newPhoto.image);
      setPhotoFile(file);
      setNewPhoto((prev) => ({ ...prev, image: previewUrl }));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session) return;
    const avatarInput = e.currentTarget.querySelector<HTMLInputElement>('#input-image');

    const trimmedName = name.trim();
    const photographerId = session.uniqueId;

    if (!trimmedName) {
      setNotification({ type: 'error', message: 'El nombre no puede estar vacío.' });
      return;
    }

    let finalImage = image.trim() || session.image;
    if (avatarFile) {
      setSavingProfile(true);
      try {
        finalImage = await uploadAvatar(avatarFile, photographerId);
        URL.revokeObjectURL(image);
        setImage(finalImage);
        setAvatarFile(null);
        if (avatarInput) avatarInput.value = '';
      } catch (err) {
        console.error('Error uploading avatar:', err);
        setNotification({
          type: 'error',
          message: `No se pudo subir la foto de perfil: ${describeFirebaseError(err)}`,
        });
        return;
      } finally {
        setSavingProfile(false);
      }
    }

    setSavingProfile(true);
    try {
      const current = await getPhotographer(photographerId);
      await savePhotographerProfile(photographerId, {
        name: trimmedName,
        location: location.trim(),
        about,
        social: {
          ...current?.social,
          instagram: social.instagram.trim(),
          twitter: social.twitter.trim(),
          email: social.email.trim(),
          website: social.website.trim(),
        },
      });
    } catch (err) {
      console.error('Error saving photographer profile:', err);
      setNotification({
        type: 'error',
        message: `No se pudo guardar el perfil: ${describeFirebaseError(err)}`,
      });
      return;
    } finally {
      setSavingProfile(false);
    }

    updatePhotographerSession({
      name: trimmedName,
      image: finalImage,
      location: location.trim(),
    });

    setNotification({
      type: 'success',
      message: '¡Perfil actualizado con éxito! Tu nombre y biografía han sido guardados.',
    });

    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const handleAddPhoto = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session || uploadingPhoto) return;
    const photoInput = e.currentTarget.querySelector<HTMLInputElement>('#photo-image');

    if (!newPhoto.title.trim()) {
      setNotification({ type: 'error', message: 'Por favor ingresa un título para la imagen.' });
      return;
    }

    if (!photoFile) {
      setNotification({ type: 'error', message: 'Por favor selecciona una imagen para subir.' });
      return;
    }

    setUploadingPhoto(true);
    let created: CustomPhoto;
    try {
      created = await uploadPhoto(photoFile, {
        title: newPhoto.title.trim(),
        photographer: name || session.name,
        photographerId: session.uniqueId,
        category: newPhoto.category,
        year: Number(newPhoto.year) || new Date().getFullYear(),
        featured: newPhoto.featured,
      });
    } catch (err) {
      console.error('Error uploading photo:', err);
      setNotification({
        type: 'error',
        message: `No se pudo subir la imagen: ${describeFirebaseError(err)}`,
      });
      return;
    } finally {
      setUploadingPhoto(false);
    }

    setGalleryPhotos((prev) => [toPhotoItem(created, true), ...prev]);

    URL.revokeObjectURL(newPhoto.image);
    setPhotoFile(null);
    if (photoInput) photoInput.value = '';
    setNewPhoto({
      title: '',
      category: 'Nature',
      year: new Date().getFullYear(),
      image: '',
      featured: false,
    });

    setNotification({
      type: 'success',
      message: '¡Imagen agregada con éxito a tu galería!',
    });

    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const handleDeletePhoto = async (photo: PhotoItem) => {
    if (!session || deletingIds.includes(photo.id)) return;
    if (photo.storagePath) {
      setDeletingIds((prev) => [...prev, photo.id]);
      try {
        await deletePhoto(photo);
      } catch (err) {
        console.error('Error deleting photo:', err);
        setNotification({ type: 'error', message: `No se pudo eliminar la imagen de Firebase: ${describeFirebaseError(err)}` });
        return;
      } finally {
        setDeletingIds((prev) => prev.filter((id) => id !== photo.id));
      }
    } else if (photo.isCustom) {
      removeCustomPhoto(session.uniqueId, photo.id);
    } else {
      // A build-time copy can only be deleted through its Firebase record.
      setNotification({
        type: 'error',
        message: 'Esta imagen aún no está disponible en Firebase. Recarga la página e inténtalo de nuevo.',
      });
      return;
    }
    setGalleryPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    setNotification({ type: 'success', message: 'Imagen eliminada de la galería.' });
    setTimeout(() => setNotification(null), 3000);
  };

  if (!mounted) {
    return <div className="profile-editor-loading">Cargando editor de perfil...</div>;
  }

  // If user is not logged in
  if (!session) {
    return (
      <div className="profile-editor-unauth">
        <div className="profile-editor-unauth__card">
          <div className="profile-editor-unauth__icon">🔒</div>
          <h2>Acceso Restringido a Fotógrafos</h2>
          <p>Debes iniciar sesión con tu cuenta de fotógrafo para modificar tu nombre y biografía y agregar imágenes a tu galería.</p>
          <a href="/login" className="editor-btn editor-btn--primary">
            Iniciar Sesión como Fotógrafo
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-editor-container">
      {/* Top Header */}
      <div className="profile-editor__header">
        <div className="profile-editor__header-info">
          <div className="profile-editor__header-avatar-box">
            <img src={image || session.image} alt={name || session.name} className="profile-editor__header-avatar" />
            <span className="profile-editor__header-badge" title="Sesión activa" />
          </div>
          <div>
            <h1>Panel de Fotógrafo: {name || session.name}</h1>
            <p className="profile-editor__header-sub">
              ID / Slug: <code>{session.uniqueId}</code> • Sesión activa
            </p>
          </div>
        </div>

        <div className="profile-editor__header-actions">
          <a href={`/fotografos/${session.uniqueId}`} className="editor-btn editor-btn--outline" target="_blank" rel="noreferrer">
            <span>👁️ Ver Mi Perfil Público</span>
          </a>
        </div>
      </div>

      {/* Notifications */}
      {notification && (
        <div className={`editor-alert editor-alert--${notification.type}`}>
          {notification.message}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="editor-tabs">
        <button
          type="button"
          className={`editor-tab ${activeTab === 'profile' ? 'editor-tab--active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
            <circle cx="12" cy="7" r="4"></circle>
          </svg>
          <span>Modificar Perfil (Nombre, About)</span>
        </button>

        <button
          type="button"
          className={`editor-tab ${activeTab === 'gallery' ? 'editor-tab--active' : ''}`}
          onClick={() => setActiveTab('gallery')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <polyline points="21 15 16 10 5 21"></polyline>
          </svg>
          <span>Galería de Imágenes ({galleryPhotos.length})</span>
        </button>
      </div>

      {/* TAB 1: MODIFICAR PERFIL */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="editor-form">
          <div className="editor-card">
            <h2 className="editor-card__title">
              <span>👤 Información Básica</span>
            </h2>

            <div className="editor-grid-2">
              <div className="form-field">
                <label htmlFor="input-name">Nombre Completo *</label>
                <input
                  id="input-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Tu nombre completo"
                  required
                />
                <span className="field-hint">Aparece en tu tarjeta, encabezado y galería.</span>
              </div>

              <div className="form-field">
                <label id="slug-label">Slug / Identificador URL</label>
                <div className="slug-input-wrapper notranslate" translate="no" role="group" aria-labelledby="slug-label">
                  <span className="slug-prefix">/fotografos/</span>
                  <span className="slug-value">{session.uniqueId}</span>
                </div>
                <span className="field-hint">Identificador fijo de tu página de fotógrafo.</span>
              </div>
            </div>

            <div className="editor-grid-2">
              <div className="form-field">
                <label htmlFor="input-location">Ubicación</label>
                <input
                  id="input-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="ej. Madrid, España / New York, USA"
                />
              </div>

              <div className="form-field">
                <label htmlFor="input-image">Foto de Perfil (Avatar)</label>
                <input
                  id="input-image"
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileUpload(e, 'avatar')}
                  className="file-input"
                />
                <span className="field-hint">
                  {avatarFile ? 'Guarda los cambios para subir la nueva foto.' : 'Selecciona una imagen de tu equipo.'}
                </span>
              </div>
            </div>
          </div>

          <div className="editor-card">
            <h2 className="editor-card__title">
              <span>📝 Acerca de Mí (About / Biografía)</span>
            </h2>

            <div className="form-field">
              <Suspense fallback={<div className="rte-fallback">Cargando editor de texto enriquecido…</div>}>
                <RichTextEditor
                  value={about}
                  onChange={setAbout}
                  placeholder="Escribe tu historia, especialidad fotográfica, exposiciones o visión artística..."
                />
              </Suspense>
              <span className="field-hint">
                Usa la barra de herramientas para aplicar formato: títulos, negrita, cursiva, listas, citas y enlaces.
              </span>
            </div>
          </div>

          <div className="editor-card">
            <h2 className="editor-card__title">
              <span>🌐 Enlaces y Redes Sociales</span>
            </h2>

            <div className="editor-grid-2">
              <div className="form-field">
                <label>Instagram</label>
                <input
                  type="text"
                  value={social.instagram}
                  onChange={(e) => setSocial({ ...social, instagram: e.target.value })}
                  placeholder="https://instagram.com/tu-usuario"
                />
              </div>

              <div className="form-field">
                <label>Twitter / X</label>
                <input
                  type="text"
                  value={social.twitter}
                  onChange={(e) => setSocial({ ...social, twitter: e.target.value })}
                  placeholder="https://twitter.com/tu-usuario"
                />
              </div>

              <div className="form-field">
                <label>Correo Electrónico</label>
                <input
                  type="email"
                  value={social.email}
                  onChange={(e) => setSocial({ ...social, email: e.target.value })}
                  placeholder="correo@ejemplo.com"
                />
              </div>

              <div className="form-field">
                <label>Sitio Web Personal</label>
                <input
                  type="url"
                  value={social.website}
                  onChange={(e) => setSocial({ ...social, website: e.target.value })}
                  placeholder="https://tuportafolio.com"
                />
              </div>
            </div>
          </div>

          <div className="editor-actions-bar">
            <button type="submit" className="editor-btn editor-btn--primary editor-btn--lg" disabled={savingProfile}>
              {savingProfile ? 'Guardando perfil…' : '💾 Guardar Cambios del Perfil'}
            </button>
            <a href={`/fotografos/${session.uniqueId}`} className="editor-btn editor-btn--outline editor-btn--lg">
              Ver Perfil Actualizado →
            </a>
          </div>
        </form>
      )}

      {/* TAB 2: GESTIONAR Y AGREGAR IMÁGENES */}
      {activeTab === 'gallery' && (
        <div className="gallery-manager">
          {/* Add Image Card */}
          <div className="editor-card">
            <h2 className="editor-card__title">
              <span>➕ Agregar Nueva Imagen a tu Galería</span>
            </h2>

            <form onSubmit={handleAddPhoto} className="add-photo-form">
              <div className="editor-grid-2">
                <div className="form-field">
                  <label htmlFor="photo-title">Título de la Fotografía *</label>
                  <input
                    id="photo-title"
                    type="text"
                    value={newPhoto.title}
                    onChange={(e) => setNewPhoto({ ...newPhoto, title: e.target.value })}
                    placeholder="ej. Amanecer en las Montañas"
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="photo-category">Categoría</label>
                  <select
                    id="photo-category"
                    value={newPhoto.category}
                    onChange={(e) => setNewPhoto({ ...newPhoto, category: e.target.value })}
                  >
                    <option value="Nature">Naturaleza / Paisaje</option>
                    <option value="Portrait">Retrato</option>
                    <option value="Street">Fotografía Callejera</option>
                    <option value="Architecture">Arquitectura</option>
                    <option value="Urban">Urbano</option>
                    <option value="Travel">Viajes</option>
                    <option value="Abstract">Abstracto</option>
                    <option value="Beach">Playa / Mar</option>
                  </select>
                </div>
              </div>

              <div className="editor-grid-2">
                <div className="form-field">
                  <label htmlFor="photo-year">Año de captura</label>
                  <input
                    id="photo-year"
                    type="number"
                    min="1950"
                    max={new Date().getFullYear() + 1}
                    value={newPhoto.year}
                    onChange={(e) => setNewPhoto({ ...newPhoto, year: Number(e.target.value) })}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="photo-image">Imagen *</label>
                  <input
                    id="photo-image"
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, 'photo')}
                    className="file-input"
                  />
                </div>
              </div>

              {newPhoto.image && (
                <div className="new-photo-preview">
                  <span className="preview-label">Vista Previa de la imagen:</span>
                  <img src={newPhoto.image} alt="Preview" className="preview-thumb" />
                </div>
              )}

              <span className="field-hint">La imagen se convierte a WebP y se guarda en Firebase antes de agregarse.</span>

              <button type="submit" className="editor-btn editor-btn--primary" disabled={uploadingPhoto}>
                {uploadingPhoto ? 'Convirtiendo a WebP y subiendo…' : '➕ Agregar Imagen a mi Galería'}
              </button>
            </form>
          </div>

          {/* Current Gallery List */}
          <div className="editor-card">
            <h2 className="editor-card__title">
              <span>🖼️ Fotografías en tu Galería ({galleryPhotos.length})</span>
            </h2>

            {galleryPhotos.length === 0 ? (
              <p className="empty-gallery-msg">Aún no hay fotografías asociadas a tu galería.</p>
            ) : (
              <div className="gallery-grid-editor">
                {galleryPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className={`gallery-item-editor ${photo.id === profilePhotoId ? 'gallery-item-editor--profile' : ''}`}
                  >
                    <div className="gallery-item-editor__img-box">
                      <img src={photo.image} alt={photo.title} />
                      {photo.id === profilePhotoId ? (
                        <span className="custom-badge custom-badge--profile">Foto de perfil</span>
                      ) : (
                        photo.isCustom && <span className="custom-badge">Agregada por ti</span>
                      )}
                    </div>
                    <div className="gallery-item-editor__info">
                      <h4>{photo.title}</h4>
                      <div className="gallery-item-editor__meta">
                        <span className="tag">{photo.category}</span>
                        <span className="year">{photo.year}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="delete-photo-btn"
                      onClick={() => handleDeletePhoto(photo)}
                      disabled={deletingIds.includes(photo.id)}
                      title="Eliminar esta foto"
                    >
                      {deletingIds.includes(photo.id) ? 'Eliminando…' : '🗑️ Eliminar'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileEditor;

# GRUFOS

Sitio estático del colectivo fotográfico GRUFOS, construido con Astro y publicado en Firebase Hosting.

Proyecto de Firebase: `grufos-29e52`  
Sitio: https://grufos-29e52.web.app

## Comandos

Todos los comandos se ejecutan desde la raíz del proyecto:

| Comando | Descripción |
| :------ | :---------- |
| `npm install` | Instala las dependencias |
| `npm run dev` | Servidor de desarrollo en `localhost:4321` |
| `npm run build` | Genera el sitio de producción en `./dist/` |
| `npm run preview` | Previsualiza el build |
| `npm run deploy` | Compila y publica en Firebase Hosting |

## Publicar en Firebase Hosting

1. Inicia sesión en Firebase: `npx -y firebase-tools@latest login`
2. Confirma el proyecto: `npx -y firebase-tools@latest use`
3. Publica: `npm run deploy`

Para previsualizar en local con el emulador de Hosting:

```sh
npm run build
npx -y firebase-tools@latest emulators:start --only hosting
```

El emulador sirve el sitio en `http://localhost:5000`.

El código fuente puede seguir en GitHub. El alojamiento y el despliegue del sitio se hacen con Firebase Hosting.

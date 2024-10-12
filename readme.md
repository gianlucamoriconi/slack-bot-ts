# Documentación del Proyecto: **Slack Bot Tech Support**

Este proyecto es un **Slack bot** que está diseñado para brindar soporte técnico a los usuarios en distintos temas como acceso a herramientas, problemas de seguridad y asistencia con productos de IT (Word, Excel, PowerPoint, etc.). El bot está configurado para procesar mensajes y responder en función de ciertas palabras clave, ofreciendo enlaces o botones de ayuda.

## Tabla de Contenidos

1. [Requisitos](#requisitos)
2. [Instalación](#instalación)
3. [Variables de Entorno](#variables-de-entorno)
4. [Estructura del Proyecto](#estructura-del-proyecto)
5. [Uso](#uso)
6. [Funciones del Bot](#funciones-del-bot)
7. [Rutas Personalizadas](#rutas-personalizadas)
8. [Control de Estado del Bot](#control-de-estado-del-bot)
9. [Comandos Especiales](#comandos-especiales)
10. [Consideraciones Adicionales](#consideraciones-adicionales)

## Requisitos

- Node.js (versión 14 o superior).
- Cuenta en Slack con permisos para crear aplicaciones.
- Token de Slack Bot y App-Level Token para el modo **Socket Mode**.
- Permisos adecuados para el bot en el entorno de Slack.

## Instalación

### Clonar el Repositorio

```bash
git clone https://github.com/tu-repo/slack-bot-tech-support.git
cd slack-bot-tech-support
```

### Instalar Dependencias

Asegúrate de tener `Node.js` instalado y ejecuta el siguiente comando para instalar las dependencias necesarias:

```bash
npm install
```

### Configurar el Archivo `.env`

El bot utiliza un archivo `.env` para cargar las variables de entorno. Crea un archivo `.env` en la raíz del proyecto con el siguiente contenido:

```
SLACK_BOT_TOKEN=xoxb-xxxxxxxxxx-xxxxxxxxxxx-xxxxxxxxxxxx
SLACK_APP_TOKEN=xapp-1-xxxxxxxxxx-xxxxxxxxxxxxxx-xxxxxxxxxxxx
SLACK_SIGNING_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
PORT=3000
```

> Asegúrate de reemplazar los valores `xoxb-`, `xapp-` y `xxxxxxxx` por tus credenciales de Slack. Estas credenciales las puedes obtener en el panel de control de tu aplicación en [Slack API](https://api.slack.com/apps).

## Variables de Entorno

El archivo `.env` es fundamental para que el bot funcione correctamente. Aquí están las variables que necesitas definir:

- **SLACK_BOT_TOKEN**: El token de tu bot de Slack (formato `xoxb-...`).
- **SLACK_APP_TOKEN**: El App-Level Token (formato `xapp-...`).
- **SLACK_SIGNING_SECRET**: El secret token de Slack para verificar la autenticidad de las solicitudes.
- **PORT**: Puerto en el que se ejecutará la aplicación (por defecto 3000).

## Estructura del Proyecto

```
slack-bot-tech-support/
├── node_modules/                # Dependencias del proyecto
├── routes/                      # Rutas específicas del bot
│   ├── itSupportRoute.js        # Ruta para soporte de IT
│   ├── securityRoute.js         # Ruta para soporte de seguridad
│   ├── statsAccessRoute.js      # Ruta para el acceso a stats
├── users/
│   ├── getUserInfo.js           # Métodos relacionados con los usuarios (e.g., obtener correo)
├── utils/
│   ├── helpers.js               # Funciones compartidas para las rutas
│   ├── automaticMessages.js     # Mensajes automáticos personalizados
├── .env                         # Archivo de configuración de variables de entorno
├── .gitignore                   # Archivos a ignorar en Git
├── index.js                     # Archivo principal del bot
├── package.json                 # Información del proyecto y dependencias
└── package-lock.json            # Versión bloqueada de dependencias
```

### Descripción de Carpetas:

- **routes/**: Contiene los archivos de rutas, que son responsables de manejar los diferentes tipos de solicitudes y respuestas del bot.
- **users/**: Contiene las funciones relacionadas con los usuarios, como obtener el correo electrónico para determinar el idioma del mensaje.
- **utils/**: Contiene funciones reutilizables como generación de pares de palabras clave, verificación si el bot ya ha respondido, y los mensajes automáticos en distintos idiomas.

## Uso

### Iniciar el Bot

Para iniciar el bot, simplemente ejecuta el siguiente comando:

```bash
npm start
```

El bot estará ejecutándose en el puerto definido en tu archivo `.env` y estará conectado a tu cuenta de Slack para escuchar mensajes.

### Comandos Disponibles

El bot puede ser controlado directamente desde Slack utilizando comandos que permitan apagar o encender sus funciones de escucha.

- **/boton**: Activa el bot.
- **/botoff**: Desactiva el bot.

Estos comandos están restringidos a usuarios específicos, cuyo ID de Slack está registrado en el bot.

## Funciones del Bot

### 1. **Stats Access**
Esta ruta maneja solicitudes relacionadas con el acceso a la herramienta "Stats". El bot detecta palabras clave como "acceso" y "stats", y responde con un mensaje automático en español o portugués dependiendo del idioma del usuario.

### 2. **IT Support**
Esta ruta maneja problemas relacionados con productos de IT como Word, Excel, PowerPoint, etc. Si el mensaje contiene palabras clave como "acceso" y una de estas herramientas, el bot responde con una orientación hacia el canal de IT Support.

### 3. **Security**
Si el mensaje detecta problemas relacionados con herramientas de seguridad como Slack, Amplitude, Asana, el bot responde con un mensaje que redirige al canal de soporte de seguridad.

## Rutas Personalizadas

Cada ruta maneja palabras clave específicas y responde con un mensaje personalizado. Estas rutas utilizan pares de palabras clave (e.g., "acceso" y "stats") y responden si ambas palabras están presentes en el mensaje.

Las rutas están definidas en los archivos de `routes/`:

- **itSupportRoute.js**: Soporte para herramientas de IT.
- **securityRoute.js**: Soporte para herramientas de seguridad.
- **statsAccessRoute.js**: Soporte para acceso a Stats.

### Ejemplo de Configuración de Rutas:

```javascript
import { statsAccess } from './routes/statsAccessRoute.js';
import { itSupport } from './routes/itSupportRoute.js';
import { security } from './routes/securityRoute.js';

// Ejemplo de cómo el bot procesa cada ruta
app.message(async ({ message, say }) => {
    const messageText = message.text.toLowerCase();
    const lang = await userMethods.getLanguageFromEmail(message.user);

    await statsAccess.route(messageText, lang, say, message);
    await itSupport.route(messageText, lang, say, message);
    await security.route(messageText, lang, say, message);
});
```

## Control de Estado del Bot

El bot tiene la capacidad de ser activado o desactivado por ciertos usuarios autorizados. Cuando el bot está **desactivado**, no procesa mensajes.

- **Estado activo**: El bot escucha y responde a los mensajes.
- **Estado inactivo**: El bot no escucha ni responde a los mensajes.

### Usuarios Autorizados

Solo ciertos usuarios pueden activar o desactivar el bot. Los IDs de los usuarios autorizados están definidos en el archivo `index.js`:

```javascript
const authorizedUsers = ['U0143A872GP', 'U12345678', 'U87654321'];  // IDs de Slack autorizados
```

## Comandos Especiales

El bot puede ser activado o desactivado mediante comandos que solo los usuarios autorizados pueden usar:

- **/boton**: Activa el bot.
- **/botoff**: Desactiva el bot.

## Consideraciones Adicionales

1. **Permisos en Slack**:
   Asegúrate de que tu bot tenga los permisos adecuados en la configuración de OAuth & Permissions de Slack. Entre ellos, necesitarás:
   - `channels:history`
   - `groups:history`
   - `chat:write`
   - `users:read`
   - `commands`

2. **Modo Socket**:
   El bot usa **Socket Mode**, lo que significa que no necesita un servidor expuesto públicamente para recibir eventos de Slack.

3. **Reconexión Automática**:
   Si el bot se desconecta, intenta reconectar automáticamente.

---

## Contacto

Si tienes alguna duda sobre el proyecto o deseas contribuir, por favor contacta al administrador del repositorio.

---

Esta estructura de documentación debe proporcionar una visión clara de cómo configurar, ejecutar y usar tu bot de soporte técnico en Slack. Puedes agregar más detalles según las necesidades del proyecto.
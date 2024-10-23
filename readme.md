# Slack Bot de Soporte Técnico

Este proyecto es un bot de Slack diseñado para proporcionar asistencia técnica a través de un flujo de preguntas y respuestas interactivo. Utiliza un árbol de decisiones para guiar a los usuarios a través de diferentes opciones de soporte, con mensajes y opciones personalizables en varios idiomas (español y portugués).

## Características Principales

- **Interacción a través de Botones**: El bot ofrece un flujo de interacción donde los usuarios pueden seleccionar opciones mediante botones. Cada selección lleva a una nueva pregunta o a una respuesta específica según un árbol de decisiones.
- **Manejo de Idiomas**: El bot identifica el idioma del usuario basándose en su correo electrónico y ajusta los mensajes entre español y portugués.
- **Menciones Dinámicas a Equipos de Slack**: Utiliza un archivo `subteams.json` para mapear los nombres de los equipos a sus respectivos IDs de subgrupo, permitiendo que las menciones a equipos sean dinámicas y no hardcodeadas.
- **Mensajes Ephemerales**: Los mensajes enviados como respuesta a la interacción son visibles solo para el usuario que selecciona las opciones, manteniendo la privacidad de la interacción.

## Estructura del Árbol de Decisiones

El árbol de decisiones está definido en un archivo JSON (`decisionTree.json`) que determina la estructura de los mensajes y las opciones disponibles para cada etapa del flujo de interacción. El archivo `decisionTree.json` tiene la siguiente estructura:

### Ejemplo de Estructura del JSON

\`\`\`json
{
    "start": {
        "message": {
            "es": "Hola, ¿cómo podemos ayudarte hoy? Selecciona una opción:",
            "pt": "Olá, como podemos te ajudar hoje? Selecione uma opção:"
        },
        "options": [
            {
                "text": {
                    "es": "Triage de issue",
                    "pt": "Triagem de issue"
                },
                "next": "triage_issue"
            },
            {
                "text": {
                    "es": "Triage de problem",
                    "pt": "Triagem de problema"
                },
                "next": "triage_problem"
            },
            {
                "text": {
                    "es": "Prioridad ticket a TS en Zendesk",
                    "pt": "Prioridade de ticket para TS no Zendesk"
                },
                "next": "priority_ticket_ts"
            },
            {
                "text": {
                    "es": "Acceso a Stats / Admins",
                    "pt": "Acesso ao Stats / Admins"
                },
                "next": "access_stats_admins"
            },
            {
                "text": {
                    "es": "Acceso a otra herramienta",
                    "pt": "Acesso a outra ferramenta"
                },
                "next": "access_other_tool"
            }
        ]
    },
    "triage_issue": {
        "message": {
            "es": "<@l3-support-engineers>",
            "pt": "<@l3-support-engineers>"
        }
    },
    "triage_problem": {
        "message": {
            "es": "En este canal no realizamos triage de Problems...",
            "pt": "Neste canal não realizamos triagem de Problems..."
        },
        "options": [
            {
                "text": {
                    "es": "Necesito hablar con un humano",
                    "pt": "Preciso falar com um humano"
                },
                "next": "mention_ts_l3"
            }
        ]
    }
    // ... Otros nodos del árbol
}
\`\`\`

### Descripción del JSON

- **Nodos (`start`, `triage_issue`, `triage_problem`, etc.)**: Cada nodo del árbol de decisiones tiene un identificador único y puede contener un mensaje y un conjunto de opciones.
- **\`message\`**: Define el mensaje que el bot enviará cuando el flujo llegue a ese nodo. Los mensajes están disponibles en diferentes idiomas (\`es\` para español y \`pt\` para portugués).
- **\`options\`**: Es un array de opciones que el usuario puede seleccionar. Cada opción tiene un texto en varios idiomas y un campo \`next\` que define el siguiente nodo al que se dirige el flujo.
- **\`next\`**: Define el siguiente nodo en el flujo de decisiones basado en la selección del usuario.

### Ejemplo de Flujo

1. El bot comienza en el nodo \`start\` y envía el mensaje de bienvenida en el idioma del usuario.
2. El usuario selecciona una opción, como "Triage de issue".
3. El bot dirige al usuario al nodo \`triage_issue\`, enviando el mensaje correspondiente (puede ser una mención a un equipo de soporte).
4. Si el usuario selecciona "Necesito hablar con un humano" en cualquier parte del flujo, el bot puede dirigir al nodo \`mention_ts_l3\` para mencionar a un grupo de soporte específico.

### Configuración y Uso de los Subteams

El archivo \`subteams.json\` contiene un mapeo de nombres de equipos a sus IDs de subgrupo en Slack:

\`\`\`json
{
    "l3-support-engineers": "S0123456789",
    "ts-consumers": "S9876543210",
    "ts-merchants": "S1234567890",
    "ts-ecosystem": "S0987654321"
}
\`\`\`

La función \`interpolateSubteamMentions\` se utiliza para reemplazar menciones como \`<@l3-support-engineers>\` en el archivo \`decisionTree.json\` por su equivalente en el formato correcto de Slack \`<!subteam^SUBTEAM_ID>\`.

### Ejecución del Bot

Para iniciar el bot:

\`\`\`bash
npm start
\`\`\`

Para detener o activar el bot, los usuarios autorizados pueden usar los siguientes comandos en el canal:

- **Desactivar el bot**: \`/botoff\`
- **Activar el bot**: \`/boton\`

### Requisitos

- Node.js 14 o superior.
- Slack App configurada con permisos de \`chat:write\`, \`users:read\`, \`usergroups:read\`, \`channels:read\`.
- Variables de entorno configuradas en un archivo \`.env\`.

### Archivos y Estructura

- \`index.js\`: Archivo principal que gestiona la lógica del bot y las interacciones.
- \`decisionTree/decisionTree.json\`: Define el flujo de decisiones y los mensajes.
- \`utils/interpolateSubteamMentions.js\`: Función que convierte menciones de subteams a su formato correcto.
- \`utils/hasBotRepliedInThread.js\`: Verifica si el bot ya ha respondido en un hilo.
- \`subteams.json\`: Mapeo de nombres de grupos de soporte a sus IDs de Slack.

### Contribución

1. Crea un *fork* del repositorio.
2. Crea una nueva *branch* (\`feature/nueva-funcionalidad\`).
3. Realiza tus cambios y asegúrate de que todas las funciones nuevas estén documentadas y probadas.
4. Abre un *pull request* hacia la rama principal.


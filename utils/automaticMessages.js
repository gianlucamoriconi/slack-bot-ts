export const automaticMessages = {
    es: {
        statsAccess: `¡Hola! Si necesitás ayuda con el acceso a *Stats*, te pedimos que cargues un ticket acá: https://tiendanube.atlassian.net/servicedesk/customer/portal/12.\nSi esto no te sirvió, presioná en "Help".`,
        security: (tool) => `¡Hola! Entendí que necesitabas ayuda con acceso a *${tool}*, una herramienta que nosotros no gestionamos. Creo posible que lo gestionen en Security https://nuvemshop.slack.com/archives/C34MR9ASG.\nSi esto no te sirvió, presioná en "Help".`,
        itSupport: (tool) => `¡Hola! Si necesitás ayuda con el acceso a *${tool}*, te informamos que en este canal no gestionamos ese acceso, es posible que lo gestionen en IT Support https://nuvemshop.slack.com/archives/C06QDP170FP. \nSi esto no te sirvió, presioná en "Help".`,
    },
    pt: {
        statsAccess: `Olá! Se você precisar de ajuda com o acesso ao *Stats*, pedimos que você abra um ticket aqui: https://tiendanube.atlassian.net/servicedesk/customer/portal/12.\nSe isso não te ajudou, clique em "Help".`,
        security: (tool) => `Olá! Entendi que você precisava de ajuda para acessar *${tool}*, uma ferramenta que não gerenciamos. Eu acho que é possível que conseguir isso no canal Security https://nuvemshop.slack.com/archives/C34MR9ASG.\nSe isso não te ajudou, clique em "Help".`,
        itSupport: (tool) => `Olá! Se você precisar de ajuda com o acesso ao *${tool}*, informamos que neste canal não gerimos este acesso, é possível que possa ser gerido no canal IT Support https://nuvemshop.slack.com/archives/C06QDP170FP.\nSe isso não te ajudou, clique em "Help".`
    }
};

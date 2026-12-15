export interface PartnerConvenioData {
  slug: 'gpd' | 'punto180' | 'sap-office' | 'linkwork';
  partnerName: string;
  brandPrefix: string;
  brandHighlight: string;
  seo: {
    title: string;
    description: string;
    keywords?: string;
    canonical: string;
  };
  hero: {
    badge: string;
    titleLine1: string;
    titleHighlight: string;
    titleLine3: string;
    descriptionHtml: string;
    whatsappMessage: string;
    showSecondaryPlanCta?: boolean;
    locationsHeading: string;
    locationsText: string;
    cardKicker: string;
    cardFeatures: string[];
  };
  omnichannel: {
    kicker: string;
    titlePrefix: string;
    titleHighlight: string;
    subtitle: string;
    whatsappDesc: string;
    messengerDesc: string;
    webchatDesc: string;
    phoneDesc: string;
  };
  plan: {
    kicker: string;
    compareOldPrice?: string;
    headingPrefix: string;
    headingHighlight: string;
    subtitle: string;
    featuredTitle: string;
    featuredDesc: string;
    usersTitle: string;
    usersDesc: string;
    usersBadge: string;
    appsTitle: string;
    appsDesc: string;
    minutesTitle: string;
    minutesDesc: string;
  };
  fiscal: {
    badge: string;
    titleLine1: string;
    titleHighlight: string;
    paragraphsHtml: string[];
    emitter: string;
    domicile: string;
  };
  platform: {
    kicker: string;
    descriptionHtml: string;
    feature1Title: string;
    feature1Desc: string;
    feature2Title: string;
    feature2Desc: string;
  };
}

export const PARTNERS_CONVENIO: Record<PartnerConvenioData['slug'], PartnerConvenioData> = {
  gpd: {
    slug: 'gpd',
    partnerName: 'GPD Business Center',
    brandPrefix: 'GPD ',
    brandHighlight: 'Business Center',
    seo: {
      title: 'Convenio Telvy & GPD Business Center | Conmutador PBX Cloud $669/mes',
      description:
        'Conmutador virtual en la nube para empresas en GPD Business Center por $669 MXN/mes para 10 usuarios. Extensiones móviles, Lada local, WhatsApp y recibo timbrado fiscalmente.',
      keywords:
        'conmutador virtual gpd, pbx cloud gpd business center, telefonia voip queretaro, conmutador pbx pyme',
      canonical: 'https://telvy.net/gpd/'
    },
    hero: {
      badge: 'CONVENIO EXCLUSIVO GPD BUSINESS CENTER',
      titleLine1: 'Cada llamada perdida',
      titleHighlight: 'es una venta para',
      titleLine3: 'tu competencia.',
      descriptionHtml:
        'Deja de perder prospectos por líneas ocupadas o mala atención. Equipa a tu empresa en <strong>GPD Business Center</strong> con un <strong>Conmutador Virtual PBX Cloud</strong> con extensiones móviles, WhatsApp centralizado y contestador automático por solo <strong>$669 MXN/mes para 10 usuarios</strong>. Sin plazos forzosos.',
      whatsappMessage: 'Hola, me interesa el convenio de telefonía GPD Business Center',
      locationsHeading: 'Ubicaciones GPD con Cobertura Local',
      locationsText: 'Central Park • Bernardo Quintana • Antea • El Refugio',
      cardKicker: 'PAQUETE EMPRESARIAL CLOUD',
      cardFeatures: [
        '10 Extensiones Cloud (Celular o PC)',
        'Conmutador Virtual PBX Cloud',
        'Portabilidad de Número Fijo 100% Gratis',
        'Sin Plazos Forzosos ($0 en Equipos)'
      ]
    },
    omnichannel: {
      kicker: 'HERRAMIENTAS DE ALTO RENDIMIENTO',
      titlePrefix: 'Todo lo que tu equipo necesita para ',
      titleHighlight: 'vender y atender mejor',
      subtitle:
        'Potencia la imagen institucional de tu empresa en GPD Business Center con tecnología de comunicación unificada.',
      whatsappDesc:
        'Control total de tus prospectos. Evita que las conversaciones se pierdan en celulares privados. Centraliza WhatsApp Business y distribuye chats entre tu equipo.',
      messengerDesc:
        'Atención inmediata en redes. Centraliza las consultas de tu página de Facebook para responder en tiempo real desde la misma consola sin cambiar de pantalla.',
      webchatDesc:
        'Chat Web & Click-to-Call. Convierte visitantes web en clientes calificados. Responde chats en vivo e inicia llamadas de voz directas con un solo clic.',
      phoneDesc:
        'Tu Oficina en el Bolsillo. Responde llamadas corporativas desde la app en tu celular o PC usando el número oficial de tu empresa. Nunca expongas tu número personal.'
    },
    plan: {
      kicker: 'EFICIENCIA FINANCIERA PARA PYMES',
      compareOldPrice: '$30,000',
      headingPrefix: 'Reemplaza conmutadores de ',
      headingHighlight: '$669 MXN/mes',
      subtitle:
        'Mantén a tu equipo 100% conectado sin invertir en hardware costoso ni contratos forzosos. Diseñado para miembros en GPD Business Center.',
      featuredTitle: 'Paquete Empresarial PBX Cloud',
      featuredDesc:
        'Paquete completo por un costo fijo de $669 MXN/mes que incluye hasta 10 extensiones corporativas. Transparencia total sin cargos ocultos, sin plazos forzosos y con facturación mensual.',
      usersTitle: 'Hasta 10 Extensiones Cloud',
      usersDesc:
        'Tu equipo responde llamadas en su smartphone o computadora sin importar en dónde se encuentre, manteniendo una comunicación fluida.',
      usersBadge: 'EXTENSIONES INCLUIDAS',
      appsTitle: 'Apps iOS / Android ($0 Equipos)',
      appsDesc:
        'Cero inversión en hardware. Atiende llamadas de negocios en tu celular con tu número corporativo sin exponer tu número personal.',
      minutesTitle: 'Llamadas & Minutos Incluidos',
      minutesDesc:
        'Bolsa de minutos salientes lista para conectar a números fijos y celulares de México, Estados Unidos y Canadá sin sorpresas en tu factura.'
    },
    fiscal: {
      badge: 'FACTURACIÓN OFICIAL',
      titleLine1: 'Tu Recibo Telefónico',
      titleHighlight: 'Timbrado Fiscalmente',
      paragraphsHtml: [
        'En Telvy expedimos mes a mes tu factura electrónica oficial (CFDI v4.0) debidamente timbrada fiscalmente por los servicios de telefonía contratados en tu oficina de <strong>GPD Business Center</strong>.'
      ],
      emitter: 'Telvy',
      domicile: 'Oficina GPD Business Center'
    },
    platform: {
      kicker: 'TECNOLOGÍA DE GRADO INFRAESTRUCTURA',
      descriptionHtml:
        'No arriesgues la comunicación de tu empresa con soluciones inestables. Operamos sobre <strong>3CX</strong>, el estándar mundial de conmutadores PBX Cloud con 99.99% Uptime y llamadas con calidad Voz HD.',
      feature1Title: 'Imagen Corporativa',
      feature1Desc: 'Contestador automático (IVR), colas de espera inteligentes y grabación de llamadas.',
      feature2Title: 'Configuración Inmediata',
      feature2Desc: 'Aprovisionamiento QR: escanea y activa la app en tu celular en solo 2 segundos.'
    }
  },

  punto180: {
    slug: 'punto180',
    partnerName: 'Punto180',
    brandPrefix: 'PUNTO',
    brandHighlight: '180',
    seo: {
      title: 'Convenio Telvy & Punto180 | Conmutador PBX Cloud $669/mes',
      description:
        'Conmutador virtual en la nube para miembros y empresas en Punto180 Querétaro por $669 MXN/mes para 10 usuarios. Extensiones móviles, Lada local, WhatsApp y recibo timbrado fiscalmente.',
      keywords:
        'conmutador virtual punto180, pbx cloud queretaro, coworking punto180 telefonia, telefonia voip queretaro, conmutador pbx pyme, lada 442 virtual',
      canonical: 'https://telvy.net/punto180/'
    },
    hero: {
      badge: 'CONVENIO EXCLUSIVO COMUNIDAD PUNTO180',
      titleLine1: 'Cada llamada perdida',
      titleHighlight: 'es una venta para',
      titleLine3: 'tu competencia.',
      descriptionHtml:
        'Deja de perder prospectos por líneas ocupadas o responder desde celulares personales. Equipa a tu empresa en <strong>Punto180 Coworking &amp; Oficinas</strong> con un <strong>Conmutador Virtual PBX Cloud</strong> con extensiones móviles, WhatsApp centralizado y contestador automático por solo <strong>$669 MXN/mes para 10 usuarios</strong>. Sin plazos forzosos.',
      whatsappMessage: 'Hola, me interesa el convenio de telefonía Punto180',
      locationsHeading: 'Ubicación Punto180 con Cobertura Local',
      locationsText: 'Av. Universidad Oriente #180 • San Javier / Centro Querétaro • Lada 442 & Nacional',
      cardKicker: 'PAQUETE EMPRESARIAL CLOUD',
      cardFeatures: [
        '10 Extensiones Cloud (Celular o PC)',
        'Conmutador Virtual PBX Cloud',
        'Portabilidad de Número Fijo 100% Gratis',
        'Sin Plazos Forzosos ($0 en Equipos)'
      ]
    },
    omnichannel: {
      kicker: 'HERRAMIENTAS DE ALTO RENDIMIENTO',
      titlePrefix: 'Todo lo que tu equipo necesita para ',
      titleHighlight: 'vender y atender mejor',
      subtitle:
        'Potencia la imagen institucional de tu empresa en Punto180 con tecnología de comunicación unificada de última generación.',
      whatsappDesc:
        'Control total de tus prospectos. Evita que las conversaciones se pierdan en celulares privados. Centraliza WhatsApp Business y distribuye chats entre tu equipo.',
      messengerDesc:
        'Atención inmediata en redes. Centraliza las consultas de tu página de Facebook para responder en tiempo real desde la misma consola sin cambiar de pantalla.',
      webchatDesc:
        'Chat Web & Click-to-Call. Convierte visitantes web en clientes calificados. Responde chats en vivo e inicia llamadas de voz directas con un solo clic.',
      phoneDesc:
        'Tu Oficina en el Bolsillo. Responde llamadas corporativas desde la app en tu celular o PC usando el número oficial de tu empresa. Nunca expongas tu número personal.'
    },
    plan: {
      kicker: 'EFICIENCIA FINANCIERA PARA PYMES Y PROFESIONISTAS',
      compareOldPrice: '$30,000',
      headingPrefix: 'Reemplaza conmutadores de ',
      headingHighlight: '$669 MXN/mes',
      subtitle:
        'Mantén a tu equipo 100% conectado sin invertir en hardware costoso ni contratos forzosos. Diseñado para miembros y empresas en Punto180.',
      featuredTitle: 'Paquete Empresarial PBX Cloud',
      featuredDesc:
        'Paquete completo por un costo fijo de $669 MXN/mes que incluye hasta 10 extensiones corporativas. Transparencia total sin cargos ocultos, sin plazos forzosos y con facturación mensual.',
      usersTitle: 'Hasta 10 Extensiones Cloud',
      usersDesc:
        'Tu equipo responde llamadas en su smartphone o computadora sin importar si trabaja en Punto180, en casa o de viaje.',
      usersBadge: 'EXTENSIONES INCLUIDAS',
      appsTitle: 'Apps iOS / Android ($0 Equipos)',
      appsDesc:
        'Cero inversión en hardware. Atiende llamadas de negocios en tu celular con tu número corporativo sin exponer tu número personal.',
      minutesTitle: 'Llamadas & Minutos Incluidos',
      minutesDesc:
        'Bolsa de minutos salientes lista para conectar a números fijos y celulares de México, Estados Unidos y Canadá sin sorpresas en tu factura.'
    },
    fiscal: {
      badge: 'FACTURACIÓN OFICIAL',
      titleLine1: 'Tu Recibo Telefónico',
      titleHighlight: 'Timbrado Fiscalmente',
      paragraphsHtml: [
        'En Telvy expedimos mes a mes tu factura electrónica oficial (CFDI v4.0) debidamente timbrada fiscalmente por los servicios de telefonía contratados para tu negocio u oficina en <strong>Punto180 Coworking</strong>.'
      ],
      emitter: 'Telvy',
      domicile: 'Oficina / Coworking Punto180'
    },
    platform: {
      kicker: 'TECNOLOGÍA DE GRADO INFRAESTRUCTURA',
      descriptionHtml:
        'No arriesgues la comunicación de tu empresa con soluciones inestables. Operamos sobre <strong>3CX</strong>, el estándar mundial de conmutadores PBX Cloud con 99.99% Uptime y llamadas con calidad Voz HD.',
      feature1Title: 'Imagen Corporativa',
      feature1Desc: 'Contestador automático (IVR), colas de espera inteligentes y grabación de llamadas.',
      feature2Title: 'Configuración Inmediata',
      feature2Desc: 'Aprovisionamiento QR: escanea y activa la app en tu celular en solo 2 segundos.'
    }
  },

  'sap-office': {
    slug: 'sap-office',
    partnerName: 'SAP Office',
    brandPrefix: 'SAP ',
    brandHighlight: 'Office',
    seo: {
      title: 'Convenio Telvy & SAP Office | Telefonía Empresarial a Bajo Costo',
      description:
        'Oferta exclusiva para miembros de SAP Office: Conmutador Virtual 3CX por $669/mes para 10 usuarios. Incluye número telefónico, apps iOS/Android, saldo y comprobante de domicilio.',
      canonical: 'https://telvy.net/sap-office/'
    },
    hero: {
      badge: 'Convenio Exclusivo SAP Office',
      titleLine1: 'Telefonía',
      titleHighlight: 'de Alta Gama,',
      titleLine3: 'Costo Inteligente.',
      descriptionHtml:
        'Potencia la comunicación de tu oficina en <strong>SAP Office</strong> con nuestro plan preferencial todo incluido sobre infraestructura <strong>3CX</strong>. <strong>Donde está SAP Office, está Telvy:</strong> cobertura local garantizada en sus instalaciones.',
      whatsappMessage: 'Hola, me interesa el convenio de telefonía SAP Office',
      showSecondaryPlanCta: true,
      locationsHeading: 'Ubicación SAP Office con Cobertura Local',
      locationsText: 'Querétaro (Av. Tecnológico 100, Edificio NIPPO)',
      cardKicker: 'PLAN ESPECIAL CONVENIO',
      cardFeatures: [
        'Hasta 10 Usuarios / Extensiones',
        'Conmutador Virtual en la Nube',
        'Contratación en Minutos',
        'Aplicaciones Móviles iOS y Android'
      ]
    },
    omnichannel: {
      kicker: 'CONECTIVIDAD UNIFICADA',
      titlePrefix: 'Tus Canales en ',
      titleHighlight: 'un mismo lugar',
      subtitle:
        'Centraliza la comunicación de tu negocio. Conecta tus principales canales de atención directamente al Conmutador Virtual 3CX y atiende a todos tus clientes desde una sola pantalla integrada.',
      whatsappDesc:
        'Responde mensajes, comparte catálogos y automatiza respuestas de tu cuenta de WhatsApp Business directamente en tu conmutador, asignando chats a múltiples agentes.',
      messengerDesc:
        'Centraliza las consultas de la página de Facebook de tu empresa. Tus agentes podrán responder mensajes de forma rápida y eficiente en el mismo tablero.',
      webchatDesc:
        'Convierte visitantes en clientes. Instala el widget de chat en vivo en tu sitio web y atiende consultas al instante, transfiriendo chats a llamadas con un solo clic.',
      phoneDesc:
        'Telefonía IP con Voz HD. Realiza y recibe llamadas corporativas desde extensiones de oficina, computadoras o teléfonos móviles con seguridad encriptada.'
    },
    plan: {
      kicker: 'Estructura del Plan',
      headingPrefix: 'Todo lo que ',
      headingHighlight: 'necesitas',
      subtitle:
        'Diseñado específicamente para cubrir los requerimientos de comunicación y conectividad de las empresas modernas que operan en SAP Office.',
      featuredTitle: 'Inversión Mínima Preferencial',
      featuredDesc:
        'Accede a telefonía corporativa de primer nivel por un costo fijo mensual sin cargos ocultos, sin contratos forzosos y con total transparencia.',
      usersTitle: 'Hasta 10 Usuarios',
      usersDesc:
        'Ideal para equipos en crecimiento. Asigna una extensión dedicada a cada miembro de tu equipo sin elevar la tarifa mensual.',
      usersBadge: 'EXTENSIONES ILIMITADAS',
      appsTitle: 'Apps iOS / Android',
      appsDesc:
        'Lleva tu extensión de oficina a donde vayas. Realiza y recibe llamadas corporativas en tu smartphone utilizando internet sin consumir tu plan personal.',
      minutesTitle: 'Saldo de Minutos',
      minutesDesc:
        'El plan incluye una bolsa de saldo mensual de minutos salientes listos para usarse a celulares, números locales y larga distancia internacional.'
    },
    fiscal: {
      badge: 'COMPROBANTE DE SERVICIO OFICIAL',
      titleLine1: 'Tu Recibo Telefónico',
      titleHighlight: 'para Trámites Fiscales',
      paragraphsHtml: [
        'En Telvy comercializamos estrictamente servicios de telefonía y conectividad. Para tu oficina en <strong>SAP Office</strong>, expedimos mes a mes un recibo telefónico oficial debidamente timbrado por los servicios contratados.',
        'Si bien este recibo fiscal puede ser utilizado como comprobante de domicilio para diversos trámites, debido a que los criterios de aceptación de documentos dependen de las normativas vigentes de la institución que los reciba, la validación y el éxito de su trámite queda bajo la entera responsabilidad de su área contable o de gestión.'
      ],
      emitter: 'Telvy S.A. de C.V.',
      domicile: 'Oficina SAP Office'
    },
    platform: {
      kicker: 'Infraestructura de Clase Mundial',
      descriptionHtml:
        'No arriesgues la comunicación de tu negocio con soluciones genéricas. Todo nuestro flujo de llamadas corre bajo la plataforma de <strong>3CX</strong>, el software de telefonía líder a nivel mundial que garantiza una estabilidad del 99.99% y una calidad de audio superior (Voz HD).',
      feature1Title: 'Seguridad Encriptada',
      feature1Desc: 'Llamadas encriptadas de extremo a extremo contra intercepciones.',
      feature2Title: 'Aprovisionamiento QR',
      feature2Desc: 'Escanea un código QR desde la consola y configura tu app móvil en 2 segundos.'
    }
  },

  linkwork: {
    slug: 'linkwork',
    partnerName: 'LinkWork',
    brandPrefix: 'Link',
    brandHighlight: 'Work',
    seo: {
      title: 'Convenio Telvy & LinkWork | Telefonía Empresarial a Bajo Costo',
      description:
        'Oferta exclusiva para miembros de LinkWork: Conmutador Virtual 3CX por $669/mes para 10 usuarios. Incluye número telefónico, apps iOS/Android, saldo y comprobante de domicilio.',
      canonical: 'https://telvy.net/linkwork/'
    },
    hero: {
      badge: 'Convenio Exclusivo LinkWork',
      titleLine1: 'Telefonía',
      titleHighlight: 'de Alta Gama,',
      titleLine3: 'Costo Inteligente.',
      descriptionHtml:
        'Potencia la comunicación de tu oficina en <strong>LinkWork</strong> con nuestro plan preferencial todo incluido sobre infraestructura <strong>3CX</strong>. <strong>Donde está LinkWork, está Telvy:</strong> cobertura local garantizada en cada una de sus sedes.',
      whatsappMessage: 'Hola, me interesa el convenio de telefonía LinkWork',
      showSecondaryPlanCta: true,
      locationsHeading: 'Ubicaciones LinkWork con Cobertura Local',
      locationsText: 'CDMX • San Luis Potosí • Chihuahua • Querétaro • Metepec • Tijuana • Cuicuilco',
      cardKicker: 'PLAN ESPECIAL CONVENIO',
      cardFeatures: [
        'Hasta 10 Usuarios / Extensiones',
        'Conmutador Virtual en la Nube',
        'Contratación en Minutos',
        'Aplicaciones Móviles iOS y Android'
      ]
    },
    omnichannel: {
      kicker: 'CONECTIVIDAD UNIFICADA',
      titlePrefix: 'Tus Canales en ',
      titleHighlight: 'un mismo lugar',
      subtitle:
        'Centraliza la comunicación de tu negocio. Conecta tus principales canales de atención directamente al Conmutador Virtual 3CX y atiende a todos tus clientes desde una sola pantalla integrada.',
      whatsappDesc:
        'Responde mensajes, comparte catálogos y automatiza respuestas de tu cuenta de WhatsApp Business directamente en tu conmutador, asignando chats a múltiples agentes.',
      messengerDesc:
        'Centraliza las consultas de la página de Facebook de tu empresa. Tus agentes podrán responder mensajes de forma rápida y eficiente en el mismo tablero.',
      webchatDesc:
        'Convierte visitantes en clientes. Instala el widget de chat en vivo en tu sitio web y atiende consultas al instante, transfiriendo chats a llamadas con un solo clic.',
      phoneDesc:
        'Telefonía IP con Voz HD. Realiza y recibe llamadas corporativas desde extensiones de oficina, computadoras o teléfonos móviles con seguridad encriptada.'
    },
    plan: {
      kicker: 'Estructura del Plan',
      headingPrefix: 'Todo lo que ',
      headingHighlight: 'necesitas',
      subtitle:
        'Diseñado específicamente para cubrir los requerimientos de comunicación y conectividad de las empresas modernas que operan en LinkWork.',
      featuredTitle: 'Inversión Mínima Preferencial',
      featuredDesc:
        'Accede a telefonía corporativa de primer nivel por un costo fijo mensual sin cargos ocultos, sin contratos forzosos y con total transparencia.',
      usersTitle: 'Hasta 10 Usuarios',
      usersDesc:
        'Ideal para equipos en crecimiento. Asigna una extensión dedicada a cada miembro de tu equipo sin elevar la tarifa mensual.',
      usersBadge: 'EXTENSIONES ILIMITADAS',
      appsTitle: 'Apps iOS / Android',
      appsDesc:
        'Lleva tu extensión de oficina a donde vayas. Realiza y recibe llamadas corporativas en tu smartphone utilizando internet sin consumir tu plan personal.',
      minutesTitle: 'Saldo de Minutos',
      minutesDesc:
        'El plan incluye una bolsa de saldo mensual de minutos salientes listos para usarse a celulares, números locales y larga distancia internacional.'
    },
    fiscal: {
      badge: 'COMPROBANTE DE SERVICIO OFICIAL',
      titleLine1: 'Tu Recibo Telefónico',
      titleHighlight: 'para Trámites Fiscales',
      paragraphsHtml: [
        'En Telvy comercializamos estrictamente servicios de telefonía y conectividad. Para tu oficina en <strong>LinkWork</strong>, expedimos mes a mes un recibo telefónico oficial debidamente timbrado por los servicios contratados.',
        'Si bien este recibo fiscal puede ser utilizado como comprobante de domicilio para diversos trámites, debido a que los criterios de aceptación de documentos dependen de las normativas vigentes de la institución que los reciba, la validación y el éxito de su trámite queda bajo la entera responsabilidad de su área contable o de gestión.'
      ],
      emitter: 'Telvy S.A. de C.V.',
      domicile: 'Oficina LinkWork'
    },
    platform: {
      kicker: 'Infraestructura de Clase Mundial',
      descriptionHtml:
        'No arriesgues la comunicación de tu negocio con soluciones genéricas. Todo nuestro flujo de llamadas corre bajo la plataforma de <strong>3CX</strong>, el software de telefonía líder a nivel mundial que garantiza una estabilidad del 99.99% y una calidad de audio superior (Voz HD).',
      feature1Title: 'Seguridad Encriptada',
      feature1Desc: 'Llamadas encriptadas de extremo a extremo contra intercepciones.',
      feature2Title: 'Aprovisionamiento QR',
      feature2Desc: 'Escanea un código QR desde la consola y configura tu app móvil en 2 segundos.'
    }
  }
};

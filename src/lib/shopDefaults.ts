export type ProductType = 'stock' | 'dropshipping';

export type OrderStatus =
  | 'nouvelle'
  | 'confirmée'
  | 'payée'
  | 'commandée chez le fournisseur'
  | 'expédiée'
  | 'livrée'
  | 'annulée'
  | 'pending'
  | 'converted_debt'
  | 'converted_payment'
  | 'dismissed';

export const STOREFRONT_ORDER_STATUSES: Array<{
  value: OrderStatus;
  label: string;
}> = [
  { value: 'nouvelle', label: 'Nouvelle' },
  { value: 'confirmée', label: 'Confirmée' },
  { value: 'payée', label: 'Payée' },
  { value: 'commandée chez le fournisseur', label: 'Commandée chez le fournisseur' },
  { value: 'expédiée', label: 'Expédiée' },
  { value: 'livrée', label: 'Livrée' },
  { value: 'annulée', label: 'Annulée' },
];

export interface SellingPoints {
  fabrication: string;
  materiaux: string;
  engagement: string;
  style: string;
}

export const DEFAULT_SELLING_POINTS: SellingPoints = {
  fabrication: 'Finitions soignées et contrôle qualité avant expédition depuis Dakar.',
  materiaux: 'Matières sélectionnées pour le climat ouest-africain et le confort quotidien.',
  engagement: 'Paiement sécurisé via Wave, Orange Money ou à la livraison.',
  style: 'Coupe moderne et détails élégants pensés pour chaque occasion.',
};

export interface ShopPolicies {
  cgv: string;
  mentions_legales: string;
  confidentialite: string;
  livraison: string;
  retours: string;
}

export const POLICY_LABELS: Array<{ key: keyof ShopPolicies; title: string }> = [
  { key: 'cgv', title: 'Conditions générales de vente (CGV)' },
  { key: 'mentions_legales', title: 'Mentions légales' },
  { key: 'confidentialite', title: 'Politique de confidentialité' },
  { key: 'livraison', title: 'Politique de livraison' },
  { key: 'retours', title: 'Politique de retours et échanges' },
];

export function getDefaultPolicies(params: {
  shopName?: string | null;
  city?: string | null;
  address?: string | null;
  whatsapp?: string | null;
  returnDays?: number | null;
}): ShopPolicies {
  const shop = params.shopName?.trim() || '[NOM_BOUTIQUE]';
  const city = params.city?.trim() || 'Dakar';
  const addr = params.address?.trim() || '[ADRESSE COMPLETE A COMPLETER]';
  const wa = params.whatsapp?.trim() || '[NUMERO WHATSAPP]';
  const retDays = params.returnDays && params.returnDays > 0 ? params.returnDays : 7;

  const disclaimer =
    'Note importante : modèle indicatif adapté au commerce au Sénégal, à faire relire et valider par un juriste.';

  return {
    cgv: `${disclaimer}\n\n1. Objet\nLes présentes conditions régissent les ventes de produits proposées par ${shop} (située à ${city}, Sénégal) sur sa boutique en ligne.\n\n2. Prix et paiement\nLes prix sont affichés en Francs CFA (FCFA) toutes taxes comprises. Le client règle sa commande par Wave, Orange Money ou en espèces à la livraison selon les options proposées.\n\n3. Disponibilité et commandes sur mesure / import\nCertains articles sont disponibles en stock à ${city} et d'autres sont commandés auprès de nos fournisseurs partenaires après confirmation ou paiement de la commande.\n\n4. Service client\nPour toute question : WhatsApp ${wa}.`,
    mentions_legales: `${disclaimer}\n\nÉditeur de la boutique : ${shop}\nAdresse : ${addr}, ${city}, Sénégal\nTéléphone / WhatsApp : ${wa}\nNuméro NINEA : [NINEA A COMPLETER]\nNuméro RCCM : [RCCM A COMPLETER]\n\nHébergement technique : plateforme Kayma.`,
    confidentialite: `${disclaimer}\n\nCollecte des données\nLors de votre commande, ${shop} collecte uniquement les informations nécessaires au traitement et à la livraison : nom complet, numéro WhatsApp, ville, quartier et adresse.\n\nUtilisation\nCes coordonnées ne sont jamais vendues à des tiers. Elles servent exclusivement à confirmer votre commande, assurer le suivi de livraison et gérer le service après-vente au Sénégal.\n\nContact pour vos droits : ${wa}.`,
    livraison: `${disclaimer}\n\nZones desservies\nNous livrons à Dakar, Ziguinchor et dans les principales régions du Sénégal.\n\nDélais estimés\n• Articles en stock local : expédition sous 24h à 72h selon votre zone.\n• Articles commandés auprès de nos fournisseurs : délai supplémentaire précisé sur chaque fiche produit.\n\nFrais de livraison\nLes frais exacts s'affichent lors du choix de votre zone au moment de la commande.`,
    retours: `${disclaimer}\n\nDélai de retour\nVous disposez de ${retDays} jours après réception pour demander un échange ou un avoir si un article présente un défaut manifeste ou ne correspond pas à la taille commandée.\n\nConditions\nL'article doit être neuf, non porté, avec ses étiquettes et son emballage d'origine.\n\nProcédure\nContactez notre service client sur WhatsApp au ${wa} avec votre numéro de commande et une photo de l'article.`,
  };
}

export const HEADING_FONT_OPTIONS = [
  { value: 'Playfair Display', label: 'Playfair Display (Éditorial)' },
  { value: 'Cormorant Garamond', label: 'Cormorant Garamond (Maison chic)' },
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Moderne)' },
] as const;

export const BODY_FONT_OPTIONS = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Lisible)' },
  { value: 'DM Sans', label: 'DM Sans (Épurée)' },
] as const;

export const DEFAULT_DELIVERY_ZONES = [
  { name: 'Dakar & Banlieue', fee: 1500, minDays: 1, maxDays: 2 },
  { name: 'Ziguinchor', fee: 3500, minDays: 2, maxDays: 4 },
  { name: 'Autres régions du Sénégal', fee: 4000, minDays: 3, maxDays: 5 },
] as const;

export const STARTER_COLLECTIONS = [
  {
    title: 'Robes & Kaftans',
    slug: 'robes-et-kaftans',
    description: 'Coupes fluides et matières nobles pour vos journées et cérémonies.',
    imageUrl: '/shop-assets/kaftan-emeraude.jpg',
    sortOrder: 1,
  },
  {
    title: 'Sacs & Maroquinerie',
    slug: 'sacs-et-maroquinerie',
    description: 'Sacs structurés en raphia tressé et cuir travaillé avec soin.',
    imageUrl: '/shop-assets/sac-raphia.jpg',
    sortOrder: 2,
  },
  {
    title: 'Bijoux & Foulards',
    slug: 'bijoux-et-foulards',
    description: 'Parures dorées et foulards en soie imprimée aux nuances émeraude et or.',
    imageUrl: '/shop-assets/parure-or.jpg',
    sortOrder: 3,
  },
] as const;

export interface StarterProductSeed {
  collectionSlug: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  productType: ProductType;
  supplierName: string;
  supplierUrl: string;
  supplierPrice: number;
  supplierDeliveryDays: number;
  images: string[];
  sellingPoints: SellingPoints;
  variants: Array<{
    name: string;
    value: string;
    price: number;
    imageUrl: string;
  }>;
}

export const STARTER_PRODUCTS: StarterProductSeed[] = [
  {
    collectionSlug: 'robes-et-kaftans',
    name: 'Kaftan Émeraude Brodé Or',
    slug: 'kaftan-emeraude-brode-or',
    description:
      'Kaftan long en coton soyeux vert émeraude rehaussé de broderies dorées fines au col et aux poignets. Tomber fluide et respirant adapté au climat de Dakar.',
    price: 38000,
    productType: 'stock',
    supplierName: 'Atelier Médina Couture (Dakar)',
    supplierUrl: 'https://atelier-dakar.local/kaftan-emeraude',
    supplierPrice: 22000,
    supplierDeliveryDays: 0,
    images: ['/shop-assets/kaftan-emeraude.jpg', '/shop-assets/hero-mode.jpg'],
    sellingPoints: {
      fabrication: 'Confectionné et brodé en petite série par nos artisans partenaires à Dakar.',
      materiaux: 'Coton satiné doux, respirant et agréable sur peau sensible.',
      engagement: 'Paiement à la livraison possible à Dakar ou règlement Wave / Orange Money.',
      style: 'Silhouette ample élégante pour cérémonies, bureau chic ou sorties du soir.',
    },
    variants: [
      {
        name: 'Finition',
        value: 'Vert Émeraude · Taille M/L',
        price: 38000,
        imageUrl: '/shop-assets/kaftan-emeraude.jpg',
      },
      {
        name: 'Finition',
        value: 'Édition Atelier · Taille XL',
        price: 40000,
        imageUrl: '/shop-assets/hero-mode.jpg',
      },
    ],
  },
  {
    collectionSlug: 'robes-et-kaftans',
    name: 'Ensemble Tunic & Étole Soie',
    slug: 'ensemble-tunic-etole-soie',
    description:
      'Ensemble coordonné associant une coupe moderne à une étole légère assortie, idéal pour recevoir ou voyager avec distinction.',
    price: 45000,
    productType: 'dropshipping',
    supplierName: 'Maison Textile Casablanca Import',
    supplierUrl: 'https://supplier.example.com/ensemble-soie',
    supplierPrice: 27000,
    supplierDeliveryDays: 7,
    images: ['/shop-assets/hero-mode.jpg', '/shop-assets/kaftan-emeraude.jpg'],
    sellingPoints: {
      fabrication: 'Importation directe auprès d’un atelier partenaire sélectionné, vérifié à l’arrivée.',
      materiaux: 'Mélange viscose et soie légère à tenue souple sans froisser.',
      engagement: 'Commandé pour vous dès validation, avec suivi WhatsApp à chaque étape.',
      style: 'Teintes émeraude et touches dorées faciles à accessoiriser.',
    },
    variants: [
      {
        name: 'Couleur',
        value: 'Émeraude & Or',
        price: 45000,
        imageUrl: '/shop-assets/hero-mode.jpg',
      },
      {
        name: 'Couleur',
        value: 'Vert Profond',
        price: 45000,
        imageUrl: '/shop-assets/kaftan-emeraude.jpg',
      },
    ],
  },
  {
    collectionSlug: 'sacs-et-maroquinerie',
    name: 'Sac Cabas Raphia & Cuir Caramel',
    slug: 'sac-cabas-raphia-cuir',
    description:
      'Sac structuré mêlant raphia tressé à la main et empiècements en cuir souple caramel, doté d’un fermoir doré sécurisé.',
    price: 29500,
    productType: 'stock',
    supplierName: 'Coopérative Artisanale Thiès & Ziguinchor',
    supplierUrl: 'https://atelier-ziguinchor.local/sac-raphia',
    supplierPrice: 17500,
    supplierDeliveryDays: 0,
    images: ['/shop-assets/sac-raphia.jpg', '/shop-assets/atelier-dakar.jpg'],
    sellingPoints: {
      fabrication: 'Tressage artisanal combiné à des finitions sellier renforcées.',
      materiaux: 'Raphia naturel traité et cuir véritable souple résistant au quotidien.',
      engagement: 'Disponible immédiatement en stock pour expédition rapide.',
      style: 'Format parfait pour portefeuille, téléphone, lunettes et trousse beauté.',
    },
    variants: [
      {
        name: 'Couleur',
        value: 'Naturel & Cuir Caramel',
        price: 29500,
        imageUrl: '/shop-assets/sac-raphia.jpg',
      },
      {
        name: 'Couleur',
        value: 'Édition Atelier & Bandoulière',
        price: 32000,
        imageUrl: '/shop-assets/atelier-dakar.jpg',
      },
    ],
  },
  {
    collectionSlug: 'sacs-et-maroquinerie',
    name: 'Pochette Soirée Or & Raphia',
    slug: 'pochette-soiree-or-raphia',
    description:
      'Pochette raffinée à chaîne amovible dorée, conçue pour accompagner vos tenues de fête, mariages et dîners.',
    price: 22000,
    productType: 'dropshipping',
    supplierName: 'Atelier Maroquinerie Export',
    supplierUrl: 'https://supplier.example.com/pochette-raphia',
    supplierPrice: 12500,
    supplierDeliveryDays: 6,
    images: ['/shop-assets/atelier-dakar.jpg', '/shop-assets/sac-raphia.jpg'],
    sellingPoints: {
      fabrication: 'Montage soigné avec doublure textile intérieure et poche zippée.',
      materiaux: 'Fibre tressée haute densité et bouclerie dorée anti-ternissement.',
      engagement: 'Contrôle qualité avant remise au livreur à Dakar ou en région.',
      style: 'Se porte à la main ou à l’épaule grâce à sa chaîne amovible.',
    },
    variants: [
      {
        name: 'Modèle',
        value: 'Classique Doré',
        price: 22000,
        imageUrl: '/shop-assets/atelier-dakar.jpg',
      },
      {
        name: 'Modèle',
        value: 'Tressé Naturel',
        price: 23500,
        imageUrl: '/shop-assets/sac-raphia.jpg',
      },
    ],
  },
  {
    collectionSlug: 'bijoux-et-foulards',
    name: 'Parure Médaillon & Créoles Dorées',
    slug: 'parure-medaillon-creoles-dorees',
    description:
      'Ensemble collier médaillon martelé et créoles assorties plaqués or 18k, léger à porter du matin au soir sans irriter la peau.',
    price: 16500,
    productType: 'dropshipping',
    supplierName: 'Bijouterie Lumière Partner',
    supplierUrl: 'https://supplier.example.com/parure-or',
    supplierPrice: 8000,
    supplierDeliveryDays: 8,
    images: ['/shop-assets/parure-or.jpg', '/shop-assets/foulard-soie.jpg'],
    sellingPoints: {
      fabrication: 'Finition martelée lumineuse résistante à l’humidité et aux parfums légers.',
      materiaux: 'Acier inoxydable doré à l’or fin 18 carats, sans nickel.',
      engagement: 'Livré dans un pochon de protection prêt à offrir.',
      style: 'Éclat chaleureux qui sublime aussi bien un boubou qu’une chemise blanche.',
    },
    variants: [
      {
        name: 'Ensemble',
        value: 'Collier + Créoles Or 18k',
        price: 16500,
        imageUrl: '/shop-assets/parure-or.jpg',
      },
      {
        name: 'Ensemble',
        value: 'Coffret Parure + Foulard',
        price: 28000,
        imageUrl: '/shop-assets/foulard-soie.jpg',
      },
    ],
  },
  {
    collectionSlug: 'bijoux-et-foulards',
    name: 'Foulard Carré Soie Émeraude & Or',
    slug: 'foulard-carre-soie-emeraude-or',
    description:
      'Carré de soie satinée 90 × 90 cm aux motifs géométriques vert émeraude et or doré, bords roulottés main.',
    price: 14500,
    productType: 'stock',
    supplierName: 'Stock Dakar Plateau',
    supplierUrl: 'https://atelier-dakar.local/foulard-soie',
    supplierPrice: 7500,
    supplierDeliveryDays: 0,
    images: ['/shop-assets/foulard-soie.jpg', '/shop-assets/parure-or.jpg'],
    sellingPoints: {
      fabrication: 'Impression haute netteté avec ourlets roulottés soignés.',
      materiaux: 'Twill de soie doux au toucher, léger et non glissant.',
      engagement: 'En stock immédiat : livraison express possible sur Dakar.',
      style: 'À nouer en turban, autour du cou ou sur l’anse de votre sac.',
    },
    variants: [
      {
        name: 'Motif',
        value: 'Émeraude & Or (90×90 cm)',
        price: 14500,
        imageUrl: '/shop-assets/foulard-soie.jpg',
      },
      {
        name: 'Motif',
        value: 'Duo Foulard & Médaillon',
        price: 26500,
        imageUrl: '/shop-assets/parure-or.jpg',
      },
    ],
  },
];

import { DEFAULT_IMAGES, ProductRecord, StoreDatabase } from '../db/database.ts';
import { formatRupiah, I18N, Lang } from './i18n.ts';

export interface BuiltBroadcast {
  imageUrl: string;
  caption: string;
  buyButtonText: string;
  shopButtonText: string;
  productName: string;
}

export function buildBroadcastPayload(db: StoreDatabase, product?: ProductRecord): BuiltBroadcast {
  const lang: Lang = db.getSetting('default_language', 'id') === 'en' ? 'en' : 'id';
  const t = I18N[lang];

  const rawName = product ? (lang === 'id' ? product.name_id : product.name_en) : 'Promo Spesial';
  const rawDesc = product ? (lang === 'id' ? product.description_id : product.description_en) : '';
  const priceText = product ? formatRupiah(product.price) : '';
  const stockText = product ? String(product.stock) : '';
  const sellerHandle = '@' + db.getSetting('seller_username', 'yumee_yue').replace(/^@/, '');

  const customHeader = db.getSetting('broadcast_header_text', '').trim();
  const header = customHeader === '-' ? '' : customHeader || t.broadcastTag;

  const customTitle = db.getSetting('broadcast_custom_title', '').trim();
  const title = customTitle || rawName;

  const customDesc = db.getSetting('broadcast_custom_description', '').trim();
  const body = customDesc
    ? customDesc
        .replace(/\{name\}/g, rawName)
        .replace(/\{price\}/g, priceText)
        .replace(/\{stock\}/g, stockText)
        .replace(/\{desc\}/g, rawDesc)
        .replace(/\{seller\}/g, sellerHandle)
    : rawDesc;

  const lines: string[] = [];
  if (header) {
    lines.push(header, '');
  }
  lines.push(`✨ ${title}`);
  if (product) {
    lines.push(`💰 ${priceText} · Stok: ${stockText}`);
  }
  if (body) {
    lines.push('', body);
  }

  const customImg = db.getSetting('broadcast_custom_image', '').trim();
  const imageUrl = customImg || product?.image_url || db.getSetting('shop_image', DEFAULT_IMAGES.shop);
  const customBtn = db.getSetting('broadcast_button_text', '').trim();

  return {
    imageUrl,
    caption: lines.join('\n'),
    buyButtonText: customBtn || t.btnBuyNow,
    shopButtonText: t.btnShop,
    productName: title,
  };
}

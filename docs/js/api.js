// Integraciones externas: Open Food Facts (código de barras y búsqueda, gratis, sin clave)
// y Google Gemini (análisis de fotos de comida, requiere clave gratuita del usuario).

function normalizeProduct(p, code) {
  const n = p.nutriments || {};
  return {
    barcode: code || p.code || '',
    name: (p.product_name || '').trim() || 'Producto sin nombre',
    brand: (p.brands || '').split(',')[0].trim(),
    image: p.image_front_small_url || p.image_small_url || '',
    per100g: {
      calories: Number(n['energy-kcal_100g'] ?? n['energy-kcal'] ?? 0) || 0,
      protein: Number(n.proteins_100g ?? 0) || 0,
      carbs: Number(n.carbohydrates_100g ?? 0) || 0,
      fat: Number(n.fat_100g ?? 0) || 0,
    },
  };
}

export async function lookupBarcode(code) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,nutriments,image_front_small_url,quantity,code`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('No se pudo consultar Open Food Facts.');
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  return normalizeProduct(data.product, code);
}

export async function searchFoods(query) {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=15&fields=product_name,brands,nutriments,image_front_small_url,code`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('No se pudo buscar en Open Food Facts.');
  const data = await res.json();
  return (data.products || [])
    .filter((p) => p.product_name)
    .map((p) => normalizeProduct(p, p.code));
}

// ----------------- Escáner de código de barras (cámara) -----------------

export class BarcodeScanner {
  constructor(elementId) {
    this.elementId = elementId;
    this.instance = null;
  }

  async start(onDecoded) {
    if (typeof Html5Qrcode === 'undefined') {
      throw new Error('No se pudo cargar el lector de códigos de barras. Revisa tu conexión a internet.');
    }
    this.instance = new Html5Qrcode(this.elementId, { verbose: false });
    const formats = window.Html5QrcodeSupportedFormats
      ? [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
        ]
      : undefined;
    const config = { fps: 10, qrbox: { width: 260, height: 160 } };
    if (formats) config.formatsToSupport = formats;
    await this.instance.start({ facingMode: 'environment' }, config, (decodedText) => {
      onDecoded(decodedText);
    }, () => {});
  }

  async stop() {
    if (!this.instance) return;
    try { await this.instance.stop(); } catch (e) { /* ya estaba parado */ }
    try { this.instance.clear(); } catch (e) { /* nada que limpiar */ }
    this.instance = null;
  }
}

// ----------------- Análisis de fotos con IA (Google Gemini) -----------------

const AI_PROMPT = `Eres un nutricionista experto analizando una foto de comida. Estima el contenido nutricional del plato completo que aparece en la imagen.
Responde ÚNICAMENTE con un JSON válido, sin texto adicional, sin markdown y sin comentarios, con esta forma exacta:
{"foodName": "nombre del plato en español", "portionDescription": "breve descripción de la ración estimada", "estimatedGrams": numero, "calories": numero, "protein": numero, "carbs": numero, "fat": numero, "confidence": "alta"}
Todas las cantidades de protein, carbs y fat van en gramos. "confidence" debe ser "alta", "media" o "baja" según lo seguro que estés de la estimación. Si hay varios alimentos en el plato, suma el total. Sé realista con el tamaño de la ración.`;

function extractJson(text) {
  const cleaned = text.trim()
    .replace(/^```json/i, '')
    .replace(/^```/, '')
    .replace(/```$/, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No se pudo interpretar la respuesta de la IA.');
  return JSON.parse(cleaned.slice(start, end + 1));
}

const RETRYABLE_STATUSES = [500, 503, 504];
const MAX_ATTEMPTS = 3;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function callGemini(apiKey, model, parts) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.2 } }),
    });
    if (!res.ok) {
      // Google suele devolver 503/500 cuando el modelo gratuito está saturado:
      // suele resolverse solo en unos segundos, así que reintentamos antes de rendirnos.
      if (RETRYABLE_STATUSES.includes(res.status) && attempt < MAX_ATTEMPTS) {
        await sleep(attempt * 900);
        continue;
      }
      let detail = '';
      try { detail = (await res.json())?.error?.message || ''; } catch (e) { /* sin detalle */ }
      if (res.status === 400 || res.status === 403) {
        throw new Error('Tu clave de Gemini no es válida o no tiene permiso. Revísala en Ajustes.' + (detail ? ` (${detail})` : ''));
      }
      if (res.status === 429) {
        throw new Error('Has superado el límite gratuito de Gemini por ahora. Espera un poco y vuelve a intentarlo.');
      }
      if (RETRYABLE_STATUSES.includes(res.status)) {
        throw new Error('Gemini está saturado ahora mismo (mucha demanda). Prueba otra vez en unos segundos.');
      }
      throw new Error(`Gemini devolvió un error (${res.status}).${detail ? ' ' + detail : ''}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    if (!text) throw new Error('La IA no devolvió ningún resultado. Prueba con otra foto o clave.');
    return text;
  }
}

export async function analyzeFoodPhoto({ base64Image, mimeType, apiKey, model }) {
  const text = await callGemini(apiKey, model, [
    { text: AI_PROMPT },
    { inline_data: { mime_type: mimeType, data: base64Image } },
  ]);
  const parsed = extractJson(text);
  return {
    foodName: parsed.foodName || 'Alimento detectado',
    portionDescription: parsed.portionDescription || '',
    estimatedGrams: Number(parsed.estimatedGrams) || null,
    calories: Number(parsed.calories) || 0,
    protein: Number(parsed.protein) || 0,
    carbs: Number(parsed.carbs) || 0,
    fat: Number(parsed.fat) || 0,
    confidence: parsed.confidence || 'media',
  };
}

export async function testGeminiKey(apiKey, model) {
  await callGemini(apiKey, model, [{ text: 'Responde solo con la palabra: ok' }]);
  return true;
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      const base64 = String(result).split(',')[1];
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

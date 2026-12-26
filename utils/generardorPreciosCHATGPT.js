
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ==========================================
// CONFIGURACION
// ==========================================

const input = 'public/system/dir/allArts.json';

const output = 'public/system/dir/openai-products.jsonl.gz';

const SELLER_NAME = 'Casa Raquel S.A.';
const CURRENCY = 'ARS';

// IMPORTANTE:
// Completar únicamente con los mercados autorizados
// para tu integración de OpenAI.
const TARGET_COUNTRIES = ["AR"]
   

const STORE_COUNTRY = "AR";


// ==========================================
// FUNCIONES DE CONVERSION
// ==========================================

// Convierte 2017,99 o 2.017,99 a 2017.99
function convertirPrecio(precio) {
    if (precio === undefined || precio === null || precio === '') {
        return null;
    }

    let valor = String(precio).trim();

    // Formato argentino: 2.017,99
    if (valor.includes(',')) {
        valor = valor.replace(/\./g, '').replace(',', '.');
    }

    const numero = Number(valor);

    if (!Number.isFinite(numero) || numero <= 0) {
        return null;
    }

    return `${numero.toFixed(2)} ${CURRENCY}`;
}


// Convierte el stock a los valores admitidos
function convertirDisponibilidad(stock) {
    const cantidad = Number(stock);

    if (!Number.isFinite(cantidad)) {
        return 'unknown';
    }

    return cantidad > 0 ? 'in_stock' : 'out_of_stock';
}


// Construye la URL de la imagen
function construirUrlImagen(articulo) {
    if (!articulo.imagendetalle) return null;

    // AJUSTAR si las imágenes están alojadas
    // en otra carpeta de tu servidor.
    return `https://raqueldigital.com/img/${articulo.categorias}/${encodeURIComponent(articulo.imagendetalle)}`;
}


// Construye la URL de la ficha del producto
function construirUrlProducto(articulo) {

    // REEMPLAZAR por la ruta real de tu ecommerce.
    // No inventar una URL: debe abrir la ficha del artículo.
    return `https://raqueldigital.com/img/${articulo.categorias}/${encodeURIComponent(articulo.imagendetalle)}`;
}


// Combina las descripciones
function construirDescripcion(articulo) {
    return [
        articulo.nombre2,
        articulo.descripcion,
        articulo.CantidadDeVenta
    ]
    .filter(Boolean)
    .join('. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 5000);
}


// ==========================================
// TRANSFORMAR CADA ARTICULO
// ==========================================

function transformarArticulo(articulo) {

    
    const producto = {
        item_id: String(articulo._id || articulo.codigo || ''),
        title: String(articulo.nombre || '').trim(),
        description: construirDescripcion(articulo),
        url: construirUrlProducto(articulo),
        brand: "CASA RAQUEL S.A.",
        seller_name: SELLER_NAME,
        image_url: construirUrlImagen(articulo),
        availability: convertirDisponibilidad(articulo.stock),
        price: convertirPrecio(articulo.precio),

        target_countries: TARGET_COUNTRIES,
        store_country: STORE_COUNTRY
    };

    return producto;
}


// ==========================================
// VALIDAR PRODUCTOS
// ==========================================

function validarProducto(producto) {

    const errores = [];

    const campos = [
        'item_id',
        'title',
        'description',
        'url',
        'brand',
        'seller_name',
        'image_url',
        'availability',
        'price'
    ];

    campos.forEach(campo => {
        if (!producto[campo]) {
            errores.push(campo);
        }
    });

    if (!/^https:\/\//i.test(producto.url)) {
        errores.push('url_invalida');
    }

    if (!/^https:\/\//i.test(producto.image_url || '')) {
        
        errores.push('image_url_invalida: ' + producto);
    }

    if (!['in_stock', 'out_of_stock', 'pre_order',
          'backorder', 'unknown'].includes(producto.availability)) {
        errores.push('availability_invalida');
    }

    if (!Array.isArray(producto.target_countries) ||
        producto.target_countries.length === 0) {
        errores.push('target_countries');
    }

    if (!producto.store_country) {
        errores.push('store_country');
    }

    return errores;
}


// ==========================================
// GENERAR JSONL Y COMPRIMIR
// ==========================================

function generarFeedOpenAI() {

    const contenido = JSON.parse(
        fs.readFileSync(input, 'utf8')
    );

    const productos = Array.isArray(contenido)
        ? contenido
        : contenido.products || contenido.items || contenido.data;

    if (!Array.isArray(productos)) {
        throw new Error('No se encontró el array de productos');
    }

    const registros = [];
    const rechazados = [];

    productos.forEach((articulo, indice) => {

        const producto = transformarArticulo(articulo);
        const errores = validarProducto(producto);

       if (errores.length > 0) {
            rechazados.push({
                codigo: articulo.codigo,
                indice,
                url_generada: producto.url,
                imagen_generada: producto.image_url,
                errores
            });

            console.log('ERROR ARTICULO:', articulo.codigo);
            console.log('URL PRODUCTO:', producto.url);
            console.log('URL IMAGEN:', producto.image_url);
            console.log('ERRORES:', errores);

            return;
        }

        registros.push(JSON.stringify(producto));

        
    });

    console.log(registros[0])

    if (TARGET_COUNTRIES.length === 0 || !STORE_COUNTRY) {
        throw new Error(
            'Falta configurar el mercado autorizado de OpenAI. No se generó el feed.'
        );
    }

    const jsonl = registros.join('\n') + '\n';

    const comprimido = zlib.gzipSync(
        Buffer.from(jsonl, 'utf8')
    );

    fs.mkdirSync(path.dirname(output), { recursive: true });

    fs.writeFileSync(output, comprimido);

    console.log('========== FEED OPENAI ==========');
    console.log('Artículos originales:', productos.length);
    console.log('Artículos exportados:', registros.length);
    console.log('Artículos rechazados:', rechazados.length);
    console.log('Archivo:', output);

    if (rechazados.length > 0) {
        fs.writeFileSync(
            'public/system/dir/openai-errors.json',
            JSON.stringify(rechazados, null, 2)
        );

        console.log('Detalle de errores: openai-errors.json');
    }
}

module.exports= generarFeedOpenAI;

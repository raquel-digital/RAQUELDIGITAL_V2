
const fs = require('fs');
const zlib = require('zlib');

// Archivo generado por tu sistema
const input = "./public/system/dir/allArts.json";

// Archivo para OpenAI
const output = './public/system/dir/openai-products.jsonl.gz';

function generarFeedOpenAI() {
    const contenido = JSON.parse(
        fs.readFileSync(input, 'utf8')
    );

    // Si el JSON es un array de productos
    const productos = Array.isArray(contenido)
        ? contenido
        : contenido.products || contenido.items || contenido.data;

    if (!Array.isArray(productos)) {
        throw new Error('No se encontró el array de productos');
    }

    // Un objeto JSON por línea
    const jsonl = productos
        .map(producto => JSON.stringify(producto))
        .join('\n') + '\n';

    // Comprimir con GZIP
    const comprimido = zlib.gzipSync(
        Buffer.from(jsonl, 'utf8')
    );

    fs.writeFileSync(output, comprimido);

    console.log(
        `Feed generado: ${productos.length} productos`
    );
}

module.exports = generarFeedOpenAI;

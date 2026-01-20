const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const csv = require('csv-parser');
const { Pool } = require('pg');

// Conexión a Base de Datos
const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://user:password@postgres:5432/integray_db'
});

const INBOX_FOLDER = '/app/inbox'; // Ruta dentro del contenedor

async function initDB() {
    // Creamos una tabla simple de inventario
    await pool.query(`
        CREATE TABLE IF NOT EXISTS inventory (
            id SERIAL PRIMARY KEY,
            sku VARCHAR(50) UNIQUE NOT NULL,
            stock INT,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
    console.log('📦 Tabla de Inventario lista.');
}

async function processFile(filePath) {
    const results = [];
    console.log(`📂 Detectado archivo: ${filePath}`);

    fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (data) => results.push(data))
        .on('end', async () => {
            console.log(`📊 Procesando ${results.length} filas...`);
            
            for (const row of results) {
                try {
                    // Validamos que tenga SKU y STOCK (Requisito: Validar formato)
                    if (!row.sku || !row.stock) {
                        console.error(`⚠️ Fila inválida (falta sku/stock):`, row);
                        continue; // Saltamos el error sin detener el flujo
                    }

                    // Insertamos o Actualizamos (Upsert)
                    await pool.query(`
                        INSERT INTO inventory (sku, stock) VALUES ($1, $2)
                        ON CONFLICT (sku) DO UPDATE SET stock = EXCLUDED.stock, updated_at = NOW();
                    `, [row.sku, row.stock]);
                    
                } catch (err) {
                    console.error('❌ Error guardando fila:', err.message);
                }
            }
            console.log('✅ Archivo procesado correctamente.');
            
            // Opcional: Borrar archivo procesado para no repetirlo
            // fs.unlinkSync(filePath); 
        });
}

// Iniciar Vigilante
async function startWatcher() {
    await initDB();
    console.log(`👀 Vigilando carpeta: ${INBOX_FOLDER}`);
    
    const watcher = chokidar.watch(INBOX_FOLDER, {
        ignored: /^\./,
        persistent: true,
        awaitWriteFinish: true // Esperar a que el archivo termine de copiarse
    });

    watcher.on('add', (path) => processFile(path));
}

startWatcher();

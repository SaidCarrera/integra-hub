const amqp = require('amqplib');
const { Pool } = require('pg');

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://user:password@rabbitmq:5672';
const QUEUE_NAME = 'orders_queue';
const EXCHANGE_NAME = 'orders_exchange'; 
const DLQ_NAME = 'orders_dlq'; // <--- NUEVO: La "Morgue" de mensajes

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://user:password@postgres:5432/integray_db'
});

async function initDB() {
    // ... (Mismo código de DB) ...
    await pool.query(`
        CREATE TABLE IF NOT EXISTS orders (
            id SERIAL PRIMARY KEY,
            order_id VARCHAR(50) UNIQUE NOT NULL,
            product VARCHAR(100),
            quantity INT,
            status VARCHAR(50),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
    console.log('📦 Base de datos verificada.');
}

async function startConsumer() {
    try {
        await initDB();
        const connection = await amqp.connect(RABBITMQ_URL);
        const channel = await connection.createChannel();
        
        // 1. Asegurar Colas y Exchanges
        await channel.assertQueue(QUEUE_NAME, { durable: true });
        await channel.assertExchange(EXCHANGE_NAME, 'fanout', { durable: true });
        // Creamos la Cola de Muertos
        await channel.assertQueue(DLQ_NAME, { durable: true });

        console.log(`🎧 Order Service listo con Resiliencia (DLQ activa).`);
        channel.prefetch(1); 
        
        channel.consume(QUEUE_NAME, async (msg) => {
            if (msg !== null) {
                const content = JSON.parse(msg.content.toString());
                console.log(`🔄 Procesando: ${content.id} - Producto: ${content.product}`);

                try {
                    // --- SIMULACIÓN DE FALLO CONTROLADO ---
                    // Si el producto se llama "ERROR", forzamos un fallo para la demo
                    if (content.product === "ERROR") {
                        throw new Error("Fallo simulado para demostración de DLQ");
                    }
                    // --------------------------------------

                    await new Promise(r => setTimeout(r, 1000));

                    await pool.query(
                        'INSERT INTO orders (order_id, product, quantity, status) VALUES ($1, $2, $3, $4)',
                        [String(content.id), content.product, content.quantity, 'CONFIRMED']
                    );

                    // Notificar
                    const event = { orderId: content.id, status: 'CONFIRMED' };
                    channel.publish(EXCHANGE_NAME, '', Buffer.from(JSON.stringify(event)));
                    
                    channel.ack(msg); // Éxito

                } catch (err) {
                    console.error(`❌ FALLO DETECTADO: ${err.message}`);

                    // Lógica de Reintentos Manual
                    // Leemos cuántas veces ha fallado (si no existe, es 0)
                    const retries = msg.properties.headers['x-retries'] || 0;

                    if (retries < 3) {
                        console.warn(`⚠️ Reintentando pedido ${content.id} (Intento ${retries + 1}/3)...`);
                        
                        // Esperar un poco antes de reintentar (Backoff simple)
                        await new Promise(r => setTimeout(r, 1000));

                        // Reenviamos a la cola principal con el contador aumentado
                        channel.sendToQueue(QUEUE_NAME, msg.content, {
                            persistent: true,
                            headers: { 'x-retries': retries + 1 }
                        });
                        
                        // Confirmamos el mensaje original (para sacarlo y meter el nuevo)
                        channel.ack(msg);
                    } else {
                        console.error(`💀 Máximo de reintentos alcanzado. Enviando a DLQ: ${DLQ_NAME}`);
                        
                        // Enviamos a la cola de muertos
                        channel.sendToQueue(DLQ_NAME, msg.content, {
                            persistent: true,
                            headers: { 'x-error': err.message }
                        });
                        
                        channel.ack(msg); // Lo sacamos de la cola principal
                    }
                }
            }
        });
    } catch (error) {
        console.error('Error fatal:', error);
        setTimeout(startConsumer, 5000);
    }
}
startConsumer();

const amqp = require('amqplib');

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://user:password@rabbitmq:5672';
// OJO: Aquí usamos un EXCHANGE (Intercambiador), no una cola directa.
// Esto es el patrón Pub/Sub.
const EXCHANGE_NAME = 'orders_exchange';

async function startNotificationService() {
    try {
        const connection = await amqp.connect(RABBITMQ_URL);
        const channel = await connection.createChannel();

        // 1. Declaramos el "Megáfono" (Exchange tipo fanout)
        await channel.assertExchange(EXCHANGE_NAME, 'fanout', { durable: true });

        // 2. Creamos una cola temporal exclusiva para este servicio
        const q = await channel.assertQueue('', { exclusive: true });

        console.log(`📧 Notification Service esperando eventos en Exchange: ${EXCHANGE_NAME}`);

        // 3. Unimos nuestra cola al Megáfono (Bind)
        channel.bindQueue(q.queue, EXCHANGE_NAME, '');

        channel.consume(q.queue, (msg) => {
            if (msg.content) {
                const event = JSON.parse(msg.content.toString());
                console.log(`🔔 [NUEVA NOTIFICACIÓN] Enviando correo al cliente por pedido: ${event.orderId}`);
                console.log(`   📝 Estado: ${event.status}`);
                // Aquí simularíamos enviar un email real
            }
        }, { noAck: true });

    } catch (error) {
        console.error('Error:', error);
        setTimeout(startNotificationService, 5000);
    }
}

startNotificationService();


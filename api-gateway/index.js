const express = require('express');
const amqp = require('amqplib');
const cors = require('cors');
const morgan = require('morgan');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const swaggerUi = require('swagger-ui-express'); // <--- NUEVO
const YAML = require('yamljs');                  // <--- NUEVO
require('dotenv').config();

// Cargar el archivo de documentación
const swaggerDocument = YAML.load('./swagger.yaml'); // <--- NUEVO

const app = express();
app.use(express.json());
app.use(cors());
app.use(morgan('dev'));

const PORT = process.env.PORT || 3000;
const SECRET_KEY = 'mi_secreto_super_seguro';
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://user:password@rabbitmq:5672';
const QUEUE_NAME = 'orders_queue';

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://user:password@postgres:5432/integray_db'
});

let channel;

// Conexión a RabbitMQ
async function connectRabbit() {
    try {
        const connection = await amqp.connect(RABBITMQ_URL);
        channel = await connection.createChannel();
        await channel.assertQueue(QUEUE_NAME, { durable: true });
        console.log(`✅ RabbitMQ conectado.`);
    } catch (error) {
        console.error('❌ Error RabbitMQ...', error.message);
        setTimeout(connectRabbit, 5000);
    }
}
connectRabbit();

// Middleware de Seguridad
const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: '⛔ Acceso Denegado: Falta Token' });

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.status(403).json({ error: '⛔ Acceso Prohibido: Token Inválido' });
        req.user = user;
        next();
    });
};

// --- RUTAS ---

// 1. Documentación (Swagger)
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument)); // <--- LA RUTA MAGICA

// 2. Login
app.post('/auth/login', (req, res) => {
    const user = { id: 1, username: 'admin' };
    const token = jwt.sign(user, SECRET_KEY, { expiresIn: '1h' });
    res.json({ message: 'Login exitoso', token: token });
});

// 3. Crear Pedido (Protegido)
app.post('/orders', verifyToken, async (req, res) => {
    const order = req.body;
    if (!order.product || !order.quantity) return res.status(400).json({ error: 'Faltan datos' });

    order.id = Date.now();
    order.status = 'RECEIVED';

    if (channel) {
        channel.sendToQueue(QUEUE_NAME, Buffer.from(JSON.stringify(order)), { persistent: true });
        return res.status(201).json({ message: 'Pedido recibido', orderId: order.id });
    } else {
        return res.status(500).json({ error: 'Error RabbitMQ' });
    }
});

// 4. Listar Pedidos (Público)
app.get('/orders', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 10');
        res.json(result.rows);
    } catch (err) {
        res.json([]);
    }
});

app.listen(PORT, () => console.log(`🚀 Gateway corriendo en puerto ${PORT}`));

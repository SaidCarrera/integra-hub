# Matriz de Patrones de Integración

Esta matriz justifica las decisiones de arquitectura implementadas en IntegraHub.

| Patrón | Dónde se aplica | Justificación Técnica | Trade-off (Desventaja) |
|--------|-----------------|-----------------------|------------------------|
| **Point-to-Point (Channel)** | API Gateway → Order Service | Garantiza que cada pedido sea procesado por **una sola** instancia del servicio de pedidos. Evita duplicidad en transacciones críticas. | Genera acoplamiento temporal si la cola se llena demasiado rápido y no hay suficientes consumidores. |
| **Publish-Subscribe** | Order Service → Notification Service | Permite desacoplar el proceso de negocio (pedido) del proceso secundario (notificar). Si agregamos más servicios (ej. Facturación), no tocamos el código del emisor. | Mayor complejidad para rastrear el flujo completo del mensaje (Observabilidad). |
| **Dead Letter Queue (DLQ)** | Order Service (Manejo de Errores) | Aisla los mensajes "venenosos" o corruptos tras 3 intentos fallidos para evitar el bloqueo infinito de la cola principal. | Requiere un proceso manual o automatizado posterior para revisar y reinsertar los mensajes fallidos. |
| **File Transfer** | Legacy Processor (/inbox) | Única forma estándar de integrar sistemas legados que exportan datos en lotes (CSV) sin APIs modernas. | Los datos no están en tiempo real (Latencia desde la generación del archivo hasta su lectura). |
| **Guaranteed Delivery** | RabbitMQ (Durable Queues) | Asegura que los mensajes persistan en disco si el broker se reinicia o cae inesperadamente. | Escribir en disco es más lento que mantener los mensajes solo en memoria RAM. |
| **Event-Driven Consumer** | Notification Service | El servicio reacciona pasivamente a eventos del sistema en lugar de consultar constantemente (Polling). | El servicio debe estar siempre activo escuchando, consumiendo recursos aunque no haya mensajes. |

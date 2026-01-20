# Arquitectura del Sistema - IntegraHub

Este documento describe la arquitectura del sistema utilizando el modelo C4.

## Nivel 1: Diagrama de Contexto
Muestra cómo interactúa el usuario con el sistema general.

```mermaid
C4Context
  title Diagrama de Contexto - IntegraHub
  
  Person(cliente, "Cliente / Operador", "Realiza pedidos y monitorea el estado")
  System(integrahub, "IntegraHub", "Plataforma de integración de pedidos, pagos y logística")
  System_Ext(email, "Sistema de Correo", "Envía notificaciones a usuarios (Simulado)")
  
  Rel(cliente, integrahub, "Envía pedidos y consulta estado", "HTTPS/JSON")
  Rel(integrahub, email, "Envía correos de confirmación", "SMTP")

C4Container
  title Diagrama de Contenedores - IntegraHub
  
  Person(cliente, "Cliente", "Usa el Portal o API")
  
  Container(portal, "Demo Portal", "Nginx/HTML/JS", "Interfaz web para operaciones")
  Container(gateway, "API Gateway", "Node.js/Express", "Autenticación (JWT) y Enrutamiento")
  
  ContainerDb(db, "Base de Datos", "PostgreSQL", "Almacena pedidos e inventario")
  ContainerQueue(rabbit, "Message Broker", "RabbitMQ", "Bus de eventos asíncronos")
  
  Container(order_svc, "Order Service", "Node.js", "Procesa pedidos y maneja fallos (DLQ)")
  Container(notif_svc, "Notification Service", "Node.js", "Escucha eventos y notifica (Pub/Sub)")
  Container(legacy_svc, "Legacy Processor", "Node.js", "Vigila carpetas y procesa CSVs (File Integration)")

  Rel(cliente, portal, "Usa", "HTTPS")
  Rel(portal, gateway, "Llama API", "JSON/HTTPS")
  
  Rel(gateway, rabbit, "Publica Pedido", "AMQP")
  Rel(gateway, db, "Lee historial", "SQL")
  
  Rel(rabbit, order_svc, "Consume Pedidos", "AMQP")
  Rel(order_svc, db, "Guarda/Actualiza", "SQL")
  Rel(order_svc, rabbit, "Publica Eventos (Pub/Sub)", "AMQP")
  
  Rel(rabbit, notif_svc, "Suscribe a Eventos", "AMQP")
  Rel(legacy_svc, db, "Carga Inventario", "SQL")

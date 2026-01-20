# Diagramas de Secuencia de Flujos

## 1. Happy Path: Creación de Pedido (E2E)
Este diagrama muestra el flujo exitoso desde que el cliente envía el pedido hasta que se notifica.

```mermaid
sequenceDiagram
    participant C as Cliente
    participant G as API Gateway
    participant R as RabbitMQ
    participant O as Order Service
    participant D as Postgres DB
    participant N as Notification Svc

    C->>G: POST /orders (JWT Token)
    activate G
    G->>G: Validar Token (Auth)
    G->>R: Publicar mensaje en 'orders_queue'
    G-->>C: 201 Created (Order ID: 12345)
    deactivate G
    
    Note over R,O: Proceso Asíncrono (Desacoplado)
    
    R->>O: Push del Mensaje
    activate O
    O->>O: Simular procesamiento (2s)
    O->>D: INSERT into orders (Status: CONFIRMED)
    O->>R: Publicar Evento 'OrderConfirmed' (Fanout)
    O->>R: ACK (Confirmar procesado)
    deactivate O
    
    par Notificación
        R->>N: Push del Evento
        activate N
        N->>N: Log & Simular envío de Correo
        deactivate N
    end


sequenceDiagram
    participant G as API Gateway
    participant R as RabbitMQ
    participant O as Order Service
    participant DLQ as Cola de Muertos (orders_dlq)

    G->>R: Enviar Pedido "ERROR" (Mensaje Venenoso)
    
    loop Reintentos Automáticos (3 veces)
        R->>O: Entregar Mensaje
        activate O
        O->>O: Detectar Fallo / Error en DB
        O-->>R: NACK (Rechazo)
        deactivate O
        Note right of O: Espera (Backoff Strategy)
    end
    
    Note over R,DLQ: Máximo de reintentos alcanzado
    R->>DLQ: Mover mensaje a 'orders_dlq'
    
    Note over DLQ: El mensaje queda aislado para revisión manual

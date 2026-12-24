# ⚡ H2R Online Store — E-commerce de Repuestos para Motos

[![CI](https://github.com/kevinz-08/electro-motos-tdk/actions/workflows/ci.yml/badge.svg)](https://github.com/kevinz-08/electro-motos-tdk/actions/workflows/ci.yml)

E-commerce completo para una tienda de motos colombiana. Permite a los clientes comprar
repuestos en línea con pago a través de **Wompi** (principal) o **Mercado Pago** (respaldo),
despacho logístico integrado con **Vendelo**, y confirmaciones automáticas por correo
electrónico. Los administradores gestionan productos, pedidos y stock desde un panel dedicado.

---

## Tabla de contenidos

1. [Stack tecnológico](#1-stack-tecnológico)
2. [Arquitectura del sistema](#2-arquitectura-del-sistema)
3. [Estructura del monorepo](#3-estructura-del-monorepo)
4. [Flujo de datos general](#4-flujo-de-datos-general)
5. [Esquema de base de datos](#5-esquema-de-base-de-datos)
6. [Flujo de autenticación](#6-flujo-de-autenticación)
7. [Flujo de pago con Wompi](#7-flujo-de-pago-con-wompi)
8. [Flujo de pago con Mercado Pago](#8-flujo-de-pago-con-mercado-pago)
9. [Integración de despacho con Vendelo](#9-integración-de-despacho-con-vendelo)
   - [9.1 Pago contra entrega (COD)](#91-pago-contra-entrega-cod)
   - [9.3 Anticipo pre-envío de contraentrega](#93-anticipo-pre-envío-de-contraentrega)
   - [9.4 Apartado "Guía Vendelo" en el panel admin](#94-apartado-guía-vendelo-en-el-panel-admin)
10. [Servicios de background (colas y reconciliación)](#10-servicios-de-background-colas-y-reconciliación)
11. [API NestJS — Referencia completa](#11-api-nestjs--referencia-completa)
12. [Variables de entorno](#12-variables-de-entorno)
13. [Instalación y ejecución local](#13-instalación-y-ejecución-local)
14. [Despliegue en producción](#14-despliegue-en-producción)
15. [Credenciales de prueba](#15-credenciales-de-prueba)
16. [Panel de administración](#16-panel-de-administración)
17. [Roles de usuario](#17-roles-de-usuario)
18. [Manejo de precios (centavos COP)](#18-manejo-de-precios-centavos-cop)
19. [Detalles técnicos: Wompi](#19-detalles-técnicos-wompi)
20. [Detalles técnicos: Mercado Pago](#20-detalles-técnicos-mercado-pago)
21. [Preguntas frecuentes](#21-preguntas-frecuentes)
22. [Optimización de conversión (CRO)](#22-optimización-de-conversión-cro)
23. [Imágenes de OpenGraph por categoría](#23-imágenes-de-opengraph-por-categoría)
24. [Buscador del catálogo](#24-buscador-del-catálogo)
25. [Pop-up promocional y swipe del Hero](#25-pop-up-promocional-y-swipe-del-hero)
26. [Proyecto SEO / GEO / CRO](#26-proyecto-seo--geo--cro)
27. [Consumo de Neon (CU-hours)](#27-consumo-de-neon-cu-hours)

---

## 1. Stack tecnológico

| Capa | Tecnología | Versión | Uso |
|---|---|---|---|
| Monorepo | **pnpm workspaces** + Turborepo | — | Gestión de paquetes y build pipeline |
| Frontend | **Next.js** | 16 (App Router) | SSR, páginas, componentes, sesión |
| Backend | **NestJS** | 10 | REST API, autenticación JWT, webhooks |
| Lenguaje | **TypeScript** | strict | Todo el código |
| Estilos | **Tailwind CSS** | 4 | Diseño UI |
| ORM | **Prisma** | 7 | Acceso a base de datos |
| Base de datos | **PostgreSQL** (Neon) | — | Almacenamiento principal |
| Autenticación | **NextAuth.js** v5 + JWT NestJS | — | Sesiones browser + tokens API |
| Pago (principal) | **Wompi** | URL directa | Tarjetas, Nequi, PSE, Bancolombia |
| Pago (respaldo) | **Mercado Pago** | SDK v2 | Preference + redirect |
| Logística | **Vendelo** | REST API | Despacho y seguimiento de envíos |
| Email | **Resend** | — | Emails transaccionales (con cola de reintentos) |
| Imágenes | **Cloudinary** | — | Subida y almacenamiento de fotos |
| Estado del carrito | **Zustand** | — | Carrito persistido en localStorage |
| Validación API | **class-validator** | — | DTOs en NestJS |
| Hash contraseñas | **bcryptjs** | cost 12 | Usuarios con contraseña |

---

## 2. Arquitectura del sistema

El proyecto es un **monorepo** con dos aplicaciones (`apps/web` y `apps/api`) que comparten
paquetes internos (`packages/domain`, `packages/database`, `packages/types`).

### Visión general

```
┌─────────────────────────────────────────────────────────────────────┐
│                          CLIENTE (browser)                          │
│  React Client Components · Zustand (carrito) · NextAuth session     │
└───────────────────────┬─────────────────────────────────────────────┘
                        │ HTTP
          ┌─────────────▼──────────────────────────┐
          │           apps/web  (Next.js :3000)     │
          │                                         │
          │  Server Components → SSR catálogo/home  │
          │  proxy.ts          → protección rutas   │
          │  /api/auth/[...]   → NextAuth handler   │
          └────────────────────┬────────────────────┘
                               │ fetch con Bearer JWT
          ┌────────────────────▼────────────────────┐
          │           apps/api  (NestJS :3001)       │
          │                                         │
          │  AuthModule       → /auth/*              │
          │  ProductsModule   → /products            │
          │  OrdersModule     → /orders              │
          │  AdminModule      → /admin/*             │
          │  PaymentsModule   → /payments/*          │
          └────────────────────┬────────────────────┘
                               │
          ┌────────────────────▼────────────────────┐
          │        packages/domain (compartido)      │
          │  Entidades · Interfaces · Use Cases      │
          └────────────────────┬────────────────────┘
                               │
          ┌────────────────────▼────────────────────┐
          │       packages/database (compartido)     │
          │  Prisma 7 · PrismaPg · Singleton         │
          └────────────────────┬────────────────────┘
                               │
          ┌────────────────────▼────────────────────┐
          │         PostgreSQL — Neon                │
          └─────────────────────────────────────────┘
```

### Clean Architecture en el dominio

```
┌─────────────────────────────────────────────────────────────────┐
│                           DOMAIN  (packages/domain)             │
│                                                                 │
│  Entidades: Product · Order · User · Category                   │
│  Interfaces: IProductRepository · IOrderRepository · IPayment   │
│  Use Cases: CreateOrder · ConfirmPayment · ListProducts          │
│  Shared: Result<T,E> · AppError                                 │
└───────────────────────────▲─────────────────────────────────────┘
                            │ implementa
┌───────────────────────────┴─────────────────────────────────────┐
│              INFRASTRUCTURE  (apps/api + apps/web)              │
│                                                                 │
│  PrismaProductRepository · PrismaOrderRepository                │
│  WompiService · MercadoPagoService · VendeloService             │
│  ResendEmailService · EmailQueueService · CloudinaryService     │
│  WompiReconciliationService · VendeloOrderQueueService          │
└───────────────────────────▲─────────────────────────────────────┘
                            │ usa
┌───────────────────────────┴─────────────────────────────────────┐
│                    PRESENTATION  (apps/web + apps/api)          │
│                                                                 │
│  NestJS Controllers · Next.js Server Components · Pages         │
└─────────────────────────────────────────────────────────────────┘
```

**Regla de dependencias:** las capas internas no conocen las externas.
El dominio no importa nada de Prisma, NestJS ni Next.js.

---

## 3. Estructura del monorepo

```
electro-motos-tdk/
│
├── apps/
│   ├── web/                        ← Next.js 16 (frontend + SSR)
│   │   ├── src/
│   │   │   ├── proxy.ts            ← Protección de rutas /admin y /checkout
│   │   │   ├── lib/
│   │   │   │   ├── auth.ts         ← Config NextAuth (Credentials + Google OAuth)
│   │   │   │   ├── api-client.ts   ← Factory apiClient(token) para llamadas al API
│   │   │   │   ├── cache.ts        ← unstable_cache sin TTL (revalidate: false) + tags de invalidación
│   │   │   │   ├── cache-tags.ts   ← Constantes CACHE_TAGS
│   │   │   │   └── cart.ts         ← Store Zustand del carrito (localStorage)
│   │   │   ├── infrastructure/
│   │   │   │   ├── repositories/   ← Repos Prisma (usados en Server Components)
│   │   │   │   └── services/       ← Servicios (Cloudinary, Resend)
│   │   │   ├── app/
│   │   │   │   ├── (store)/        ← Tienda pública (home, catálogo, producto, carrito)
│   │   │   │   │   └── checkout/confirmacion/  ← Página de confirmación post-pago
│   │   │   │   ├── admin/          ← Panel admin (solo ADMIN)
│   │   │   │   ├── auth/           ← Login, registro
│   │   │   │   └── api/auth/       ← Solo NextAuth handler
│   │   │   └── components/
│   │   │       └── checkout/
│   │   │           ├── CheckoutForm.tsx      ← Formulario de checkout
│   │   │           ├── WompiWidget.tsx       ← Botón de pago Wompi
│   │   │           ├── CartCleaner.tsx       ← Limpia el carrito post-pago
│   │   │           └── OrderStatusPoller.tsx ← Polling del estado del pedido
│   │   ├── next.config.ts
│   │   └── package.json
│   │
│   └── api/                        ← NestJS 10 (REST API backend)
│       ├── src/
│       │   ├── main.ts             ← Bootstrap: dotenv, Helmet, CORS, Swagger, validación env
│       │   ├── app.module.ts       ← Módulo raíz + guards globales
│       │   ├── auth/               ← AuthModule: registro, login, JWT, Google session-token
│       │   ├── products/           ← ProductsModule: GET /products (público)
│       │   ├── orders/             ← OrdersModule: POST /orders, PATCH status
│       │   ├── admin/              ← AdminModule: CRUD productos, stock, settings
│       │   ├── payments/           ← PaymentsModule: webhooks Wompi y Mercado Pago
│       │   └── infrastructure/
│       │       ├── services/
│       │       │   ├── WompiService.ts              ← Firma SHA256, validación webhook
│       │       │   ├── WompiReconciliationService.ts← Job cada 1 h (pedidos PENDING)
│       │       │   ├── MercadoPagoService.ts        ← Preference, HMAC, estado
│       │       │   ├── VendeloService.ts            ← Creación y seguimiento de envíos
│       │       │   ├── VendeloHttpClient.ts         ← HTTP client con retry + circuit breaker
│       │       │   ├── VendeloOrderQueueService.ts  ← Cola de despacho (tick 2 min, BD solo si hay trabajo)
│       │       │   ├── EmailQueueService.ts         ← Cola de emails (tick 2 min, BD solo si hay trabajo)
│       │       │   ├── ResendEmailService.ts        ← Envío real vía Resend API
│       │       │   └── CloudinaryService.ts         ← Upload de imágenes
│       │       └── injection-tokens.ts              ← Symbols para inyección de dependencias
│       ├── webpack.config.js
│       └── package.json
│
├── packages/
│   ├── domain/                     ← Dominio puro — cero dependencias externas
│   │   └── src/
│   │       ├── entities/           ← Product, Order, User, Category
│   │       ├── repositories/       ← IProductRepository, IOrderRepository, IUserRepository
│   │       ├── services/           ← IPaymentService, IVendeloShippingPort
│   │       ├── use-cases/          ← CreateOrder, ConfirmPayment, ListProducts, UpdateStock
│   │       └── shared/             ← Result<T,E>, AppError
│   │
│   ├── database/                   ← Prisma centralizado
│   │   ├── prisma/
│   │   │   ├── schema.prisma       ← Modelos y relaciones
│   │   │   ├── seed.ts             ← Datos iniciales (admin, productos, pedidos)
│   │   │   ├── catalog.ts          ← 85 productos con jerarquía de categorías
│   │   │   └── migrations/         ← Historial de migraciones
│   │   └── src/
│   │       ├── index.ts            ← Singleton PrismaClient + PrismaPg adapter (pool máx 5)
│   │       └── generated/          ← Auto-generado por prisma generate (no editar)
│   │
│   └── types/                      ← DTOs compartidos: auth, product, order, payment, admin
│
├── HISTORIAL_TECNICO.md            ← Registro cronológico de todos los cambios
├── AUDITORIA.md                    ← Auditoría técnica v2.0 (mayo 2026)
├── turbo.json                      ← Pipeline de Turborepo
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── package.json
```

---

## 4. Flujo de datos general

### Catálogo — lectura SSR (sin HTTP a NestJS)

```
Navegador
    │  GET /catalogo
    ▼
apps/web — Server Component
    │  PrismaProductRepository.findAll(filters)  ← acceso directo a BD
    ▼
packages/database — Prisma + Neon
    │  rows[]  →  toDomain()  →  Product[]
    ▼
Next.js renderiza HTML con unstable_cache (sin TTL; se invalida por tag, §27)
    ▼
Respuesta HTML al navegador
```

### Operaciones autenticadas (checkout, admin)

```
Browser — Client Component
    │  apiClient(accessToken).post('/orders', body)
    ▼
apps/api — NestJS :3001
    │  JwtAuthGuard verifica Bearer token
    │  Controller → Use Case → Repository → Prisma → Neon
    ▼
Response JSON  →  Browser actualiza UI
```

### Carrito — estado del cliente

```
Usuario hace click "Agregar al carrito"
    │  useCart().addItem(product)
    ▼
Zustand store (memoria RAM)
    │  persist middleware
    ▼
localStorage["electro-motos-cart:{userId}"]
```

---

## 5. Esquema de base de datos

```
┌─────────────┐         ┌──────────────────────────┐
│    User     │         │         Account           │
│─────────────│         │──────────────────────────│
│ id (PK)     │◄────────│ userId (FK)               │
│ email       │  1 : N  │ provider                  │
│ name        │         │ providerAccountId         │
│ image       │         └──────────────────────────┘
│ password?   │         ← NULL para usuarios Google
│ role        │         ← 'ADMIN' o 'CUSTOMER'
│ createdAt   │
└──────┬──────┘
       │ 1 : N
       ▼
┌─────────────┐         ┌─────────────┐
│    Order    │◄────────│   Payment   │
│─────────────│  1 : 1  │─────────────│
│ id (PK)     │         │ orderId(FK) │
│ userId (FK) │         │ provider    │
│ status      │         │ externalId  │ ← ID de Wompi / MP
│ total (Int) │         │ status      │
│ shipping    │         │ amount      │
│ paymentProv │         └─────────────┘
│ createdAt   │
└──────┬──────┘
       │ 1 : N
       ▼
┌─────────────────┐
│   OrderItem     │
│─────────────────│
│ orderId (FK)    │
│ productId (FK)──┼──────────────────┐
│ quantity        │                  │
│ priceAtPurchase │                  ▼
└─────────────────┘      ┌──────────────────────┐
                         │       Product        │
┌──────────────────┐     │──────────────────────│
│    Category      │◄────│ categoryId (FK)      │
│──────────────────│1:N  │ id (PK)              │
│ id (PK)          │     │ name · slug          │
│ name · slug      │     │ description          │
│ parentId?        │     │ price (Int)          │ ← centavos COP
│  (jerarquía)     │     │ stock · sku          │
└──────────────────┘     │ images[]             │
                         │ isActive             │
                         └──────────┬───────────┘
                                    │ 1 : N
                                    ▼
                       ┌─────────────────────────┐
                       │  MotorcycleCompatibility │
                       │─────────────────────────│
                       │ productId (FK)           │
                       │ brand · model · year?    │
                       └─────────────────────────┘

┌─────────────────┐    ┌──────────────────────┐
│    Settings     │    │     EmailQueue       │
│─────────────────│    │──────────────────────│
│ key (UNIQUE)    │    │ orderId · to         │
│ value           │    │ status · attempts    │
└─────────────────┘    │ nextRetry            │
                       └──────────────────────┘

┌──────────────────────────┐
│    VendeloOrderQueue     │
│──────────────────────────│
│ orderId · status         │
│ attempts · nextRetry     │
│ vendeloShipmentId?       │
└──────────────────────────┘
```

### Categorías — jerarquía de tres niveles

```
Sistema Eléctrico
  ├── Ramales · Reguladores · CDI · Baterías · Estatores · Bobinas

Repuestos
  ├── Filtro de Aire · Bujías · Conectores · Frenos · Repuestos Motor

Aceites          → Liquimoly · SKY
Llantas          → (subcategorías)
Accesorios       → Espejos · Exploradoras · Bombillos LED · Equipamiento
```

---

## 6. Flujo de autenticación

### Registro con email y contraseña

```
Browser — /auth/register
    │  fetch(`${NEXT_PUBLIC_API_URL}/auth/register`, { email, password, name })
    ▼
NestJS — POST /auth/register
    │  class-validator valida el DTO
    │  userRepo.findByEmail(email) → ¿ya existe? → 409
    │  bcrypt.hash(password, 12)
    │  prisma.user.create(...)
    │  → 201 { message: "Usuario registrado correctamente" }
    ▼
Browser — redirect a /auth/login
```

### Login con email y contraseña

```
Browser — /auth/login
    │  signIn('credentials', { email, password, redirect: false })
    ▼
NextAuth — Credentials.authorize()
    │  fetch(`${API_URL}/auth/login`, { email, password })
    ▼
NestJS — POST /auth/login
    │  bcrypt.compare(password, hash)
    │  jwtService.sign({ sub, email, role })
    │  → { accessToken, role, userId, name, email }
    ▼
NextAuth — jwt callback
    │  token.accessToken = data.accessToken
    │  token.role = data.role
    ▼
NextAuth — session callback
    │  session.user.accessToken = token.accessToken
    │  session.user.role = token.role
    ▼
Browser — router.push(callbackUrl ?? '/')
```

### Login con Google OAuth

```
Browser — signIn('google')
    ▼
Google — pantalla de consentimiento
    ▼
NextAuth — PrismaAdapter crea/vincula usuario
    ▼
NextAuth — jwt callback (account.provider === 'google')
    │  fetch(`${API_URL}/auth/session-token`, { email })
    │  header: x-internal-secret: INTERNAL_API_SECRET
    ▼
NestJS — POST /auth/session-token (endpoint interno)
    │  jwtService.sign({ sub, email, role })
    │  → { accessToken, role }
    ▼
NextAuth — token.accessToken = data.accessToken
    ▼
Browser — sesión activa con JWT NestJS
```

### Protección de rutas (proxy.ts)

```
Request a /admin/* o /checkout/*
    ▼
proxy.ts  (Node.js runtime)
    │
    ├── /admin/*  → sin sesión → redirect /auth/login
    │             → role !== 'ADMIN' → redirect /
    │             → ADMIN → next() ✓
    │
    └── /checkout/* → sin sesión → redirect /auth/login?callbackUrl=/checkout
                    → con sesión → next() ✓
```

---

## 7. Flujo de pago con Wompi

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as apps/web
    participant A as apps/api (NestJS)
    participant WP as Wompi
    participant DB as PostgreSQL

    B->>W: Completa checkout (dirección + datos)
    W->>A: POST /orders {items, shippingAddress, provider: WOMPI}
    A->>DB: CreateOrder → Order(status=PENDING)
    A->>A: WompiService.createTransaction(order)<br/>SHA256(reference+amount+COP+secret)
    A-->>B: {reference, integritySignature, publicKey, amountInCents}

    B->>WP: Redirect a checkout.wompi.co con query params
    WP->>B: Formulario de pago (tarjeta / Nequi / PSE)
    B->>WP: Usuario paga

    WP->>A: POST /payments/wompi/webhook
    A->>A: Validar firma SHA256 (WOMPI_EVENTS_SECRET)
    A->>DB: ConfirmPayment use case
    alt APPROVED
        A->>DB: Order.status = PAID, decrementStock()
        A->>A: EmailQueueService.enqueue(email, orderId)
        A->>A: VendeloOrderQueueService.enqueue(orderId)
    else DECLINED
        A->>DB: Order.status = CANCELLED
    end
    A-->>WP: 200 OK

    B->>W: Redirect a /checkout/confirmacion?orderId=xxx
    W->>DB: OrderStatusPoller consulta estado
    W-->>B: Página de confirmación
```

> **Por qué no usamos el `widget.js` de Wompi:** el widget usa `document.currentScript`
> para localizar su form padre. Esto solo funciona en scripts parseados desde HTML estático,
> no en scripts añadidos dinámicamente (que es lo que hace React/Next.js siempre).
> La URL directa produce exactamente la misma experiencia de pago.

---

## 8. Flujo de pago con Mercado Pago

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as apps/api (NestJS)
    participant MP as Mercado Pago
    participant DB as PostgreSQL

    B->>A: POST /orders {provider: MERCADO_PAGO}
    A->>DB: ¿Settings.MERCADOPAGO_ENABLED = true?
    alt Deshabilitado
        A-->>B: 403 Forbidden
    else Habilitado
        A->>MP: MercadoPagoService.createTransaction(order)
        MP-->>A: {init_point URL}
        A->>DB: Order(status=PENDING) + Payment(externalId)
        A-->>B: {redirectUrl}
        B->>MP: Redirect completo a Mercado Pago
        B->>MP: Usuario paga
        MP->>A: POST /payments/mercadopago/webhook (IPN)
        A->>A: Validar HMAC-SHA256 (x-signature header)
        A->>MP: getTransactionStatus(externalId) ← consulta activa
        A->>DB: ConfirmPayment (APPROVED / DECLINED / VOIDED)
        MP-->>B: back_url → /checkout/success o /checkout/failure
    end
```

---

## 9. Integración de despacho con Vendelo

Tras la confirmación de pago (webhook `APPROVED`), el pedido se encola automáticamente
para despacho a través de **Vendelo**, el operador logístico integrado.

### Flujo de despacho

```mermaid
sequenceDiagram
    participant WH as Webhook Wompi
    participant VQ as VendeloOrderQueueService
    participant VS as VendeloService
    participant HC as VendeloHttpClient
    participant VE as API Vendelo
    participant DB as PostgreSQL

    WH->>VQ: enqueue(orderId) → VendeloOrderQueue(PENDING)

    loop Cada 2 minutos
        VQ->>DB: findMany {status: PENDING, nextRetry <= now}
        VQ->>VS: createShipment(order)
        VS->>HC: POST /shipments (con retry + circuit breaker)
        HC->>VE: Llamada HTTP
        alt Éxito
            VE-->>HC: {shipment_id, tracking_code}
            HC-->>VS: respuesta
            VS-->>VQ: OK
            VQ->>DB: status=DONE, vendeloShipmentId saved
        else Error transitorio (5xx / 429 / red)
            HC->>HC: Retry con backoff 1s → 2s → 4s
            HC-->>VQ: Error
            VQ->>DB: attempts++, nextRetry = now + backoff(5s/30s/120s)
        else 3 intentos agotados
            VQ->>DB: status=FAILED, lastError logged
        end
    end
```

### Circuit Breaker en `VendeloHttpClient`

El cliente HTTP hacia Vendelo implementa un **circuit breaker** de tres estados para
proteger el sistema cuando la API de Vendelo experimenta fallas sostenidas:

| Estado | Condición | Comportamiento |
|---|---|---|
| `CLOSED` | Normal | Todas las llamadas pasan |
| `OPEN` | ≥ 5 fallos consecutivos | Rechaza llamadas inmediatamente durante 60 s |
| `HALF_OPEN` | Después de 60 s en OPEN | Permite una llamada de prueba |

Si la prueba tiene éxito, el circuito vuelve a `CLOSED`. Si falla, regresa a `OPEN`.

### Endpoints de Vendelo utilizados

| Operación | Endpoint | Descripción |
|---|---|---|
| Autenticación | `POST /auth/token` | Obtiene access token |
| Catálogo de ciudades | `GET /cities` | Ciudades disponibles con paginación |
| Crear envío | `POST /shipments` | Crea la orden de despacho |
| Estado del envío | `GET /shipments/{id}` | Consulta tracking |
| Sincronizar estado | `PATCH /orders/:id/sync-shipment` | Actualiza estado desde Vendelo |
| Cotizar envío | `POST /v1/admin/orders/quotation` | Estima el costo de envío sin crear el pedido |

### Cotización de envío (carrito/checkout)

`POST /shipping/quote` (NestJS, público vía `@Public()`) envuelve el use case `QuoteShipping`
para mostrarle al cliente un estimado de envío **antes de pagar**. Es puramente informativo:
Vendelo cobra el envío directamente al cliente al momento de la entrega, no nuestro Wompi — el
monto cargado en el checkout no cambia. Si el subtotal del carrito alcanza
`FREE_SHIPPING_THRESHOLD_CENTS`, ni siquiera se consulta a Vendelo.

```
/carrito, /checkout
    │  useShippingQuote(city, items) — debounce 500ms, hook compartido
    ↓
POST /api/shipping/quote (Next.js)         ← valida con zod, timeout 8s
    ↓
POST /shipping/quote (NestJS)              ← @Throttle 10 req/min/IP + 100/min global
    │  QuoteShipping use case               ← precios/stock siempre desde la BD
    ↓
VendeloService.quoteOrder()
    ↓
POST /v1/admin/orders/quotation (Vendelo)
```

Cache cliente en `useShippingQuoteStore` (Zustand + `sessionStorage`, TTL 5 min), compartida
entre carrito y checkout por clave `${cityCode}-${items ordenados}`. La ciudad seleccionada se
persiste en el store de carrito (`selectedCity`) para no pedirla dos veces.

### 9.1 Pago contra entrega (COD)

Además de Wompi/Mercado Pago, el checkout ofrece **pago contra entrega** (`paymentProvider: 'COD'`)
— el cliente paga en efectivo al repartidor de Vendelo, no a través de nuestra pasarela. Como no
existe un webhook de pasarela que confirme el pago, el ciclo de vida del pedido es distinto:

| Paso | Online (Wompi/MP) | COD |
| --- | --- | --- |
| Estado inicial del pedido | `PENDING` (espera webhook) | `COD_CONFIRMED` (inmediato, sin paso de autorización) |
| Descuento de stock | Al recibir webhook `APPROVED` | En la misma transacción de creación del pedido |
| Encolado en Vendelo / email confirmación | Disparado por el webhook | Disparado directo desde `OrdersController` tras crear el pedido |
| `payment_method_code` enviado a Vendelo | `EXTERNAL_PAYMENT` | `COD` |

**Estados propios de COD:** `PAID` significa "dinero recibido" y solo existe en pagos en línea. Un pedido
contraentrega usa `AWAITING_DEPOSIT` (falta el anticipo pre-envío, ver §9.3) y `COD_CONFIRMED` (confirmado; el
saldo se cobra en la puerta). El selector del admin solo ofrece los estados del método de pago del pedido y
`PATCH /api/orders/:id/status` rechaza mezclarlos. `AWAITING_DEPOSIT` no cuenta como ingreso.

**Restock automático:** si Vendelo reporta el envío como `RETURNED` o `CANCELLED` (paquete
rechazado en la puerta), `SyncShipmentStatus` restaura el stock de los `OrderItem` del pedido,
de forma atómica e idempotente — aplica a cualquier método de pago, no solo COD.

No hay restricción de monto ni de ciudad para ofrecer COD (MVP) — disponible en cualquier
ciudad con cobertura Vendelo.

**Toggle admin (`/admin/configuracion`):** el admin puede desactivar COD sin tocar código.
Estado persistido en la tabla `Settings` (clave `COD_ENABLED`, mismo patrón que
`MERCADOPAGO_ENABLED`). Si no existe la fila aún, se trata como **habilitado por defecto**.

| Estado | Checkout (cliente) | `POST /orders` con `paymentProvider: 'COD'` |
| --- | --- | --- |
| Habilitado (o sin fila en Settings) | Muestra el selector "Pago en línea" / "Pago contra entrega" | Acepta el pedido |
| Deshabilitado | Solo aparece "Pago en línea" — el selector ni se renderiza | `403 ForbiddenException` |

No borra ninguna funcionalidad: el código de creación de pedidos COD, Vendelo y el webhook de
envío siguen intactos — el toggle solo controla si se *ofrece* la opción. `PATCH /admin/settings/cod`
(`AdminSettingsController`, `@Roles('ADMIN')`) escribe el setting; `CodToggle.tsx` es el switch en la UI.

### 9.3 Anticipo pre-envío de contraentrega

Los pedidos contraentrega tienen más devoluciones y entregas fallidas, y el flete de ida y vuelta lo asume
el negocio. Para comprometer al cliente con el pedido, el admin puede exigir un **anticipo** que se paga por
Wompi **antes** de despachar y se **descuenta** de lo que se cobra en la puerta.

**Configuración (`/admin/configuracion` → Pago contra entrega → "Anticipo pre-envío"):** el admin escribe pesos;
se guarda en centavos en `Settings.COD_DEPOSIT_AMOUNT` (`PUT /admin/settings/cod-deposit`). **0 o sin fila =
desactivado** (default). Se puede cambiar sin desplegar.

| Situación | Resultado |
| --- | --- |
| Anticipo activo + envío a domicilio | `AWAITING_DEPOSIT`, sin descontar stock; el checkout abre el widget Wompi por el anticipo |
| Retiro en tienda | **Exento**: nace `COD_CONFIRMED` sin anticipo |
| Anticipo mayor a producto + flete | Se limita a **producto + flete COD** (no solo al producto) |
| Anticipo desactivado | Flujo anterior (`COD_CONFIRMED` inmediato) |

**Ciclo de vida:** `AWAITING_DEPOSIT` → (webhook Wompi `APPROVED`) → `COD_CONFIRMED` → `SHIPPED` → `DELIVERED`.
Al aprobarse el anticipo ocurre lo que antes ocurría al crear el pedido: se descuenta el stock, se invalida la
caché de la tienda, se encola el correo y se encola en Vendelo. Un anticipo **rechazado no cancela** el pedido:
queda esperando para reintentar. Si pasan **24 h** sin pagar, `ExpiredOrdersCleanupService` lo cancela (no hay
stock que restaurar).

**Diseño:** el anticipo reutiliza el único `Payment` del pedido (provider `WOMPI`, `amount` = anticipo) y la misma
referencia `ORDER-{id}-{ts}`, de modo que el webhook de Wompi no cambia. `Order.codDepositAmount` guarda el monto
y `codBalanceDue(order)` calcula el saldo. `ConfirmPayment` valida el monto del webhook contra el anticipo (no
contra el total) y transiciona desde `AWAITING_DEPOSIT`. Un pedido COD con anticipo conserva `paymentProvider = COD`.

**Flete en COD (`Order.codShippingDue`):** en contraentrega el flete no se cobra en línea ni entra a `total`
(`shippingTotal = 0`): el cliente lo paga a la transportadora al recibir. `CreateOrder` lo cotiza con método `COD`
al crear el pedido (retiro en tienda no cotiza; envío gratis o cotización fallida = 0) y lo congela en
`codShippingDue`. El saldo en la puerta es `total + codShippingDue − codDepositAmount` (`codBalanceDue`), y el tope
del anticipo es `total + codShippingDue`. Lo muestran el checkout, la confirmación, el correo y el admin. Wompi sigue
cobrando exactamente `codDepositAmount`. Si el anticipo cubre el producto pero no todo el flete, Vendelo no puede
recaudar solo el saldo de flete (no acepta `unit_price` 0 en COD): el pedido va `EXTERNAL_PAYMENT` y el servicio
registra una advertencia para cobrar ese saldo manualmente.

**Reintento de pago:** `POST /orders/:id/deposit-transaction?token=` genera una transacción Wompi nueva (dueño con
sesión o enlace firmado de invitado). La página `/checkout/confirmacion` lo ofrece con `PayDepositSection`.

**Vendelo:** el esquema de `discounts` no está confirmado por Vendelo, así que el anticipo se reparte en proporción
entre las líneas en `unit_price` (`prorateDepositIntoUnitPrices`), para que el repartidor cobre el saldo. Si el
anticipo cubre todo el subtotal, el pedido va como `EXTERNAL_PAYMENT`. **Pendiente de validar en un pedido real:**
que Vendelo acepte precios unitarios con decimales y que el valor a recaudar de la guía sea el saldo.

**Políticas:** la sección 7 de `/legal/politica-de-envios` (id `seccion-contraentrega`) explica el anticipo y
muestra el monto vigente (`getCachedCodDepositCents`, tag `settings`; `CodDepositForm` lo invalida al guardar). Se
devuelve completo si el cliente cancela antes del despacho o la tienda no puede despachar; se retiene si rechaza el
pedido en la puerta sin causa justificada (cubre el flete de ida y regreso, ver `politica-de-cambios`); sin pago en 24 h
el pedido se cancela sin cobro.

**Limitaciones conocidas:** la reconciliación de Wompi (`WompiReconciliationService`) solo revisa pedidos
`paymentProvider = WOMPI`, por lo que un webhook perdido de un anticipo COD no se reconcilia solo; el admin puede
confirmar el estado a mano. Los cupones siguen siendo solo para pagos Wompi. Pendiente: correo recordatorio del
anticipo y la revisión legal del texto de retención.

### 9.2 Peso y dimensiones reales de envío

`Product` tiene 4 campos opcionales — `weightKg`, `heightCm`, `widthCm`, `lengthCm` (nullable,
cargados por el admin en `/admin/productos/[id]`, sección "Envío"). `VendeloService.createOrder()`
y `.quoteOrder()` los usan como override del default genérico configurado por env var
(`VENDELO_DEFAULT_WEIGHT_KG=1`, `VENDELO_DEFAULT_HEIGHT_CM=25`, `VENDELO_DEFAULT_WIDTH_CM=25`,
`VENDELO_DEFAULT_LENGTH_CM=10`):

```ts
weight: productSnapshot.weightKg ?? defaultWeightKg
```

**Por qué existe esto:** antes, *todos* los productos usaban el mismo peso/dimensiones fijos sin
importar qué se estuviera enviando. Coordinadora recalcula el flete real con el peso pesado en
bodega al despachar — cualquier producto más pesado/grande que el default genérico generaba un
flete real mayor al cotizado en el checkout, cobrando de más al negocio sobre lo ya cobrado al
cliente. El default (1kg, 25x25x10cm) se eligió deliberadamente sobredimensionado — mientras el
admin no cargue el dato real, es preferible sobreestimar el flete (margen a favor del negocio)
que subestimarlo (pérdida).
Mientras un producto no tenga estos campos cargados, sigue usando el default (comportamiento legacy,
sin romper nada) — pero la cotización para ese producto seguirá siendo aproximada.

`QuoteShipping` (cotización en carrito/checkout) resuelve estos campos desde la BD junto con el
precio, así que el estimado que ve el cliente ya refleja el peso real si está cargado.

### 9.3 Flete cobrado en línea junto con el producto

En vez de que el negocio absorba el costo del flete (comportamiento legado, siempre así antes de
esta función), el cliente puede pagar **producto + envío en un solo cargo** de Wompi/Mercado Pago.
El negocio le sigue pagando a Vendelo el flete desde su billetera al despachar (sin cambios ahí) —
ahora recupera ese costo del cliente en vez de asumirlo en silencio.

Reemplaza el intento anterior de que Vendelo recaudara *solo el flete* en efectivo al entregar
(`Order.shippingCod`, ver historial abajo) — Vendelo rechazó las dos formas probadas de lograrlo, así
que se abandonó esa vía y en su lugar se suma el flete al cobro que ya funciona de forma confiable.

**Política global, no elección del cliente** — controlada por el admin desde `/admin/configuracion`
con el toggle **"Flete pagado en línea"** (setting `SHIPPING_ONLINE_ENABLED`, **default
desactivado** — deliberado, para no empezar a cobrar flete extra sin opt-in explícito). El checkout
no tiene checkbox: `orders.controller.ts` lee el setting y decide para todo pedido `WOMPI`/`MERCADO_PAGO`.

```
SHIPPING_ONLINE_ENABLED=false (default) → comportamiento legado: shippingTotal=0, el negocio
                                           absorbe el flete desde su billetera Vendelo
SHIPPING_ONLINE_ENABLED=true            → CreateOrder cotiza el flete (delegando en QuoteShipping,
                                           misma lógica de peso real + umbral de envío gratis) y lo
                                           suma al total: total = productSubtotal + shippingTotal
```

`Order.total` pasa a significar el **total cobrado** (producto + flete cuando se cobra en línea) —
así `WompiService`/`MercadoPagoService`/`ConfirmPayment`, que ya leen `order.total` directamente,
funcionan sin ningún cambio de código. `Order.shippingTotal` (nuevo campo, default `0`) guarda el
componente de flete por separado, para desglosarlo en el comprobante y el panel admin.

**Falla segura — nunca bloquea el checkout:** si falta `cityCode`/`subdivisionCode` en la dirección,
si la cotización a Vendelo falla, o si el flete cotizado supera `MAX_SHIPPING_CHARGE_CENTS`
(tope defensivo, $50.000 COP por defecto), `CreateOrder.execute()` degrada a `shippingTotal: 0` — el
pedido se crea igual y el negocio absorbe el flete como en el caso legado. `CreateOrderOutput.shippingQuoteFallback`
señala cuándo pasó esto para que `orders.controller.ts` lo loggee como warning.

`CreateOrder` compone el use case `QuoteShipping` ya existente (constructor 4º parámetro
**opcional**, para no romper instanciaciones de 3 argumentos que no cobran flete en línea) — no
duplica la lógica de cotización, peso real por producto, ni el umbral de envío gratis.

El comprobante de venta y el modal de detalle en `/admin/pedidos` desglosan Subtotal / Envío / Total
cuando `shippingTotal > 0`, para que los números siempre cuadren.

**Rollout:** al desplegar esta función se borró cualquier fila `SHIPPING_ONLINE_ENABLED` existente
en `Settings` (el toggle traía un significado distinto de un intento anterior) — todo ambiente
arranca en el default seguro (desactivado) hasta que el admin lo active manualmente.

### 9.4 Apartado "Guía Vendelo" en el panel admin

Todo el flujo de despacho es automático (webhook → `VendeloOrderQueueService` → Vendelo), pero
cuando algo falla el admin no tenía forma de verlo ni de recuperarlo sin tocar la base de datos.
El modal de detalle de `/admin/pedidos` incluye la sección **Guía Vendelo**, que expone el estado
consolidado del despacho y las acciones correctivas.

**Máquina de estados que se le muestra al admin:**

| Situación | Qué ve | Acción disponible |
|---|---|---|
| `deliveryMethod = STORE_PICKUP` | "Retiro en tienda — sin guía" | ninguna (nunca se despacha) |
| Cola en `PENDING` / `PROCESSING` | "En cola — intento N/3" + próximo reintento | ninguna (esperar al worker) |
| Cola en `FAILED` | Banner rojo con el `lastError` crudo de Vendelo | **Reintentar envío a Vendelo** |
| `vendeloOrderId` asignado, sin `Shipment` | "Pedido creado en Vendelo" | **Generar guía** |
| `Shipment` existente | Estado, tracking y transportador | **Ver / Descargar guía PDF** |

**Flujo de datos** (el navegador nunca habla directo con la API de Vendelo ni con NestJS):

```
VendeloGuiaSection (client component)
    │  GET  /api/admin/vendelo/orders/[id]           ← estado consolidado
    │  POST /api/admin/vendelo/orders/[id]/requeue   ← reencolar pedido fallido
    │  POST /api/admin/vendelo/orders/[id]/shipment  ← crear envío (guía)
    │  GET  /api/admin/vendelo/orders/[id]/guia      ← stream del PDF
    ↓  route handlers Next.js — validan session.user.role === 'ADMIN'
NestJS  /admin/vendelo/*  — @Roles('ADMIN')
    ↓
VendeloService → API Vendelo
```

La etiqueta se pide siempre con `output: 'BASE64'` y se re-emite como `application/pdf` desde el
route handler. La alternativa (`output: 'URL'`) devuelve un enlace temporal de Vendelo que expira;
esa URL igual se persiste en `Shipment.labelUrl` como referencia, pero no es lo que consume la UI.

**Idempotencia del reintento:** `VendeloOrderQueueService.requeue()` rechaza el pedido si ya tiene
`vendeloOrderId` (ya existe en Vendelo — reintentarlo lo duplicaría) o si es `STORE_PICKUP`. Sobre
un pedido en `FAILED` resetea la fila existente a `PENDING / attempts: 0` en vez de crear una nueva,
y dispara `processNext()` inmediatamente sin esperar el tick de 2 minutos.

Además, la lista de `/admin/pedidos` tiene una columna **Guía** con un indicador de color por fila
(🟢 con guía · 🔵 en Vendelo · 🟡 en cola · 🔴 fallida · ⚪ retiro en tienda), resuelta en el Server
Component con dos queries agregadas — sin N+1 sobre la tabla.

---

## 10. Servicios de background (colas y reconciliación)

NestJS levanta tres servicios de fondo al iniciar (`OnModuleInit`). Todos usan
**PostgreSQL como broker** (sin Redis ni BullMQ) y se limpian correctamente en `OnModuleDestroy`.

> **Consumo de Neon (2026-10-24, ver [sección 27](#27-consumo-de-neon-cu-hours)).** Neon cobra por
> tiempo de compute encendido y lo apaga tras ~5 min sin queries. Por eso las dos colas
> **ya no consultan la BD en cada tick**: el tick de 2 min solo consulta si esta instancia encoló o
> reencoló algo (o si hay reintentos pendientes) y, por seguridad, una vez al arrancar y cada hora.
> Los tiempos de envío y el backoff 5 s → 30 s → 120 s no cambian. La reconciliación de Wompi y el
> poller de envíos de Vendelo corren cada **1 h** (antes 15 y 5 min).

### `EmailQueueService` — Cola de correos de confirmación

Los emails de confirmación **nunca se envían inline** en el webhook. Esto evita que un
fallo de Resend bloquee la respuesta al procesador de pagos.

```
Webhook APPROVED
    │  EmailQueueService.enqueue(email, orderId)
    ▼
EmailQueue { status: PENDING } — escrito en BD

┌─────────────────────────────────────────┐
│  setInterval cada 2 min                 │
│  (solo consulta si hay trabajo local    │
│   o toca el barrido de 1 h)             │
│                                         │
│  findMany { status: PENDING,            │
│             nextRetry <= now }          │
│  → ResendEmailService.send(...)         │
│                                         │
│  Éxito → status = DONE                  │
│  Error → attempts++                     │
│          nextRetry = +5s / +30s / +120s │
│  3 fallos → status = FAILED             │
└─────────────────────────────────────────┘
```

### `VendeloOrderQueueService` — Cola de despacho

Idéntico patrón al `EmailQueueService` pero encola pedidos para despacho en Vendelo.
Reintentos: 3 intentos con backoff 5 s → 30 s → 120 s.

**Protección contra duplicados (defense in depth, evita el bug histórico de
órdenes triplicadas en Vendelo):**

1. **Guard de idempotencia** — si `order.vendeloOrderId` ya existe, se marca `SENT` sin volver a llamar a Vendelo.
2. **Claim atómico de fila** — `updateMany({ where: { id, status: 'PENDING' } })` antes de procesar. Si `count === 0`, otra instancia de Cloud Run (o otro tick) ya la reclamó. La fila pasa a `PROCESSING` con `processingStartedAt`.
3. **Sweeper de huérfanas** — al inicio de cada ciclo, libera (`PROCESSING → PENDING`) filas atascadas por más de 5 min, cubriendo el caso de un contenedor que crashea a mitad de proceso.
4. **Commit idempotente** — el `update` final de `Order.vendeloOrderId` usa `updateMany({ where: { vendeloOrderId: null } })` en vez de `update` simple.
5. **`VendeloHttpClient.post()` no reintenta en `5xx`** para `/v1/admin/orders` (parámetro `retryOn5xx: false`) — Vendelo no trata `external_order_id` como key única, así que un retry sobre un 5xx puede crear una orden duplicada si la primera request sí fue procesada. Sigue reintentando en `429` y errores de red.

También carga `product: { select: { sku, name } }` al construir el `domainOrder`, para que `VendeloService` envíe el SKU y nombre comerciales reales en `line_items` (antes enviaba el cuid interno de Prisma).

### `WompiReconciliationService` — Reconciliación de pagos

Cubre el escenario donde Wompi procesó el pago pero su webhook **nunca llegó** al servidor
(falla de red, reinicio, misconfiguration temporal).

```
┌──────────────────────────────────────────────────────────┐
│  setInterval cada 1 h                                    │
│                                                          │
│  Busca: status=PENDING + provider=WOMPI                  │
│         + createdAt < (now - 15 min)                     │
│         + payment.externalId IS NOT NULL                 │
│                                                          │
│  Por cada pedido:                                        │
│    WompiService.getTransactionStatus(externalId)         │
│    → Si APPROVED → ConfirmPayment use case               │
│    → Si DECLINED → Order.status = CANCELLED             │
│    → Si PENDING  → ignorar (aún procesando)              │
└──────────────────────────────────────────────────────────┘
```

> El batch size máximo por ciclo es 20 pedidos para evitar sobrecarga en el primer
> arranque tras un período de inactividad del servidor.

---

## 11. API NestJS — Referencia completa

Base URL: `http://localhost:3001` (dev) · Documentación interactiva: `http://localhost:3001/api/docs`

### Autenticación

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `POST` | `/auth/register` | Público | Registro con email + contraseña |
| `POST` | `/auth/login` | Público | Login → devuelve JWT NestJS |
| `POST` | `/auth/session-token` | Internal secret | Emite JWT para usuarios Google OAuth |

**POST `/auth/login`**

```json
// Request
{ "email": "admin@electromotos-tony.co", "password": "Admin123!" }

// 200 — OK
{
  "accessToken": "eyJhbGci...",
  "role": "ADMIN",
  "userId": "cuid_xxx",
  "name": "Admin Tony",
  "email": "admin@electromotos-tony.co"
}

// 401 — Credenciales inválidas
{ "message": "Credenciales inválidas", "statusCode": 401 }
```

### Productos (público)

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `GET` | `/products` | Público | Lista productos con filtros opcionales |

```
GET /products?category=sistema-electrico&inStock=true&page=1&limit=12
GET /products?search=yamaha&minPrice=5000000&maxPrice=20000000
```

### Pedidos

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `POST` | `/orders` | JWT opcional (invitados, throttle 10/min) | Crea pedido y prepara transacción de pago. Devuelve `accessToken` para ver el pedido sin sesión |
| `PATCH` | `/orders/:id/status` | JWT + ADMIN | Actualiza estado manualmente |
| `PATCH` | `/orders/:id/sync-shipment` | JWT + ADMIN | Sincroniza estado de envío con Vendelo |

### Pagos

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `POST` | `/payments/wompi/integrity` | Público | Genera firma SHA256 para el widget |
| `POST` | `/payments/wompi/webhook` | Firma Wompi | Webhook IPN de Wompi |
| `POST` | `/payments/mercadopago/create-preference` | JWT | Crea preferencia MP |
| `POST` | `/payments/mercadopago/webhook` | Firma MP | Webhook IPN de Mercado Pago |

### Cupones y reseñas

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `POST` | `/coupons/validate` | JWT opcional (throttle 20/min) | Valida un cupón. Invitados: 403 si exige cuenta; enviar `buyer` para cupones de un uso |
| `POST` | `/reviews` | Token firmado del correo (throttle 5/min) | Envía reseña verificada (pedido `DELIVERED`, una por ítem) |
| `GET` | `/admin/reviews?status=` | JWT + ADMIN | Lista reseñas por estado |
| `PATCH` | `/admin/reviews/:id` | JWT + ADMIN | Aprueba / rechaza una reseña |
| `PUT` | `/admin/settings/cro` | JWT + ADMIN | Umbrales de prueba social y estimación de entrega |

### Contacto

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `POST` | `/contact` | Público (throttle 3/min) | Envía un mensaje de PQR por correo a `h2ronlinestore@gmail.com` |

### Health check

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `GET` | `/health` | Público | Estado del proceso, **sin tocar la BD** (`{ status: 'ok', uptime }`) |
| `GET` | `/health/db` | Público | Igual + `SELECT 1` a la BD. Despierta Neon: no usarlo en monitores de uptime |

### Admin (requieren JWT + rol ADMIN)

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/admin/dashboard` | Métricas: revenue, pendientes, stock bajo |
| `POST` | `/admin/products` | Crear producto |
| `PUT` | `/admin/products/:id` | Editar producto |
| `DELETE` | `/admin/products/:id` | Eliminar producto |
| `PATCH` | `/admin/products/:id/stock` | Actualizar stock individual |
| `POST` | `/admin/products/upload-image` | Subir imagen a Cloudinary |
| `PATCH` | `/admin/stock/bulk` | Actualizar stock masivo por SKU |
| `PATCH` | `/admin/settings/mercadopago` | Activar/desactivar Mercado Pago |

### Seguridad global (NestJS)

- **ThrottlerGuard**: 100 req/min global. Login → 10/min. Registro → 5/min.
- **JwtAuthGuard**: todas las rutas requieren JWT salvo las marcadas `@Public()`.
- **RolesGuard**: rutas admin verifican `role === 'ADMIN'`.
- **Helmet** + compresión en todos los responses.
- **CORS**: en producción solo acepta `FRONTEND_URL`. En desarrollo acepta localhost y dominios ngrok configurados.

---

## 12. Variables de entorno

### `apps/api/.env`

```bash
# ── Base de datos ──────────────────────────────────────────────────────────────
DATABASE_URL="postgresql://user:pass@ep-xxx.region.aws.neon.tech/dbname?sslmode=verify-full"

# ── JWT ────────────────────────────────────────────────────────────────────────
# Generar con: node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"
JWT_SECRET=
JWT_EXPIRES_IN=7d

# ── Google OAuth ───────────────────────────────────────────────────────────────
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# ── Wompi ──────────────────────────────────────────────────────────────────────
WOMPI_PUBLIC_KEY=pub_test_xxxx
WOMPI_PRIVATE_KEY=prv_test_xxxx
WOMPI_INTEGRITY_SECRET=test_integrity_xxxx
WOMPI_EVENTS_SECRET=test_events_xxxx
WOMPI_ENV=sandbox                          # sandbox | production

# ── Mercado Pago ───────────────────────────────────────────────────────────────
MP_ACCESS_TOKEN=TEST-xxx
MP_PUBLIC_KEY=TEST-xxx
MP_WEBHOOK_SECRET=

# ── Vendelo (logística) ────────────────────────────────────────────────────────
VENDELO_API_URL=https://api.venndelo.com   # la doble "n" no es typo: es la URL real
VENDELO_API_KEY=
VENDELO_WEBHOOK_SECRET=
# Datos del comercio → pickup_info de cada pedido Vendelo. VENDELO_STORE_NAME es
# el remitente que se imprime en la guía.
VENDELO_STORE_NAME=H2r Online Store
VENDELO_STORE_PHONE=
VENDELO_STORE_ADDRESS=
VENDELO_STORE_CITY_CODE=                   # DIVIPOLA de 8 dígitos (ej. 68001000 = Bucaramanga)
VENDELO_STORE_SUBDIVISION_CODE=            # Debe corresponder a la ciudad (ej. 68 para 68001000)
# Peso/dimensiones por defecto cuando el producto no los tiene cargados
VENDELO_DEFAULT_WEIGHT_KG=1
VENDELO_DEFAULT_HEIGHT_CM=25
VENDELO_DEFAULT_WIDTH_CM=25
VENDELO_DEFAULT_LENGTH_CM=10

# ── Email (Resend) ─────────────────────────────────────────────────────────────
RESEND_API_KEY=re_xxx
RESEND_FROM_EMAIL=no-reply@electromotos-tony.co

# ── Imágenes (Cloudinary) ──────────────────────────────────────────────────────
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# ── App ────────────────────────────────────────────────────────────────────────
NODE_ENV=development
PORT=3001
FRONTEND_URL=http://localhost:3000

# ── Seguridad interna (NextAuth ↔ NestJS) ──────────────────────────────────────
# Debe coincidir exactamente con apps/web/.env.local
# Generar con: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
INTERNAL_API_SECRET=
```

### `apps/web/.env.local`

```bash
# ── Base de datos (Server Components acceden directo a Prisma) ─────────────────
DATABASE_URL="postgresql://..."

# ── NestJS API ─────────────────────────────────────────────────────────────────
API_URL=http://localhost:3001              # server-side (NextAuth, Server Actions)
NEXT_PUBLIC_API_URL=http://localhost:3001  # client-side (componentes React)

# ── NextAuth ───────────────────────────────────────────────────────────────────
# Generar con: openssl rand -base64 32
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://localhost:3000

# ── Seguridad interna ──────────────────────────────────────────────────────────
# Debe coincidir exactamente con apps/api/.env
INTERNAL_API_SECRET=

# ── Google OAuth ───────────────────────────────────────────────────────────────
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# ── Wompi (key pública para el cliente) ───────────────────────────────────────
WOMPI_PUBLIC_KEY=pub_test_xxxx

# ── Cloudinary ─────────────────────────────────────────────────────────────────
CLOUDINARY_CLOUD_NAME=
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# ── WhatsApp ───────────────────────────────────────────────────────────────────
NEXT_PUBLIC_WHATSAPP_NUMBER=573XXXXXXXXX  # Sin espacios ni guiones
```

### `packages/database/.env`

```bash
# Necesario para pnpm db:seed y pnpm db:studio
DATABASE_URL="postgresql://..."
```

> **Nota de seguridad:** `INTERNAL_API_SECRET` debe tener al menos 32 caracteres.
> `WOMPI_EVENTS_SECRET` y `WOMPI_INTEGRITY_SECRET` son obligatorios; el servidor no
> arranca si están vacíos (validación en `main.ts`).

---

## 13. Instalación y ejecución local

### Requisitos previos

- **Node.js 20+**
- **pnpm 9+** — `npm install -g pnpm`
- Una base de datos PostgreSQL accesible (se recomienda [Neon](https://neon.tech) en desarrollo)

### Pasos

```bash
# 1. Clonar el repositorio
git clone <url-del-repo>
cd electro-motos-tdk

# 2. Instalar dependencias de todo el monorepo
pnpm install

# 3. Crear los archivos de entorno a partir de los ejemplos
cp apps/api/.env.example         apps/api/.env
cp apps/web/.env.local.example   apps/web/.env.local
cp packages/database/.env.example packages/database/.env
# Luego completar los valores reales en cada archivo

# 4. Generar el cliente Prisma
pnpm --filter @h2r/database generate

# 5. Aplicar migraciones
pnpm --filter @h2r/database exec prisma migrate deploy

# 6. Poblar la base de datos con datos de prueba
pnpm run db:seed

# 7. Levantar el backend — NestJS en :3001
pnpm --filter @h2r/api dev

# 8. Levantar el frontend — Next.js en :3000 (otra terminal)
pnpm --filter @h2r/web dev
```

### Comandos de referencia

```bash
# ── Monorepo ───────────────────────────────────────────────────────────────────
pnpm dev                                        # Levanta web + api en paralelo
pnpm build                                      # Build completo con Turborepo
pnpm lint                                       # ESLint en todo el monorepo
pnpm type-check                                 # tsc --noEmit en todos los paquetes

# ── Base de datos ──────────────────────────────────────────────────────────────
pnpm run db:seed                                # Re-ejecutar seed
pnpm run db:studio                             # Prisma Studio en :5555
pnpm --filter @h2r/database exec prisma migrate dev --name <nombre>
pnpm --filter @h2r/database generate           # Regenerar cliente Prisma

# ── Tests ──────────────────────────────────────────────────────────────────────
pnpm --filter @h2r/domain test                 # Tests unitarios del dominio
pnpm --filter @h2r/api test                    # Tests unitarios del API
pnpm --filter @h2r/domain exec vitest run --coverage  # Cobertura (umbral: 80%)

# ── Build individual ───────────────────────────────────────────────────────────
pnpm --filter @h2r/api build                   # Build NestJS → dist/main.js
pnpm --filter @h2r/web build                   # Build Next.js

# ── Swagger ────────────────────────────────────────────────────────────────────
# http://localhost:3001/api/docs  (solo disponible con NODE_ENV=development)
```

---

## 14. Despliegue en producción

### API → Railway

```bash
# Build command
pnpm install --frozen-lockfile && \
  pnpm --filter @h2r/database generate && \
  pnpm --filter @h2r/api build

# Start command
node apps/api/dist/main.js
```

Variables de entorno requeridas en Railway: todas las de `apps/api/.env` con valores
de producción. Cambiar `WOMPI_ENV=production`, `NODE_ENV=production` y `FRONTEND_URL`
al dominio real de Vercel.

### Web → Vercel

```bash
# Build command
pnpm install --frozen-lockfile && \
  pnpm --filter @h2r/database generate && \
  pnpm --filter @h2r/web build
```

Configurar en el panel de Vercel: Framework `Next.js`. Variables de entorno de
`apps/web/.env.local` con valores de producción.

### Webhooks en producción

Configurar en el panel de Wompi (sandbox/producción):

```
Webhook URL: https://tu-api.railway.app/payments/wompi/webhook
```

Para desarrollo local con webhooks reales:

```bash
ngrok http 3001
# Usar la URL pública generada en el panel de Wompi sandbox
# Ejemplo: https://abc123.ngrok.io/payments/wompi/webhook
```

---

## 15. Credenciales de prueba

Después de ejecutar `pnpm run db:seed`:

### Administrador del sistema

| Campo | Valor |
|---|---|
| Email | `admin@electromotos-tony.co` |
| Contraseña | `Admin123!` |
| Panel | `http://localhost:3000/admin` |

### Cliente de prueba

| Campo | Valor |
|---|---|
| Email | `cliente@ejemplo.co` |
| Contraseña | `Cliente123!` |

### Tarjeta de prueba Wompi (sandbox)

| Campo | Valor |
|---|---|
| Número | `4242 4242 4242 4242` |
| Vencimiento | Cualquier fecha futura |
| CVV | `123` |
| Nombre | Cualquier nombre |

---

## 16. Panel de administración

Acceso exclusivo para usuarios con rol `ADMIN`. URL: `http://localhost:3000/admin`

| Ruta | Funcionalidad |
|---|---|
| `/admin` | Dashboard: ingresos del día, pedidos pendientes, stock bajo |
| `/admin/productos` | Lista de productos — crear, editar, mover a papelera |
| `/admin/productos/papelera` | Productos eliminados — restaurar desde la papelera |
| `/admin/productos/[id]` | Formulario de edición con upload a Cloudinary |
| `/admin/pedidos` | Todos los pedidos filtrados por estado + columna "Guía" y sección **Guía Vendelo** en el modal de detalle (reintentar despacho, generar guía, descargar PDF — ver [9.4](#94-apartado-guía-vendelo-en-el-panel-admin)) + botón de **WhatsApp** por fila (ver [16.1](#161-contactar-al-cliente-por-whatsapp-desde-pedidos)) |
| `/admin/stock` | Productos con stock ≤ 5, actualización individual de stock |
| `/admin/sync` | Sincroniza stock y precio con el export `.xlsx` de Optimun (local físico) |
| `/admin/resenas` | Moderación de reseñas verificadas (pendientes / aprobadas / rechazadas) |
| `/admin/banners` | Banners del Hero: imagen desktop + imagen mobile, texto alternativo y botón CTA |
| `/admin/configuracion` | Toggles de pasarelas y umbrales de prueba social / estimación de entrega |

### 16.1 Contactar al cliente por WhatsApp desde Pedidos

La columna **Acciones** de `/admin/pedidos` incluye un botón verde de WhatsApp que abre `OrderWhatsAppModal`:

1. Muestra una guía de 3 pasos (elegir plantilla → revisar/editar el texto → abrir WhatsApp).
2. Ofrece plantillas predeterminadas (`WHATSAPP_TEMPLATES` en `apps/web/src/lib/whatsapp.ts`), entre ellas
   **Soporte general** ("Hola! Hablas con el soporte de Tiendah2r…") y un mensaje personalizado.
3. El texto se rellena con variables (`{nombre}`, `{pedido}`, `{total}`, `{estado}`) y es editable antes de enviar.
4. "Abrir en WhatsApp" abre `https://wa.me/57XXXXXXXXXX?text=…` en una pestaña nueva: el mensaje sale desde la
   sesión de WhatsApp (Web o app) del propio admin. No hay API de WhatsApp Business, credenciales ni número
   configurado en el sistema, y **no se registra** quién escribió ni qué se envió.

El teléfono se lee de `Order.shippingAddress.phone` (texto libre) y se normaliza con `normalizeColombianPhone`:
10 dígitos que empiezan en `3`, con o sin prefijo `57`. Si no es válido, el botón queda deshabilitado.
Tests: `pnpm --filter @h2r/web test`.

### 16.2 Contacto del cliente por WhatsApp (lado tienda)

Inverso de 16.1: el cliente abre un chat con el WhatsApp de la tienda (`NEXT_PUBLIC_WHATSAPP_NUMBER`, vía
`WHATSAPP_URL()` de `lib/contact.ts`) con un mensaje armado según el pedido (`buildCustomerSupportMessage` en
`lib/whatsapp.ts`: nombre, nº de pedido, estado, total y guía si existe; nunca documento, dirección ni correo).
Se renderiza con `OrderSupportLink` y no escribe nada en la base de datos.

| Lugar | Quién | Cuándo |
|---|---|---|
| `/pedidos`, por pedido | Cliente con cuenta | `PENDING`/`AWAITING_DEPOSIT` (problema de pago), `PAID`/`COD_CONFIRMED` (consulta), `SHIPPED` (envío, con guía), `DELIVERED` solo dentro de 30 días desde la entrega. `CANCELLED`: sin botón |
| Confirmación del checkout | Cliente e invitado | Siempre |
| `WompiWidget` | Cliente e invitado | Solo si el script de Wompi falla (`scriptFailed`), junto al botón de pago de respaldo |

Los invitados no tienen `/pedidos`, así que solo ven el botón en esos dos últimos lugares. `/pedidos` lee además
`Shipment.trackingNumber` y `Shipment.updatedAt` en la misma query (sin consultas adicionales).

**Barra lateral:** la marca (arriba) y el bloque de la cuenta (email, "Ver tienda", "Salir") quedan fijos;
solo la lista de secciones (`AdminNav`) hace scroll cuando no cabe en pantallas bajas. Al cambiar de ruta,
la sección activa se desplaza a la vista (`scrollIntoView({ block: 'nearest' })`).

### Ayuda contextual (botón ⓘ)

Las secciones del panel admin con flujos no obvios (`/admin/sync`, `/admin/pedidos`,
`/admin/stock`, `/admin/productos/[id]`, `/admin/productos/nuevo`, `/admin/categorias`) tienen un botón ⓘ en la
esquina superior derecha que abre un modal explicando qué hace la sección y los pasos para
usarla — pensado para casos donde la UI por sí sola no transmite el contexto necesario (ej.
sincronización con un sistema externo, reglas de negocio silenciosas, límites no aplicados
realmente).

Patrón reusable en `apps/web/src/components/admin/`:

- `AdminHelpButton.tsx` — componente genérico (botón + modal accesible: cierre con Esc, click
  fuera, o botón ✕). No requiere cambios para agregarlo a una nueva sección.
- `help-content/<seccion>.ts` — un archivo por sección con `{ title, summary, steps[] }`. Para
  páginas con más de un modo (ej. producto nuevo vs. editar) se exportan varias variantes desde
  el mismo archivo y la página elige cuál pasar al componente.

**Nota:** la importación masiva de stock por CSV (`CsvStockImport`) se eliminó — quedó cubierta
por `/admin/sync`, que sincroniza todo el inventario desde el export de Optimun en vez de un
archivo CSV manual.

Para agregar ayuda a una nueva sección: crear `help-content/<seccion>.ts` y renderizar
`<AdminHelpButton content={miSeccionHelpContent} />` junto al `<h1>` de la página.

---

## 17. Roles de usuario

```
CUSTOMER (por defecto)            ADMIN
──────────────────────            ──────────────────────
✓ Ver catálogo                    ✓ Todo lo de CUSTOMER
✓ Ver detalle de producto         ✓ Panel /admin
✓ Agregar al carrito              ✓ CRUD de productos
✓ Hacer checkout                  ✓ Gestionar pedidos
✓ Ver confirmación de pedido      ✓ Actualizar stock
                                  ✓ Importar CSV
                                  ✓ Toggle Mercado Pago
```

### Asignar rol ADMIN

```bash
# Opción 1: Prisma Studio (recomendado)
pnpm run db:studio
# Tabla User → campo role → cambiar a "ADMIN"

# Opción 2: SQL directo
psql $DATABASE_URL -c "UPDATE \"User\" SET role = 'ADMIN' WHERE email = 'nuevo@admin.co';"
```

### Triple capa de protección admin

```
1. proxy.ts          ← nivel de ruta (antes de renderizar la página)
2. admin/layout.tsx  ← nivel de servidor (al renderizar el layout)
3. NestJS @Roles()   ← nivel de API (antes de cualquier operación en BD)
```

---

## 18. Manejo de precios (centavos COP)

Todos los precios se almacenan en **centavos enteros** para evitar errores de punto flotante.

```
Precio visible:   $85.000 COP  →  BD: 8.500.000
Precio visible: $1.580.000 COP  →  BD: 158.000.000
```

```typescript
// Mostrar al usuario
new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0
}).format(cents / 100)   // 8500000 → "$85.000"

// Guardar desde formulario admin
Math.round(parseFloat(inputValue) * 100)   // "85000" → 8500000
```

> Los procesadores de pago (Wompi, Mercado Pago) también usan la unidad mínima de la
> moneda en sus APIs (`amount_in_cents`), lo que hace que esta convención sea natural.

---

## 19. Detalles técnicos: Wompi

### Firma de integridad

```
SHA256( reference + amountInCents + "COP" + WOMPI_INTEGRITY_SECRET )
```

La firma la calcula el servidor (NestJS) y **nunca expone el secret al cliente**.
Sin esta firma, un usuario podría manipular el monto en la URL de pago.

### Validación de webhook

```
SHA256( properties_joined + timestamp + WOMPI_EVENTS_SECRET )
```

Si la firma del header no coincide → `401 Unauthorized`. Previene que terceros
falsifiquen eventos de pago hacia el servidor.

### Idempotencia

```typescript
if (order.status !== 'PENDING') return ok(undefined)  // ya procesado
```

Wompi puede reenviar el mismo webhook múltiples veces. El use case `ConfirmPayment`
es completamente idempotente. Adicionalmente, `PrismaOrderRepository.transitionFromPending()`
usa una transacción atómica con `updateMany({ where: { id, status: 'PENDING' } })` —
si `count === 0` indica que otro proceso ya lo procesó.

### Reconciliación activa

Si el webhook nunca llega, `WompiReconciliationService` consulta activamente el estado
de la transacción cada hora. Ver [sección 10](#10-servicios-de-background-colas-y-reconciliación).

---

## 20. Detalles técnicos: Mercado Pago

| Aspecto | Wompi | Mercado Pago |
|---|---|---|
| Experiencia | URL directa (mismo efecto que widget) | Redirect completo a MP |
| Validación webhook | SHA256 events secret | HMAC-SHA256 (header `x-signature`) |
| Estado en webhook | Incluido en el evento | Requiere consultar la API de MP |
| Activación | Siempre disponible | Toggle en admin → Configuración |
| Habilitación | `WOMPI_ENV=sandbox/production` | `Settings.MERCADOPAGO_ENABLED=true` |

### Mapeo de estados MP → dominio

| Mercado Pago | Estado en dominio |
|---|---|
| `approved` / `authorized` | `APPROVED` |
| `pending` / `in_process` / `in_mediation` | `PENDING` |
| `rejected` | `DECLINED` |
| `cancelled` / `refunded` / `charged_back` | `VOIDED` |
| cualquier otro | `ERROR` |

---

## 21. Preguntas frecuentes

**¿Por qué hay dos apps separadas (Next.js + NestJS)?**
> Clean Architecture con separación real de capas. Next.js maneja SSR y la sesión del
> browser. NestJS maneja la lógica de negocio, autenticación JWT y webhooks. Ambas
> comparten el dominio y la base de datos sin duplicar código.

**¿Por qué los Server Components acceden directo a Prisma en lugar de llamar al API?**
> En un monorepo donde ambas apps comparten la misma BD, el SSR puede ir directo a Prisma
> sin overhead HTTP. Las operaciones que necesitan lógica de negocio (checkout, pagos,
> admin) sí pasan por NestJS.

**¿Por qué `proxy.ts` en vez de `middleware.ts`?**
> En Next.js 16 el archivo fue renombrado. Corre en Node.js runtime (no Edge), lo que
> permite usar NextAuth con sesiones JWT sin restricciones del Edge Runtime.

**¿Por qué los precios en centavos si en Colombia no hay centavos?**
> Evita errores de punto flotante en JavaScript. Los procesadores de pago (Wompi, Stripe,
> Mercado Pago) también usan la unidad mínima de la moneda.

**¿Por qué JWT en vez de database sessions con NextAuth?**
> El proveedor `credentials` de NextAuth requiere JWT cuando se combina con PrismaAdapter.
> Con database sessions, NextAuth falla al insertar en la tabla `Session` al hacer
> `signIn('credentials', ...)`.

**¿Cómo probar webhooks localmente?**

```bash
ngrok http 3001
# URL generada → panel Wompi sandbox → Webhook URL:
# https://abc123.ngrok.io/payments/wompi/webhook
```

**¿Cómo activar Mercado Pago?**
> Panel `/admin/configuracion` → activar el toggle. Esto guarda `MERCADOPAGO_ENABLED=true`
> en la tabla `Settings`. Para desactivarlo, apagar el toggle o ejecutar:
>
> ```bash
> psql $DATABASE_URL -c "UPDATE \"Settings\" SET value = 'false' WHERE key = 'MERCADOPAGO_ENABLED';"
> ```

**¿Qué pasa si el despacho a Vendelo falla?**
> El pedido queda en la tabla `VendeloOrderQueue` con `status=PENDING` y se reintenta
> automáticamente hasta 3 veces con backoff exponencial. Si los 3 intentos fallan,
> el registro queda en `status=FAILED` para revisión manual en Prisma Studio.

**¿Cómo forzar la reconciliación de un pago Wompi pendiente?**
> La reconciliación automática corre cada hora. Para forzarla manualmente:
>
> ```bash
> # Llamar al endpoint interno (requiere JWT admin)
> curl -X POST http://localhost:3001/admin/payments/reconcile \
>   -H "Authorization: Bearer <token>"
> ```

---

## 22. Optimización de conversión (CRO)

Conjunto de mejoras orientadas a aumentar la conversión y reducir la fricción de compra.
Se implementan por fases; cada fase es independiente salvo la 5 (depende de la 4).

> **Marco legal (Ley 1480 de 2011 — Estatuto del Consumidor / SIC):** toda la prueba social y
> el precio de referencia se construyen **solo con datos reales**. El precio tachado debe ser un
> precio efectivamente cobrado (respaldo en `ProductPriceHistory`), el contador de ventas sale de
> pedidos confirmados y las reseñas solo pueden escribirlas compradores verificados.

### 22.1 Precio ancla (`compareAtPrice`)

| Campo | Tipo | Regla |
|---|---|---|
| `Product.compareAtPrice` | `Int?` (centavos) | `NULL` = sin ancla. `CHECK (compareAtPrice IS NULL OR compareAtPrice > price)` |
| `ProductPriceHistory` | tabla | una fila por cada cambio de `price`/`compareAtPrice` (`source`: `ADMIN_CREATE` · `ADMIN_UPDATE` · `ERP_SYNC`) |
| `OrderItem.compareAtPriceAtPurchase` | `Int?` | snapshot para mostrar "Ahorraste $X" en el pedido |

- **Dominio:** `validateProductPricing()` y `getDiscountPercent()` en `entities/Product.ts`.
- **Sync Optimun:** si el ERP sube el precio a un valor ≥ `compareAtPrice`, `SyncStock` limpia el
  ancla (`compareAtPrice = null`) en la misma actualización — el `CHECK` nunca rompe la sincronización.
- **UI:** componente `PriceTag` (precio tachado sutil + precio real grande en negrita + badge `-X%` en el azul de la marca, `sky-500`)
  en tarjeta de catálogo, PDP, carrito y checkout. El badge superpuesto en la imagen de `ProductCard` usa el mismo `sky-500`. El JSON-LD `Offer` publica solo `price`.
- **Cupones:** el descuento siempre se calcula sobre `price`, nunca sobre `compareAtPrice`.

### 22.2 Hero Banner visual (mobile-first)

`HeroBanner` pierde `title`, `description` e `imageUrl` y gana:

| Campo | Uso |
|---|---|
| `desktopImageUrl` / `desktopImagePublicId` | imagen horizontal (≈ 21:9) — viewport ≥ 768 px |
| `mobileImageUrl` / `mobileImagePublicId` | imagen vertical (≈ 4:5) — viewport < 768 px |
| `altText` | texto alternativo obligatorio (accesibilidad/SEO); no se muestra en pantalla |
| `ctaLabel` | texto del botón (default "Comprar ahora") |
| `ctaUrl` | **obligatorio** — destino del botón |

El carrusel usa `<picture>` con `getImageProps()` de Next (art direction) y ya no muestra texto
superpuesto ni el botón "Explorar todo" (`/catalogo?showAll=true`). La migración copia la imagen
existente a ambos campos; el admin debe subir luego la versión vertical. **Deploy:** la migración
elimina columnas usadas por la versión anterior — desplegar web y API junto con `migrate deploy`.

### 22.3 Prueba social en la PDP

| Elemento | Fuente | Se muestra cuando |
|---|---|---|
| "+X personas han comprado o recomiendan este producto" | `Product.storeRecommendations` (clientes de la tienda física, lo ingresa el admin en el formulario de producto) + `Product.soldCount` (ventas online: se incrementa al confirmar el pago; COD al crear) | `total ≥ SOCIAL_PROOF_MIN_SOLD` (Settings, default 5) |
| "¡Solo quedan X unidades en stock!" | `Product.stock` | `0 < stock < LOW_STOCK_URGENCY_THRESHOLD` (default 5) |
| Línea de tiempo **Pedido → Enviado → Entregado** — bajo los botones de compra (carrito y Addi) | `estimateDeliveryWindow()` (dominio) — días hábiles, festivos colombianos (Ley Emiliani) y hora de corte | siempre que haya stock. Settings: `SHIPPING_ETA_MIN_DAYS` (2), `SHIPPING_ETA_MAX_DAYS` (5), `SHIPPING_CUTOFF_HOUR` (14) |
| Estrellas + "X% de clientes recomiendan este producto" | `ProductReview` aprobadas | `reseñas ≥ REVIEWS_MIN_COUNT` (default 3) |

`soldCount` se decrementa si el envío termina `RETURNED`/`CANCELLED` (mismo punto donde se repone stock).
La migración inicializa `soldCount` con las unidades de pedidos `PAID`/`SHIPPED`/`DELIVERED`.

Todos los umbrales se editan en `/admin/configuracion` (`PUT /admin/settings/cro`, tag de caché `settings`).
La fecha de entrega se calcula **en el cliente** (`DeliveryEstimate` con `useSyncExternalStore`): la PDP es ISR
y una fecha calculada en el servidor podría servirse horas después.

**Línea de tiempo de entrega** (`DeliveryEstimate.tsx`) — tres hitos con icono, etiqueta y fecha,
unidos por conectores punteados que se completan de color en bucle:

| Hito | Fecha que muestra | Campo de `estimateDeliveryWindow()` |
|---|---|---|
| Pedido | "Hoy" | — |
| Enviado | despacho … despacho + 1 hábil (un pedido del sábado despacha el lunes: "máximo dos días") | `dispatchDate` … `dispatchTo` |
| Entregado | despacho + `minDays` … + `maxDays` hábiles | `from` … `to` |

Las líneas animadas son CSS puro (`@keyframes deliveryTrackFill` + clases `.delivery-track*` en
`globals.css`): una capa punteada gris de fondo y otra en `sky-500` recortada con `clip-path`, que
solo anima composite (sin layout). La segunda línea lleva 0.8 s de retraso para leerse como progreso.
Con `prefers-reduced-motion: reduce` la animación se apaga y las líneas quedan fijas.
Mientras no hay fechas (SSR + primer render) se pinta la misma estructura con placeholders, así la
hidratación no mueve el layout.

### 22.4 Guest checkout (compra sin cuenta)

- `Order.userId` pasa a **opcional** (FK `ON DELETE SET NULL`). Nuevos campos:
  `contactEmail` (destino de **todos** los correos del pedido, invitado o registrado) y
  `buyerIdKey` (documento normalizado con `normalizeBuyerIdKey`: `CC:1000123456`, `NIT:900123456`
  sin dígito de verificación, `CE:E12345AB`). El teléfono sigue en `shippingAddress.phone`.
- `/checkout` deja de exigir sesión (`proxy.ts` solo protege `/admin`). `POST /orders` y
  `POST /coupons/validate` usan `@OptionalAuth()`: sin header `Authorization` la request es de un
  invitado; con header, el JWT se valida normalmente (un token vencido da 401, no degrada a invitado).
- **Acceso al pedido sin sesión:** token determinista
  `HMAC-SHA256(INTERNAL_API_SECRET, "order-access:" + orderId)` (`apps/api/src/shared/order-access-token.ts`
  y su gemelo `apps/web/src/lib/order-access-token.ts`). No se guarda en BD: la cola de correos
  regenera el enlace `/checkout/confirmacion?orderId=…&token=…` cuando quiera. Lo aceptan la página de
  confirmación, el poller de estado y `/api/orders/[id]/comprobante`.
- Los webhooks de Wompi/Mercado Pago y `VendeloOrderQueueService` usan `order.contactEmail` en vez de
  buscar el email del usuario.
- El carrito de invitado vive en `localStorage["electro-motos-cart-guest"]`; `<GuestCartMerger />`
  lo fusiona con el carrito del usuario al iniciar sesión.
- Pendiente (no implementado): vincular automáticamente los pedidos de invitado a una cuenta creada
  después con el mismo email.

### 22.5 Reglas de cupones con invitados

`Coupon.allowGuest` (default `false`) — por defecto todo cupón exige cuenta.

| Restricción | Con cuenta | Invitado |
|---|---|---|
| `NONE` (sin límite por cliente) | ✅ | ✅ solo si `allowGuest` |
| `ONCE_PER_CUSTOMER` | ✅ — no usado por su `userId` **ni** por su documento | ✅ solo si `allowGuest` — no usado por su documento |
| `FIRST_PURCHASE` | ✅ — sin pedidos confirmados por `userId` ni por documento | ❌ siempre exige cuenta |

Invariante: `restriction = FIRST_PURCHASE ⇒ allowGuest = false` (validado en API).

**`CouponRedemption`** registra cada uso, en la misma transacción que el pedido:
`RESERVED` al crear el pedido (COD nace `CONFIRMED`) → `CONFIRMED` cuando el webhook aprueba el pago →
`RELEASED` si el pedido se cancela (webhook rechazado, cleanup de pedidos expirados o admin).

Concurrencia: la columna `activeUniqueKey String? @unique` vale `"couponId:buyerIdKey"` mientras el uso
está activo en cupones con restricción por cliente, y `null` en cupones `NONE` o al liberarse (Postgres
admite múltiples `NULL`). Dos pedidos simultáneos con el mismo cupón y documento chocan en el `@unique`
y el repositorio lo traduce a `AppError('VALIDATION_ERROR', 'Ya utilizaste este cupón')`. Se eligió en
lugar de un índice único parcial porque Prisma no los representa y `migrate dev` los detectaría como drift.
La migración crea un uso por cada pedido histórico con cupón.

El admin activa "Permitir sin cuenta (invitados)" en `/admin/cupones`; el checkbox se deshabilita para
"Solo primera compra".

### 22.6 Reseñas verificadas

> **Reemplazado (2026-12-04):** este sistema se eliminó. Ver §35.4 (reseñas abiertas). Se conserva como historial.

`ProductReview` (`rating` 1–5 con `CHECK`, `recommends`, `comment?`, `authorName`, `status`
`PENDING | APPROVED | REJECTED`), única por `OrderItem` y solo para pedidos `DELIVERED` →
solo compradores reales. El nombre público se deriva del destinatario ("Carlos P.").

- **Solicitud por correo:** `ReviewRequestService` (cada hora) busca pedidos `DELIVERED` sin
  `Order.reviewRequestedAt`, creados hace ≥ `REVIEW_REQUEST_MIN_DAYS` (default 7) y ≤ 60 días, marca
  el pedido con un `updateMany` condicionado (idempotente entre instancias) y encola en `EmailQueue`
  con `kind = REVIEW_REQUEST` — hereda los reintentos de la cola. La migración marca como ya
  solicitados los pedidos entregados de hace más de 30 días.
- **Enlace:** `/resena/[orderItemId]?token=…` con `HMAC(INTERNAL_API_SECRET, "review:" + orderItemId)`
  — prefijo distinto al del pedido, un token no sirve para el otro. Funciona para invitados.
- **Moderación:** `/admin/resenas`; aprobar/rechazar invalida el tag `products`.
- **PDP:** estrellas + "X % de clientes recomiendan este producto" junto al título y sección
  `#resenas` con las 6 más recientes, solo si hay ≥ `REVIEWS_MIN_COUNT` aprobadas. JSON-LD
  `Product` con `AggregateRating` bajo la misma condición.

### 22.7 Despliegue

Migraciones (en orden): `20260916000000_product_compare_at_price`, `…0100_hero_banner_visual`,
`…0200_product_sold_count`, `…0300_guest_checkout_coupons`, `…0400_product_reviews`.

- La migración del Hero **elimina** `title`/`description`/`imageUrl`: aplicar `migrate deploy` y
  desplegar web y API juntas.
- `INTERNAL_API_SECRET` ya era obligatoria; ahora además firma los enlaces de pedido y de reseña —
  rotarla invalida los enlaces enviados por correo.
- Nueva variable opcional de la API: `REVIEW_REQUEST_MIN_DAYS` (default 7).

### 22.8 Iconografía de la tienda

La tienda (`app/(store)`, `app/auth`, `app/not-found.tsx` y `components/{store,checkout,nav,ui}`) no usa
emojis: todos los iconos salen de `lucide-react`.

- **Color:** `sky-500` por defecto. Solo los estados de éxito (`green-600`: pagado, verificado, envío
  gratis alcanzado) y de error o advertencia (`red-600` / `amber-500`) usan color semántico.
- **Estrellas:** `Star` de lucide con relleno `amber-400` (vacías en `gray-200`).
- **Pantallas oscuras** (`/auth/*`): mismos criterios con los tonos claros (`sky-400`, `green-400`, `red-400`).
- **Componentes compartidos:** `EmptyState` recibe `icon: LucideIcon` (círculo `sky-50` + icono `sky-500`);
  `ImagePlaceholder` (`Package` gris) cubre las miniaturas sin foto. Los iconos de categoría viven en
  `CategoryGrid`; `/catalogo` no muestra icono junto al nombre de la categoría.
- **Moto:** `Motorbike` (no `Bike`, que es una bicicleta).
- **Fuera del alcance:** el panel admin (tema oscuro propio) y las plantillas de correo HTML.

---

## 23. Imágenes de OpenGraph por categoría

Al compartir un enlace del catálogo (`/catalogo?category=<slug>`), la vista previa (WhatsApp,
Facebook, X, etc.) muestra la imagen de esa categoría o subcategoría.

- **Fuente de verdad:** `apps/web/src/lib/opengraph.ts` → `CATEGORY_OG_IMAGES` (slug → archivo en
  `apps/web/public/assets/opengraph/`). El mapa es explícito porque varios archivos no se llaman
  igual que su slug (ej. `repuestos` → `respuestos.jpg`, `exploradores` → `exploradoras.jpg`).
- **Fallback:** cualquier categoría o subcategoría sin entrada en el mapa, la búsqueda, el catálogo
  general y el resto del sitio usan `op-image.jpg`. Una subcategoría sin imagen **no** hereda la del padre.
- **Por qué no hay `app/opengraph-image.png`:** en Next.js la metadata por archivo tiene prioridad sobre
  `generateMetadata`, así que ese archivo tapaba las imágenes dinámicas. La imagen global se declara
  en `openGraph.images` del layout raíz.
- `openGraph` de una página **reemplaza** el del layout (no se fusiona): usar siempre
  `buildOpenGraph()` para conservar `type`, `locale` y `siteName`.
- Las URLs son absolutas vía `metadataBase` (`NEXT_PUBLIC_SITE_URL`), requisito de los scrapers.

**Agregar la imagen de una categoría:** subir el archivo a `public/assets/opengraph/` y añadir la
entrada `slug → archivo` en `CATEGORY_OG_IMAGES`. Todas las imágenes de categoría deben ser **JPEG de
1280 × 560 px** (el tamaño se declara una sola vez en `CATEGORY_OG_SIZE`). La global `op-image.jpg` es JPEG de 1200 × 630 (tamaño recomendado por las redes).

---

## 24. Buscador del catálogo

El buscador (barra del Navbar, overlay móvil, `/catalogo?search=`, sugerencias y filtro del admin)
usa **un único motor** en memoria, sin dependencias externas ni cambios de esquema.

```
Consulta ──► normalizar ──► tokens ──► índice en memoria ──► ranking ──► paginación ──► Prisma (por id)
              (tildes,       (ns200 →   (productos activos,    (nombre >
              mayúsculas,     ns 200)    cache 5 min, tags      SKU > cat.)
              símbolos)                  products+categories)
```

- **Lógica pura** (testeable): `packages/domain/src/search/` — `normalizeText`, `tokenize`, `stem`,
  `buildSearchDoc`, `searchDocs`. Sin Prisma ni Next.
- **Índice**: `apps/web/src/lib/search-index.ts` — carga producto + categoría + categoría padre +
  compatibilidad de motos, y lo cachea con `unstable_cache` (tags `products` y `categories`).
  El admin (`includeInactive`) lo reconstruye sin caché para ver cambios al instante.
- **Qué se indexa**: nombre, SKU, categoría y subcategoría, marca/modelo de moto compatible
  (hace de "etiquetas": no existe campo `tags`) y descripción (peso bajo, sin fuzzy).
- **Reglas**: ignora tildes/mayúsculas/símbolos; separa letras de números (`ns200` = `ns 200`,
  `10w40` = `10w-40`); singular/plural (`ramales` = `ramal`); typos de 1–2 letras en palabras de
  4+ letras (nunca en números: `200` ≠ `250`); prefijo mientras se escribe; todas las palabras
  deben coincidir (AND) en algún campo.
- **UX**: cada búsqueda nueva desde el buscador navega a `/catalogo?search=<texto>` **sin** conservar
  categoría, precio ni stock de la búsqueda anterior. El drawer de filtros sí refina la búsqueda actual.
- Ya no existe el mapa `CATEGORY_KEYWORDS` (slugs de categoría fijos en código): las categorías
  nuevas se vuelven buscables solas porque su nombre entra al índice.

---

## 25. Pop-up promocional y swipe del Hero

### 25.1 Pop-up promocional (modal de la home)

Modal superpuesto que aparece al entrar a la home. Se administra en `/admin/promocion` y reutiliza la
arquitectura del Hero Banner (dos imágenes + destino + texto alternativo).

**Datos — `PromoModal` (fila única, `id = "default"`):**

| Campo | Uso |
|---|---|
| `isActive` | Switch de activación. `false` = no se muestra nada en la home |
| `desktopImageUrl` / `desktopImagePublicId` | Imagen horizontal (sugerido 1200 × 800 px), viewport ≥ 768 px |
| `mobileImageUrl` / `mobileImagePublicId` | Imagen vertical (sugerido 900 × 1200 px), viewport < 768 px |
| `altText` | Texto alternativo (accesibilidad y SEO) |
| `ctaUrl` | Destino al hacer clic: categoría, subcategoría, producto o URL libre |
| `updatedAt` | Versión del modal: al cambiarlo, vuelve a mostrarse a quien ya lo había cerrado |

Una sola fila: el admin edita la promoción vigente en lugar de acumular registros. Las imágenes viven en
Cloudinary (`h2r-online-store/promo-modal`); al reemplazar una variante se borra la anterior del CDN salvo que
la otra variante siga usándola.

**Frontend (`PromoModal.tsx`, client component):**

- Overlay centrado con fondo atenuado; la imagen completa es un enlace al destino.
- Cierre con la X, clic en el fondo o tecla `Esc`. Al abrir se bloquea el scroll del body y el foco pasa al
  botón de cerrar; al cerrar, el foco vuelve al elemento anterior.
- `<picture>` + `getImageProps()` (art direction): imagen vertical en móvil y horizontal en escritorio.
- **Frecuencia:** `localStorage["promo-modal-seen"]` guarda la versión (`updatedAt`) y la fecha en que se cerró.
  No se vuelve a mostrar hasta que pasen 24 h o el admin publique una promoción distinta. Si `localStorage`
  falla (modo privado), el modal simplemente se muestra.

**Destino del enlace:** el admin elige tipo (catálogo, categoría/subcategoría, producto o enlace libre) y el
formulario arma el `ctaUrl` (`/catalogo?category=<slug>`, `/producto/<slug>`, etc.), igual que en los banners.

**Caché:** `getCachedPromoModal()` con tag `promo`; guardar en el admin invalida ese tag.

### 25.2 Swipe táctil en el carrusel del Hero

El carrusel soporta gestos en móvil con eventos táctiles nativos (sin librerías): un desplazamiento
horizontal de más de 50 px cambia de slide, y los verticales se ignoran para no bloquear el scroll de la
página. El autoplay se pausa mientras el dedo está sobre el carrusel y los puntos de paginación siguen
sincronizados.

---

## 26. Proyecto SEO / GEO / CRO

Trabajo por fases para llevar la tienda a rankear en Google Colombia, ser citada por asistentes de IA y
convertir mejor. Toda la documentación vive en `docs/seo/`:

| Archivo | Qué contiene |
|---------|--------------|
| `AGENT-BRIEF.md` | Prompt maestro: rol, contexto de negocio, reglas no negociables y las 8 fases |
| `ROADMAP.md` | Estado de cada fase — se actualiza al cerrar cada una |
| `00-auditoria.md` | **Fase 0**: auditoría medida del sitio en producción (rutas, metadatos, indexación, JSON-LD, Lighthouse móvil, crawlers de IA, modelo de datos y conversión) |
| `HUMAN_TASKS.md` | Todo lo que el agente no puede hacer: decisiones de negocio, datos verificados y accesos externos |

**Reglas del proyecto** (detalle en el brief): nunca inventar compatibilidades, referencias OEM, precios,
stock, reseñas ni tiempos de envío — lo que falte se marca `TODO(humano)` y se registra en `HUMAN_TASKS.md`;
migraciones de Prisma siempre aditivas y reversibles; sin patrones oscuros de conversión; y aprobación
explícita antes de cambiar URLs ya indexadas.

### 26.1 Estado — Fase 0 terminada (2026-09-22)

Auditoría de solo lectura, sin cambios en el código de la aplicación. Los hallazgos que mandan la
priorización:

1. `/catalogo` pesa **31,8 MB**: `/assets/video-hero-catalog.mp4` son 30 MB (94 % del total) y además es el
   elemento LCP, que llega a 6,8 s en móvil.
2. **No existe ni un solo `canonical`** en el sitio y ningún filtro del catálogo (`?page`, `?search`,
   `?minPrice`, `?maxPrice`, `?inStock`, `?showAll`) lleva `noindex`.
3. **`robots.txt` devuelve 404** — no hay `robots.ts` en el repo.
4. **No hay sistema de compatibilidad por modelo de moto**: `MotorcycleCompatibility` está sin uso y lo único
   vivo es `ProductCompatibilityItem`, texto libre que escribe el admin.
5. El único JSON-LD del sitio es `Product` en la PDP: faltan `Organization`, `WebSite`, `BreadcrumbList`,
   `ItemList` y `FAQPage` (este último con el FAQ que ya es visible en la home).

Lo que ya está bien y no se toca: ningún crawler de IA bloqueado (verificado con `curl` para GPTBot,
OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Bingbot y Googlebot), HTML completo con precio y stock
sin ejecutar JavaScript, TTFB de 70-80 ms, CLS en 0, cero bloqueo por scripts de terceros, `noindex` correcto
en todo el área transaccional y prueba social de producto basada en datos reales (`soldCount` y reseñas
verificadas por compra).

Lighthouse móvil (2026-09-22, producción):

| Plantilla | Rendimiento | SEO | LCP | CLS | TBT | Peso |
|-----------|-------------|-----|-----|-----|-----|------|
| Home | 80 | 91 | 4,3 s | 0 | 160 ms | 888 KB |
| Catálogo | 72 | 100 | 6,8 s | 0 | 100 ms | 31.803 KB |
| Producto | 88 | 100 | 3,4 s | 0 | 30 ms | 487 KB |

**Pendiente de decisión del negocio:** `components/store/SocialProof.tsx` muestra en la home cuatro
testimonios con nombre propio etiquetados "Cliente verificado" y las cifras "500+ clientes satisfechos",
"1.200+ repuestos vendidos" y "98% recomendación", todo escrito a mano en el código. Si no corresponden a
clientes y pedidos reales hay que alimentarlos desde `ProductReview` o retirarlos (tarea H-01).

La Fase 1 (base técnica de SEO) no arranca hasta que se apruebe la auditoría.

### 26.2 Fase 1 — Base técnica de SEO (2026-09-22)

Detalle completo en `docs/seo/01-resultados.md`. Sin migraciones de base de datos.

**Nuevas rutas generadas:**

| Ruta | Qué sirve |
|------|-----------|
| `/robots.txt` | `app/robots.ts` — antes devolvía 404 |
| `/sitemap.xml` | Índice de sitemaps (antes era una lista de 128 URLs) |
| `/sitemap-paginas.xml` | Home, catálogo, contacto y las 4 legales (7 URLs) |
| `/sitemap-categorias.xml` | Una URL por categoría con productos (25 URLs) |
| `/sitemap-productos.xml` | Productos activos, con y sin stock (132 URLs) |

**`lib/seo.ts` — fuente única de verdad del SEO técnico.** Define el host canónico
(`https://www.tiendah2r.com`, sin barra final), `canonical()` (emite `<link rel="canonical">` + `hreflang`
`es-CO` y `x-default`) y `catalogSeo()`, que decide qué URL del catálogo entra al índice:

| URL | Indexación |
|-----|------------|
| `/catalogo` y `/catalogo?category=<slug>` (con su paginación) | indexable, canonical a sí misma |
| `?search=` | `noindex, follow` — texto libre, espacio de rastreo infinito |
| `?minPrice=` `?maxPrice=` `?inStock=` `?showAll=` y cualquier combinación | `noindex, follow`, canonical a la versión limpia |
| categoría sin productos o slug inexistente | `noindex, follow` |

Los filtros **no** se bloquean en `robots.txt` a propósito: para que un buscador vea el `noindex` tiene que
poder rastrear la página. Sí se bloquea `?search=`.

**IndexNow** (`apps/api/src/infrastructure/services/IndexNowService.ts`): avisa a Bing, Yandex, Seznam y
Naver cuando se crea o edita un producto o cambia su stock. Cola en memoria con *debounce* de 30 s (o lote
de 100), así que guardar 30 productos seguidos manda una sola petición. Sin `INDEXNOW_KEY` queda
desactivado sin error. La clave se publica en `apps/web/public/<clave>.txt` y se inyecta en Cloud Run desde
el workflow de CI. Google no participa del protocolo: para Google vale el sitemap.

**Rendimiento.** El hero de `/catalogo` cargaba un MP4 de 87,8 MB (unos 30 MB transferidos) con
`autoplay preload="auto"`, y era el elemento LCP: 6,8 s y 31,8 MB de página en móvil. Ahora:

- El vídeo se recomprimió a 720p sin pista de audio (siempre estuvo `muted`): **87,8 MB → 3,7 MB**.
- El elemento LCP pasa a ser un póster WebP de 12 KB que se pinta de inmediato.
- `CatalogHeroVideo` (client) monta el vídeo **solo** si la pantalla es ≥ 1024 px, no hay
  `prefers-reduced-motion`, el navegador no reporta `saveData` ni conexión 2G/3G, y el hilo principal está
  libre (`requestIdleCallback`). **En móvil el vídeo ya no se descarga.**
- Se quitaron 4 `<link rel="preload">` de imágenes muy por debajo del pliegue (destacados de la home y
  productos relacionados de la ficha) que competían con el elemento LCP real.
- Los 5 banners de categoría pasaron de JPG a WebP: 734 KB → 429 KB.

**Comprobación automática:** `pnpm seo:check [url]` (42 comprobaciones de robots, sitemaps, canonical,
idioma, reglas de indexación y acceso de los crawlers de IA) y `pnpm seo:lighthouse [url]` (presupuesto de
Core Web Vitals que falla si LCP > 2,5 s, CLS > 0,1, TBT > 300 ms o la página supera su techo de peso).
Ambos corren semanalmente y a demanda en `.github/workflows/seo.yml`.

**Bug corregido de paso:** la home devolvía HTTP 500 de forma intermitente porque
`getCachedFeaturedProducts()` seleccionaba productos con SQL crudo sin filtrar `deletedAt IS NULL` y luego
los resolvía con `findById()`, que sí los filtra — un producto de la papelera con stock devolvía `null` y
reventaba el `.map()`. Detectado al verificar esta fase.

### 26.3 Fase 2 — Sistema de compatibilidad por modelo de moto (2026-09-22)

Es el núcleo del proyecto: en repuestos de moto todo gira alrededor de "¿esto le sirve a mi moto?".
Detalle completo en `docs/seo/02-compatibilidad.md`.

**Migración `20260922000000_motorcycle_fitment_system`** — aditiva y reversible, ya aplicada. Crea
dos enums, cuatro tablas y cuatro columnas opcionales en `Product`; no borra ni modifica nada:

| Tabla | Qué guarda |
|-------|------------|
| `MotorcycleBrand` | Marca de moto: nombre, slug, orden en el selector |
| `MotorcycleModel` | Modelo: nombre, slug, `cc?`, `yearFrom?`, `yearTo?`, `aliases[]`, `intro?` |
| `Fitment` | Producto ↔ modelo, con posición, rango de años, notas, **fuente** y **verificación** |
| `OemReference` | Referencia original del fabricante, con forma normalizada para buscar |

`Product` gana `mpn`, `partBrand`, `partType` y `warrantyMonths`, las cuatro opcionales y **fuera de
todo DTO del admin**: ningún formulario existente cambia por tenerlas.

**La regla que gobierna el sistema:**

> Solo se publica un `Fitment` con `verified = true`.

Una compatibilidad equivocada genera una devolución y destruye la confianza. El dato sin verificar
existe en la base (cargado de un CSV, pendiente de revisión) pero no se muestra, no se cuenta y no
se indexa. La regla vive en `isPublishable()` (`packages/domain/src/entities/Motorcycle.ts`), no
repartida por la interfaz. En consecuencia: **un modelo sin compatibilidades verificadas responde
404 y no entra al sitemap** — nada de páginas por modelo que solo cambian el nombre.

**Rutas nuevas:**

| Ruta | Render |
|------|--------|
| `/repuestos/[marca]/[modelo]` | Hub del modelo: categorías con conteo real y productos. SSG + ISR 10 min |
| `/repuestos/[marca]/[modelo]/[categoria]` | Listado filtrado con `ItemList`. SSG + ISR 10 min |
| `/referencia/[oem]` | Búsqueda por número de parte original. Dinámica, `noindex, follow` |
| `/sitemap-modelos.xml` | Solo hubs y categorías publicables |

**Importación masiva:** `POST /admin/fitments/import` con un CSV
(`sku,marca_moto,modelo_moto,posicion,anio_desde,anio_hasta,fuente,notas,verificado`; plantilla en
`docs/seo/plantilla-compatibilidades.csv`). La validación es estricta a propósito: `fuente` es
obligatoria, los años tienen que ser coherentes, se detectan duplicados dentro del archivo y **no se
crean modelos que no existan** — una errata crearía un modelo duplicado compitiendo con el bueno.
Una fila que falla no aborta la importación: se aplica lo bueno y se informa del resto con su línea
y su motivo.

**Selector "¿Qué moto tienes?"** en el header (marca → modelo → año opcional), persistido en la
cookie `h2r-moto`. El badge de compatibilidad **no** lee la cookie en el servidor: la ficha de
producto es estática (`generateStaticParams` + ISR) y llamar a `cookies()` la habría vuelto dinámica.
El badge es un Client Component que lee la cookie al hidratar. No se pierde SEO — un crawler nunca
tiene moto seleccionada, y lo que sí necesita ver, la tabla "Compatible con", se renderiza en el
servidor. El badge distingue "✓ Compatible con tu NKD 125" de "No confirmado para tu NKD 125":
**no confirmado no es lo mismo que no sirve**, y el catálogo está en construcción.

**Buscador:** los `tags` del índice ahora incluyen las motos compatibles verificadas con sus alias,
así que "pastillas nkd" encuentra el producto aunque su nombre no diga NKD.

**Catálogo de motos:** `pnpm db:motos` carga 8 marcas y 32 modelos (idempotente, nunca borra). Los 10
modelos prioritarios salen del brief; los otros 22 los añadió el agente desde el mercado colombiano
y están pendientes de confirmar. El cilindraje solo se declara cuando aparece en el nombre del modelo
(NKD **125**, NMAX **155**); donde no, queda en `null` y la web no lo muestra.

**Estado:** el sistema está completo y verificado, pero hay **0 compatibilidades cargadas**. Mientras
siga así no se publica ningún hub. No es un fallo: el sistema no inventa compatibilidades. Cargar los
datos reales es la tarea H-02 de `docs/seo/HUMAN_TASKS.md`.

### 26.4 Fase 3 — Datos estructurados (2026-09-22)

Hace legible el negocio para Google y para los motores generativos. Detalle en
`docs/seo/03-datos-estructurados.md`. Sin migraciones.

**Todo el JSON-LD se construye en `apps/web/src/lib/structured-data.ts`** y se inserta con el
componente `<JsonLd>`, que aplica el escape de `<` (sin él, una descripción de producto que contenga
`</script>` cerraría la etiqueta antes de tiempo).

| Tipo | Dónde |
|------|-------|
| `Organization` (NIT, dirección, `contactPoint`, `sameAs`) | Layout raíz — todas las páginas |
| `WebSite` + `SearchAction` | Layout raíz |
| `Product` completo | Ficha de producto |
| `BreadcrumbList` | Ficha, categoría del catálogo y rutas de modelo |
| `ItemList` | Categoría del catálogo y modelo × categoría |
| `FAQPage` | Home |

**Las dos reglas del marcado:**

1. **Nada que no se pueda sostener.** Cada campo opcional sale de la base de datos, de `Settings` o
   de una página legal publicada; si el dato no existe, el campo **se omite**. Un
   `OfferShippingDetails` con tiempos inventados es peor que no tenerlo, porque Google lo contrasta
   con la realidad del envío. Por eso quedan fuera `shippingRate` (el flete se cotiza por ciudad, no
   hay tarifa plana — H-13), `returnFees` (H-15), `LocalBusiness` (H-10) y el `sameAs` de Mercado
   Libre, cuya URL del brief devuelve 404 (H-12). Instagram, Facebook y TikTok sí se marcan: se
   verificó uno por uno que responden 200.
2. **El marcado refleja lo visible.** Las migas emiten el `<nav>` y el `BreadcrumbList` del mismo
   array; el FAQ de la home se extrajo a `lib/faq.ts` y lo consumen el acordeón y el `FAQPage`; el
   `ItemList` lleva los productos de esa página y en su orden.

**Lo que desbloquea para GEO:** el `Product` declara `isAccessoryOrSparePartFor` con entidades
`Motorcycle` (marca, modelo, `vehicleModelDate` y cilindrada) construidas desde los fitments
**verificados** de la Fase 2. Sin eso, la compatibilidad solo existe como texto en una tabla; con
eso, un motor generativo puede responder "¿qué pastillas le sirven a una XR190L?" citando a H2R.

**Validación:** `pnpm seo:schema [url]` recorre home, ficha, categoría y hub de modelo, extrae todo
el JSON-LD y comprueba que sea parseable y que cada tipo traiga sus campos obligatorios, incluidos
los anidados (`offers.price`, `offers.availability`…). Corre en `.github/workflows/seo.yml` junto a
`seo:check` y `seo:lighthouse`.

### 26.5 Primera carga real de compatibilidades (2026-09-22)

**55 fitments verificados en 20 de 41 modelos**, confirmados por Santiago tras revisar dos borradores
generados a partir de datos reales del propio catálogo (nunca inventados): el nombre de cada producto
y las notas de compatibilidad que el negocio ya tenía escritas a mano en el acordeón de cada ficha.
Detalle completo, incluidos los 9 modelos y 2 marcas que se dieron de alta en el camino, en
`docs/seo/compatibilidades-importadas-2026-09-22.md`.

Verificado en producción: `/repuestos/yamaha/fz-2-0`, `/repuestos/suzuki/gixxer-150` y
`/repuestos/ktm/duke-200` ya responden 200. Quedan 21 modelos sin ninguna compatibilidad — se siguen
cargando con `docs/seo/plantilla-compatibilidades.csv` y `POST /admin/fitments/import`.

**De paso:** `.gitignore` bloqueaba en silencio los CSV de `docs/seo/` (regla `*.csv` pensada para los
exports de inventario de Optimun); corregido con la excepción `!docs/seo/*.csv`. Y se encontró que
importar compatibilidades hoy no invalida la caché de Next (`revalidateTag('fitments')`), así que el
selector de moto y el sitemap de modelos tardan hasta 1 hora en reflejar una carga nueva — se
autocorrige solo, y queda anotado como H-40 para cuando exista una pantalla de admin (H-37).

### 26.6 Fase 4 — Conversión (en curso, 2026-09-23)

Detalle en `docs/seo/04-conversion.md`. **Sin migraciones de base de datos** en esta primera entrega.

- **`SocialProof` (H-01, decidida): se alimenta solo de `ProductReview`.** `getCachedStoreReviews()` lee
  las reseñas `APPROVED` con comentario (las 8 más recientes, sin filtrar por estrellas) y el resumen de
  todas. Sin reseñas con comentario la sección **no se pinta** (nada de relleno). Las cifras (promedio,
  cantidad, % que recomienda) solo salen con ≥ `REVIEWS_MIN_COUNT` reseñas aprobadas. Se eliminaron los
  4 testimonios y las 4 cifras escritas a mano.
- **Umbral de envío gratis en `Settings`** (`FREE_SHIPPING_THRESHOLD`, centavos, default $500.000, 0 = no
  se promete). Editable en `/admin/configuracion` (en pesos). Alimenta el acordeón de la ficha, el
  estimador y el carrito, que ahora muestra `FreeShippingProgress` (barra de progreso). `/carrito` pasó
  a ser un Server Component delgado que lee el umbral y renderiza `CartView`. **Pendiente H-14:**
  confirmar que $500.000 sigue vigente; FAQ, footer, `TrustBadges` y las páginas legales aún lo llevan
  escrito a mano.
- **Ficha de producto:** `StickyBuyBar` (barra fija móvil, visible siempre que el bloque de compra no está en pantalla; ver §34),
  `ProductShippingEstimate` (cotizador real de Vendelo por ciudad, comparte la ciudad del carrito),
  `ConfirmCompatibilityButton` (WhatsApp con producto, SKU y moto seleccionada) y `ProductTrustBlock`
  (medios de pago, garantía, razón social y NIT desde la misma constante del JSON-LD). `ProductTrustBlock`
  vive en la columna izquierda, bajo los acordeones de envíos y cambios, con iconos `lucide-react` en `sky-500`
  (sin emojis). El antiguo `SecurePaymentBadge` ("PAGO SEGURO · Con Wompi…") se eliminó: repetía los medios de pago.

**Segunda entrega (2026-09-23):**

- **Garantía y umbral unificados:** "hasta 6 meses" y envío gratis desde $500.000 (H-14 y H-17 confirmadas). El umbral se lee de `Settings` en FAQ, footer, `TrustBadges`, ficha, carrito y páginas legales.
- **Reseñas con moto:** `ProductReview.installedModelId` + `installedCity` (migración `20260923000000_review_installed_motorcycle`, aditiva). `POST /reviews` acepta `installedModelId` opcional; el formulario de `/resena/[orderItemId]` ofrece el selector. Se muestra "Le sirvió a una Suzuki DR150 · Cali". No crea `Fitment`.
- **GA4:** variable `NEXT_PUBLIC_GA_ID` (opcional; sin ella no se carga nada). Solo tras aceptar el aviso de cookies. Ver `lib/analytics.ts`.
- **Páginas nuevas:** `/sobre-nosotros` y `/garantias`.

### 26.7 Venta cruzada (2026-09-24, rama `feat/cro-cross-selling-kits`)

Plan y decisiones en `docs/seo/plan-venta-cruzada.md`. Migración aditiva `20260924000000_product_cross_sell` (tabla `ProductCrossSell`, con CHECK contra autovínculo).

- **Admin:** en `/admin/productos/[id]`, sección "Venta cruzada": buscador de productos por nombre o SKU, hasta 4 sugerencias ordenables, motivo opcional (120 caracteres) y casilla "también sugerir en sentido inverso" por sugerencia. API: `GET|PUT /admin/products/:id/cross-sells` y `GET /admin/products/search`.
- **Público:** `CrossSellBlock` en la ficha (título de una lista de 10, elegido de forma determinista por producto) y `CartCrossSells` en `/carrito` (`GET /api/cross-sells?ids=…`). Solo se muestran productos activos, no borrados y con stock. Si el sugerido tiene compatibilidades verificadas y ninguna es de la moto elegida por el comprador, se oculta; sin compatibilidades cargadas se muestra. Sin sugerencias, no se pinta nada.
- **Medición:** `view_item_list`, `select_item` y `add_to_cart` con `item_list_name` `venta_cruzada_ficha` / `venta_cruzada_carrito`.

### 26.8 Kits de productos (2026-09-25, rama `feat/product-kits`)

Plan y decisiones en `docs/seo/plan-kits.md`. Migración aditiva `20260925000000_product_kits` (tablas `Kit` y `KitItem`).

- **Admin:** vista propia `/admin/kits` (no dentro del formulario de producto): lista con precio y disponibilidad en vivo, y `/admin/kits/[id]` para crear o editar — buscador de productos, cantidad por ítem (2 a 8), descuento en centavos fijos, modelo de moto opcional y precio final recalculado al momento. API: `GET/POST/PUT/DELETE /admin/kits`.
- **Público:** `KitCard`/`KitsSection` en el hub de modelo (si el kit está asociado), en `/kits` (índice indexable) y en `/kits/[slug]` (ficha propia con JSON-LD `Product`). `ProductKitMention` en la ficha de un producto que forma parte de un kit ("Este producto está en el Kit…"). Un kit se oculta si le falta stock a cualquiera de sus productos, o si alguno está inactivo o borrado.
- **Carrito:** "Agregar kit" agrega cada producto del kit como una línea normal, con la cantidad definida en el kit — el checkout, el pago y el stock no saben que existen los kits.
- **Precio y disponibilidad nunca se guardan:** se calculan en cada lectura a partir del precio y el stock reales de los productos, con las mismas funciones del dominio en el admin y en la tienda.
- **SEO:** `sitemap-kits.xml` (solo kits con disponibilidad), declarado en `robots.ts`.

### 26.9 Fase 5 (inicio) — revisores técnicos y guías de mantenimiento (2026-09-26, rama `feat/phase5-reviewers-maintenance`)

Migración aditiva `20260925120000_phase5_reviewers_maintenance` (tablas `TechnicalReviewer`, `MaintenanceGuide`, `MaintenanceItem`). Resuelve H-21 y H-20 dándole al administrador un panel en vez de pedirle los datos a mano.

- **Revisores (H-21) — `/admin/revisores`:** alta, edición y borrado de un revisor técnico con nombre, **foto** (sube a Cloudinary con el mismo patrón que los banners; al reemplazarla o borrar al revisor, la anterior se elimina del CDN), título, años de experiencia, trayectoria, certificaciones y un interruptor activo/inactivo. Se publica en `/autores/[slug]` (JSON-LD `Person`). Un revisor que todavía firma guías **no se puede eliminar** (se le pide reasignarlas o desactivarlo).
- **Intervalos (H-20) — `/admin/mantenimiento`:** lista de los 41 modelos con el estado de su guía (*Sin guía*, *Publicada*, *Oculta*) y editor por modelo: revisor, **fuente**, fecha de revisión, nota general y hasta 12 puntos de control, cada uno con intervalo en km, en meses o ambos, un detalle y, opcionalmente, **el repuesto exacto de H2R** enlazado. Los nombres sugeridos (aceite, bujía, kit de arrastre…) solo insertan el nombre: **nunca hay un intervalo por defecto**.
- **Regla de publicación:** guardar una guía la publica sola en `/guias/mantenimiento/[marca]/[modelo]`, pero solo si tiene al menos un punto de control **y** un revisor activo. La **fuente** y el **revisor** son obligatorios para guardar: es la forma en que el sistema hace cumplir "sin revisor técnico no se publica" y "los intervalos no se inventan".
- **Sin página genérica:** no existía ninguna página de mantenimiento genérica que ocultar. El comportamiento equivalente es que, sin guía guardada, la ruta responde 404 y el hub `/repuestos/[marca]/[modelo]` no muestra ningún enlace; con guía, aparece el enlace.
- **SEO:** `WebPage` con `reviewedBy` y `lastReviewed` (fecha de la revisión registrada, no la de hoy), apertura con respuesta directa armada solo con datos guardados, encabezados en forma de pregunta, tabla y `sitemap-guias.xml` (solo guías publicables y revisores activos con guías).

### 26.10 Cierre de las fases 4 y 5 (desde 2026-09-26, rama única `feat/seo-geo-cro`)

Desde esta entrega el bloque SEO-GEO-CRO se trabaja en **una sola rama** (`feat/seo-geo-cro`) en vez de una por sub-entrega, para no multiplicar despliegues de preview en Vercel. Plan aprobado el 2026-09-26: ver `docs/seo/ROADMAP.md`.

**A1 — Compatibilidades desde el panel (H-37, H-40).** Hasta ahora la única forma de cargar compatibilidades era subir un CSV a la API a mano, y cada carga tardaba hasta 1 h en verse (TTL de la caché).

- **`/admin/compatibilidades`:** tabla de los modelos de moto con cuántas compatibilidades verificadas y pendientes tiene cada uno (y enlace al hub si está publicado), formulario para dar de alta o editar un modelo (marca, nombre, cc, años, alias, introducción del hub) e **importador de CSV** con la plantilla descargable y el reporte de altas, actualizaciones y errores fila a fila.
- **Formulario de producto → "Compatibilidades y referencias OEM":** lista las compatibilidades del producto (verificadas y pendientes), permite agregar una (modelo, posición, años, notas, **fuente obligatoria**, casilla *verificada*), verificar o desverificar las pendientes y eliminar; y lo mismo con las referencias OEM.
- **Reglas:** las mismas que el CSV, en un solo sitio del dominio (`SaveFitment`): la fuente es obligatoria, los años deben ser coherentes y no se pueden crear modelos desde el formulario de producto. Verificar deja constancia de quién y cuándo.
- **Caché:** cada alta, edición, borrado o importación llama a `revalidateAdminCache(['fitments', 'products'])`, así que los hubs, el selector de moto y la tabla "Compatible con" se actualizan al momento (H-40).
- **API nueva:** `POST /admin/fitments` (alta o edición por producto + modelo + posición), `GET /admin/fitments/models/summary` y `DELETE /admin/fitments/oem/:id`.

**B1 — Infraestructura de artículos (Fase 5, ítem 1).** Las guías de mantenimiento cubren un solo formato (tabla de intervalos por modelo). Las comparativas, la guía de revisión técnico-mecánica y cualquier guía futura necesitan texto libre con autor, revisor y estados de publicación. Se decidió **base de datos + editor en el panel** (no archivos MDX), igual que revisores y guías: el negocio edita sin desplegar.

- **Modelo `Article`** (migración aditiva `20260926000000_phase5_content`, que también crea la tabla del Índice de Precios de B4): `slug`, `title`, `kind` (`GUIA` | `COMPARATIVA`), `directAnswer` (respuesta directa de apertura, **40 a 60 palabras**), `body` (Markdown restringido), `metaDescription?`, `sources[]`, `authorName`, `reviewerId?` → `TechnicalReviewer` (ON DELETE RESTRICT), `reviewedAt?`, `modelId?` → `MotorcycleModel` (para enlazar el hub), `status` (`DRAFT` → `IN_REVIEW` → `PUBLISHED`) y `publishedAt?`.
- **Regla de publicación (dominio, `articlePublishBlockers`):** pasar a *En revisión* exige respuesta directa de 40–60 palabras, cuerpo y al menos una fuente; **publicar** exige además un revisor técnico activo y la fecha de revisión. Si el revisor se desactiva, el artículo deja de publicarse solo. El slug `mantenimiento` está reservado.
- **Markdown restringido, sin HTML:** `##`/`###`, párrafos, listas, tablas, **negrita**, *cursiva*, `código` y enlaces (solo `https://` o rutas internas `/…`). Lo interpreta `parseArticleBody` (dominio, probado) y se pinta como elementos React: nunca `dangerouslySetInnerHTML`, así que un texto pegado no puede inyectar scripts.
- **Público:** `/guias/[slug]` (respuesta directa arriba, índice de encabezados, fuentes, revisor con enlace a `/autores/[slug]`, fecha de revisión visible, JSON-LD `WebPage` + `Article` con `reviewedBy`) y `/guias` (índice de artículos y guías de mantenimiento publicadas). Ambos entran en `sitemap-guias.xml`.
- **Panel:** `/admin/guias` (lista con estado) y editor con contador de palabras de la respuesta directa, vista previa del Markdown y la lista de lo que falta para publicar.

**B2 — Guías por modelo en formato citable (Fase 5, ítem 2).** La infraestructura de guías de mantenimiento ya existía (§26.9); faltaba que la apertura respondiera con datos y que la guía conectara con el resto del sitio.

- **Respuesta directa real:** la guía abre con "Según {fuente}, la {moto} necesita aceite de motor cada 3.000 km o 3 meses (lo que ocurra primero); bujía cada…", armada por `summarizeMaintenanceIntervals` (dominio) con los tres primeros puntos de control guardados. Sin puntos no hay frase: nunca un intervalo inventado.
- **"Última actualización"** visible junto a la fecha de revisión.
- **Enlazado guía ↔ hub ↔ kits ↔ artículos:** la guía enlaza el hub del modelo (si está publicado; si no, la búsqueda del catálogo), sus kits con precio y los artículos sobre ese modelo; el hub del modelo lista los artículos que tratan sobre él. Cada pieza es opcional y tolerante a fallos de lectura.


**B3 — Costo anual de mantenimiento por modelo (Fase 5, ítem 3).** Calculadora en cada guía de mantenimiento: el visitante escribe **cuántos kilómetros recorre al año** y ve cuántas veces le toca cada punto de control y cuánto le cuesta al año con los **precios de hoy en H2R**.

- La cuenta la hace `computeAnnualMaintenanceCost` (dominio, probada): veces al año = la mayor entre `km al año ÷ intervalo en km` y `12 ÷ intervalo en meses` ("lo que ocurra primero"), multiplicada por el precio actual del repuesto enlazado.
- **Nada se inventa:** no hay kilometraje por defecto (sin él solo cuentan los puntos que van por tiempo), los puntos sin repuesto enlazado (o con el repuesto inactivo) se listan aparte como "sin precio en H2R" y el total dice explícitamente que no incluye mano de obra.
- Se actualiza sola: lee el precio vivo del producto (caché de 10 min, invalidada al editar productos).

**B7 — Enlazado interno (Fase 5, ítem 8).** `pnpm seo:links [url]` rastrea el sitio desde el home como un buscador y lo cruza con los sitemaps: profundidad en clics, páginas huérfanas, enlaces rotos y URLs con pocos enlaces entrantes (detalle en `.seo/links-report.json`). Falla si una página comercial (producto, hub, kit, categoría) queda a más de 3 clics o huérfana, o si hay enlaces rotos; corre en el workflow semanal `seo.yml`.

- **Antes (producción, 2026-09-26):** 93 problemas — 24 subcategorías huérfanas (el filtro de subcategorías navega con JavaScript) y 69 páginas comerciales a 4–5 clics (los hubs de modelo solo se alcanzaban desde las fichas).
- **Arreglos:** enlaces reales de subcategoría en la vista de categoría; índice `/repuestos` (marcas → modelos con hub publicado); footer con "Repuestos por moto", "Kits", "Guías de mantenimiento" y "Contacto"; categorías padre en `sitemap-categorias.xml`; las migas de los hubs apuntan a `/repuestos`.
- **Después (build local):** 240 URLs, todas a 3 clics o menos, 0 huérfanas, 0 enlaces rotos.

**B4 — Índice de Precios de Repuestos de Moto (Fase 5, ítem 4).** Página de datos para prensa y citas de IA, generada desde el catálogo real.

- **Cortes inmutables:** cada corte es una fila de `PriceIndexSnapshot` (una por día, zona Bogotá) con el resultado completo en JSON y la versión de la metodología. Se genera desde **`/admin/indice-precios` → "Generar corte de hoy"** (sin terminal), queda como **borrador**, una persona revisa las cifras en el panel y lo **publica**. Un corte publicado no se puede regenerar (primero se despublica). La idea es un corte por semestre.
- **Metodología v1 (`computePriceIndex`, dominio, probada):** productos activos, sin borrar y con precio; por subcategoría: número de referencias, **mediana**, percentiles 25 y 75, mínimo y máximo (percentiles por interpolación lineal). Solo se publican las subcategorías con **5 o más referencias**; las demás se listan como "muestra insuficiente". Contra el corte publicado anterior se muestra la variación de la mediana (solo si ambos cortes usan la misma metodología y la categoría tiene muestra suficiente en los dos).
- **Pública:** `/indice-precios-repuestos-moto` con fecha de corte, tamaño de la muestra, metodología, gráfico de mediana y rango intercuartílico por categoría (SVG propio, un solo tono, con tooltip y tabla de datos) y JSON-LD `Dataset`. Responde 404 hasta que haya un corte publicado; entonces entra en `sitemap-guias.xml` y se enlaza desde `/guias`.
- Lo que el índice **no** dice: no es el precio del mercado colombiano sino el de H2R. La página lo declara en la metodología.

**A2 — Rendimiento de la ficha de producto (H-36, punto 4).** El render delay de 2,4 s no venía del JavaScript: el elemento LCP de la ficha era **el aviso de cookies**, porque la foto principal arrancaba con una animación de opacidad 0 y Chrome no la contaba. Ahora la foto se pinta sin animación la primera vez (`loading="eager"` + `fetchPriority="high"`, que reemplazan al `priority` deprecado en Next 16), el aviso de cookies aparece tras la primera interacción real y hay `preconnect` a Cloudinary. Resultado local: LCP = foto del producto, render delay de 2.304 ms a 141 ms.

**A3 — Embudo de GA4 verificado.** `apps/web/e2e/analytics.spec.ts` recorre ficha → carrito → checkout con el consentimiento aceptado y comprueba en `dataLayer` `view_item`, `add_to_cart`, `view_cart` y `begin_checkout`, que ningún evento lleve datos personales y que sin consentimiento no salga nada. Bloquea las peticiones a Google para no ensuciar la propiedad real. Correr con `pnpm --filter @h2r/web exec playwright test e2e/analytics.spec.ts --project=chromium`.

**B5 — Borradores de comparativas y guía técnico-mecánica (Fase 5, ítems 5 y 6).** Tres borradores en `docs/seo/borradores/` (revisión técnico-mecánica, original vs genérico, aceite para moto de trabajo) en el formato del editor, con respuesta directa de 40–60 palabras, tablas y enlaces a categorías reales. Todo dato normativo o técnico a confirmar va marcado `[VERIFICAR]`: se publican en `/admin/guias` solo tras la revisión del revisor técnico (H-56). La comparativa de marcas de pastillas por modelo espera a H-18.

**B4.1 — Marcas agrupadas en el Índice de Precios (H-55, opción C elegida el 2026-09-28).** En el catálogo, algunas subcategorías son marcas (Liquimoly y Castrol bajo Aceites; SKY, Kontrol y Dunlop bajo Llantas). El índice ya no las publica como si fueran tipos de repuesto: **las suma a su categoría padre**, así aparecen "Aceites" y "Llantas" como filas propias. El catálogo, su navegación y sus URLs no cambian. La lista de subcategorías de marca se guarda en `Settings` (`BRAND_CATEGORY_SLUGS`, sin migración) y se edita con la casilla **"Es una marca"** en `/admin/categorias`. Si el ajuste no existe, se usan esas cinco marcas.

### 26.11 Fases 6 (GEO) y 7 (Merchant Center) — desde 2026-09-28, misma rama `feat/seo-geo-cro`

Orden de trabajo: (1) datos de identificación de cada repuesto (desbloquea H-18), (2) GEO técnico, (3) feed de Merchant Center, (4) material fuera del sitio en `docs/seo/geo/`.

**P7.1 — Marca, MPN, tipo y garantía de cada repuesto (H-18).** Las columnas `mpn`, `partBrand`, `partType` y `warrantyMonths` existen en `Product` desde la Fase 2, pero no había forma de cargarlas desde el panel. Ahora:

- **Formulario de producto → "Identificación del repuesto":** marca del repuesto, MPN (referencia del fabricante del repuesto), tipo (original, homologado o genérico) y garantía en meses. Se guardan con el botón del bloque (`PUT /admin/products/:id/identifiers`).
- **Carga masiva:** CSV `sku,marca,mpn,tipo,garantia_meses` desde `/admin/merchant` (`POST /admin/products/identifiers/import`), con reporte por línea. Una celda vacía **no borra** el dato existente; para borrarlo se escribe `-`.
- **Reglas (dominio, `validateProductIdentifiers`):** marca y MPN hasta 70 caracteres, sin "genérico" ni "sin marca" como marca (Google los rechaza), tipo de una lista cerrada, garantía entera entre 0 y 120 meses.
- Alimentan el JSON-LD `Product` (ya lo hacían si existían) y el feed de Merchant Center (P7.2).

**P7.2 — Feed de Merchant Center.** `https://www.tiendah2r.com/feeds/google-merchant.xml` (RSS 2.0 con `g:`, `noindex`, caché 1 h). La decisión de cada producto es `evaluateMerchantProduct` (dominio, probada): entra solo si está activo, con stock, precio, imagen y **marca**; sin MPN entra con `identifier_exists=no` y un aviso. Título "[Repuesto] [marca] para [Marca Modelo cc]" con las motos de las compatibilidades verificadas (máx. 150 caracteres) y **sin MAYÚSCULAS excesivas** (`normalizeTitleCase`, conserva siglas y códigos como XTZ, CDI, 6P). `google_product_category` con IDs de la taxonomía oficial de Google; `product_type` "Marca > Modelo > Categoría". Envíos y devoluciones se configuran en la cuenta de Merchant Center, no en el feed. **`/admin/merchant`** muestra cuántos entran, cuáles quedan fuera y por qué, y tiene la carga masiva de marca y MPN. **`pnpm seo:feed [url]`** valida el XML (campos, formatos, ids únicos, imágenes https) y una muestra de fichas e imágenes. Guía para configurar la cuenta: `docs/seo/07-feed.md`.

**P6 — GEO técnico.**

- **`pnpm seo:ai [url]`:** pide home, ficha, hub y catálogo con el user-agent de 10 crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Claude-User, CCBot, Applebot, Googlebot, Bingbot) y compara con un navegador: 200, sin página de desafío, título, JSON-LD y precio. **54/54 en producción** el 2026-09-28.
- **`/llms.txt`** (formato llmstxt.org) y **`/por-que-comprar-en-h2r`**: leen de `findStoreFacts` (`lib/store-facts.ts`, caché 1 h), así las cifras (productos, compatibilidades verificadas, modelos, días de entrega) salen siempre de la base y las dos páginas no se contradicen.
- **Coherencia de entidad:** `alternateName: ["Tienda H2R", "H2R"]` en `Organization` y `WebSite`.
- **Tráfico desde IA:** `detectAiSource` (dominio) reconoce ChatGPT, Perplexity, Gemini, Copilot, Claude y otros por referrer o `utm_source`; `AiReferralTracker` envía `ai_referral` (`ai_source`, `landing_page`) una vez por sesión y solo con consentimiento (si acepta después, se envía entonces). Cubierto por el E2E de analítica.

**P6 — material fuera del sitio:** `docs/seo/geo/` — 10 guiones de vídeo sobre productos y motos reales del catálogo, plantillas de correo (medios, blogs, talleres, marcas), guía de comunidades, checklist de perfiles con los datos canónicos, 30 prompts con registro mensual y la guía de GA4 para el tráfico desde IA. Entregables de fase: `docs/seo/06-geo.md` y `docs/seo/07-feed.md`.


### 26.12 La home para la búsqueda de marca "tienda h2r" (2026-09-28, rama `feat/seo-geo-cro`)

**Problema:** al buscar "tienda h2r", Google mostraba `/sobre-nosotros` y no la home. `/sobre-nosotros` coincidía mejor: su descripción empezaba con "H2R Online Store: tienda de repuestos…", mientras la home ponía la marca al final del título, no la mencionaba en la descripción y **no tenía ningún `<h1>`** (el hero es un carrusel de imágenes).

**Cambios (plan aprobado el 2026-09-28):**

- **Título de la home:** "Tienda H2R | Repuestos para moto con envío a toda Colombia" (la marca primero, como se busca). La descripción también la nombra: "Tienda H2R (H2R Online Store): …". Open Graph igual.
- **`<h1>` visible** debajo del carrusel (`HomeIntro`): "H2R Online Store: tienda de repuestos para moto", con subtítulo y enlace a "Repuestos por moto". Va debajo del hero para no convertirse en el LCP.
- **FAQ de la home:** nueva pregunta "¿Qué es Tienda H2R?", visible y en el JSON-LD `FAQPage`, respondida con datos reales (tienda física, NIT, envíos).
- **`/sobre-nosotros`:** título "Quiénes somos y cómo trabajamos" y descripción que empieza por "Quiénes somos…": sigue nombrando la marca, pero ya no compite con la home por la búsqueda exacta.
- `seo:check` comprueba que la home tenga exactamente un `<h1>` y que su título empiece por la marca.

Después de desplegar: pedir en Search Console la reindexación de `/` y `/sobre-nosotros`, y seguir en 2–4 semanas qué página recibe las impresiones de "tienda h2r". Google puede tardar en cambiarla y no se puede garantizar el resultado.

**Tiempos de envío y Addi (H-60, confirmado por el negocio el 2026-09-28).** El dato real es **1 a 2 días hábiles en Bucaramanga y su área metropolitana y 3 a 7 en el resto de Colombia**. La estimación general del sitio (ficha de producto, JSON-LD de envío, `/llms.txt`, "Por qué comprar en H2R") usa 3–7, el peor caso: son los valores por defecto de `SHIPPING_ETA_MIN/MAX_DAYS`, editables en `/admin/configuracion`. Los textos nombran también el plazo de Bucaramanga (`LOCAL_DELIVERY_DAYS` en el dominio). **Addi sigue activo** y se coordina con un asesor por WhatsApp; así lo dicen el FAQ, `/llms.txt` y "Por qué comprar".

**Favicon cuadrado (2026-09-28).** Google mostraba un globo genérico junto al resultado porque `favicon.ico` medía 256×200: Google solo usa favicons cuadrados de al menos 48×48, en múltiplos de 48. Ahora `src/app/` tiene `favicon.ico` (16/32/48 px, 6 KB en vez de 211 KB), `icon.png` (192×192) y `apple-icon.png` (180×180, fondo blanco), generados desde `public/assets/logo.png`; Next emite las etiquetas `<link>`. `seo:check` vigila que exista un ícono cuadrado múltiplo de 48.

### Ficha de producto en móvil: lo importante primero (2026-10-01, rama `fix/mobile-PDP-design`)

En móvil la ficha apila sus dos columnas: primero la izquierda (galería, franja Wompi/Envío, acordeones Compatibilidad / Envíos / Cambios y devoluciones y el bloque Medios de pago / Garantía / Razón social) y después la derecha. Por eso esos bloques quedaban **antes** del nombre, el precio y "Agregar al carrito".

Ahora viven en un solo Server Component, `ProductPolicyInfo`, que la ficha pinta en dos posiciones según el ancho: **en escritorio** bajo la galería (`hidden md:block`, como siempre) y **en móvil** después de "Beneficios" (`md:hidden`), al final de la columna de compra. El orden del HTML coincide con el visual en cada tamaño, así el teclado y los lectores de pantalla recorren la página en el mismo orden en que se ve. Los textos no cambian. No añade JavaScript; el HTML crece unos pocos KB por la copia oculta.

**Ficha de producto: SKU con "Nuevo", prueba social sin ícono y stock bajo en rojo (2026-10-01).**

- Junto al SKU: `SKU: 9-3501 - Nuevo`. Todos los productos son nuevos; coincide con `itemCondition: NewCondition` del JSON-LD y `condition: new` del feed.
- Prueba social: "+X personas han comprado y recomiendan este producto" (antes "…o recomiendan…"), sin el ícono de fuego. X sigue siendo ventas online (`soldCount`) + recomendaciones de la tienda física (`storeRecommendations`). El texto lo eligió el negocio el 2026-10-01, advertido de que X suma ambas fuentes.
- Stock bajo ("¡Solo quedan X unidades en stock!"): rojo en vez de ámbar. Aparece igual que antes, cuando el stock es menor que `LOW_STOCK_URGENCY_THRESHOLD` (por defecto 5).

### Desbordes horizontales y textos de "Por qué comprar" (2026-10-24, rama `fix/mobile-catalogo-overflow`)

**`/catalogo` en móvil.** La página medía 879 px de ancho en un iPhone de 390 px, y Safari la alejaba hasta verse encogida a la izquierda. La causa era el `<span className="sr-only">Antes </span>` de `PriceTag`: `sr-only` es `position: absolute` y, como ni la tarjeta ni el track del carrusel estaban posicionados, su bloque contenedor era el envoltorio de `ProductCarousel`, **fuera** del recorte del `overflow-x-auto`. El de la 4.ª tarjeta quedaba en x = 879. Regla: **todo contenedor con scroll horizontal o tarjeta que pueda contener elementos absolutos lleva `relative`** (hoy: `ProductCard` y cada ítem de `ProductCarousel`). Además, los botones ‹ › del carrusel se ocultan en móvil (sobresalían 4 px y solo aparecen con hover) y la portada del catálogo lleva `overflow-x-clip` como red de seguridad (`clip`, no `hidden`, para no romper `sticky`). `e2e/mobile-overflow.spec.ts` vigila que ninguna ruta principal sea más ancha que la pantalla.

**Venta cruzada en escritorio.** En la columna derecha de la ficha, `CrossSellList` pasaba a 2 columnas por el ancho de la *pantalla* (`sm:`) y cada tarjeta quedaba en ~190 px: el precio (con espacio no separable) y "Agregar" no cabían y el botón se salía. Ahora la lista es un `@container` y usa `@xl:grid-cols-2` (2 columnas solo si el *bloque* mide ≥ 576 px, unos 280 px por tarjeta); la fila precio + botón hace `flex-wrap` y el botón es `shrink-0`. `e2e/cross-sell-layout.spec.ts` lo vigila.

**Textos de `/por-que-comprar-en-h2r` (aprobados por el negocio el 2026-10-24).** Nueva sección con 6 beneficios y nuevas redacciones de compatibilidad, tienda física (horario: lunes a viernes 8:00 a. m. – 6:00 p. m., sábados 8:00 a. m. – 12:00 p. m.; enlace a Google Maps) y pagos (Wompi: PSE, Nequi, Daviplata, tarjeta; contra entrega en ciudades principales; Addi por WhatsApp). Siguen saliendo de datos y no del texto: la dirección (`ORGANIZATION`), la hora de corte (`shippingCutoffHour`) y si se muestra contra entrega (`CodToggle`). "Original / homologado / genérico" se presenta como algo que se aclara en la asesoría, no como etiqueta de la ficha. La respuesta "¿Cómo puedo pagar?" del FAQ de la home (`lib/faq.ts`, también en el JSON-LD `FAQPage`) dice lo mismo.

---

## 27. Consumo de Neon (CU-hours)

**Contexto (2026-10-24).** Neon (plan Free, 100 CU-hours/mes) cobra por **tiempo de compute encendido × tamaño**, no por número de queries, y suspende el compute tras ~5 min sin ninguna query. En octubre la cuota se agotó antes de fin de mes y la tienda cayó con `DriverAdapterError: Your account or project has exceeded the quota`. La causa no era una query cara, sino que **siempre había alguna query en menos de 5 min**: unas 35 entradas de `unstable_cache` con TTL de 3–60 min (muchas por producto) más ISR de 5–10 min, recorridas sin parar por Googlebot y los crawlers de IA, y seis `setInterval` del API consultando la BD cada 2–15 min.

**Principio:** la navegación pública no toca la BD. Solo la despiertan acciones reales: checkout y pedidos, login, escrituras del admin, webhooks y la regeneración que sigue a una edición. Meta: ≤ 1,5–2 CU-hours por día.

### 27.1 Caché pública: sin TTL, invalidación por tag

- Todas las funciones de `apps/web/src/lib/cache.ts` y `lib/search-index.ts` usan `unstable_cache` con **`revalidate: false`**: el dato vive hasta que un `revalidateTag` lo invalida. Ninguna lectura pública expira por tiempo.
- Las páginas públicas declaran `export const revalidate = 86400` como red de seguridad. Regenerar una página después de 24 h **no** consulta la BD si sus datos siguen en caché.
- Las funciones que se usan varias veces en el mismo render (`generateMetadata` + página + layout) van envueltas en `React.cache()`.
- Las queries que antes iban sin caché (detalle de la ficha, metadata de `/catalogo?category=`, sitemaps, `llms.txt`, feed de Merchant, sugerencias del buscador, ciudades de Vendelo) ahora pasan por la caché.
- "Productos destacados" de la home ya no usa `ORDER BY RANDOM()`, que quedaría congelado con la caché sin TTL. El servidor cachea los 12 productos con stock más recientes y el navegador baraja 4 (`FeaturedProducts`).
- `revalidateTag(tag, { expire: 0 })` en `/api/admin/revalidate` y `/api/internal/revalidate`: la siguiente visita ya ve el dato nuevo (antes `'max'` servía una vez el dato viejo).
- **Cambios hechos fuera del panel** (scripts `pnpm db:catalog` / `db:seed`, Prisma Studio, llamadas directas al API): ya no los tapa ningún TTL. Después de hacerlos, usa **`/admin/configuracion` → "Refrescar tienda"**, que invalida todos los tags.

### 27.2 Mapa de caché

| Tag | Qué datos | Quién lo invalida |
|-----|-----------|-------------------|
| `products` | Cualquier listado o tarjeta de producto (home, catálogo, relacionados, kits, guías, buscador, sitemaps, feed) | Admin: crear, editar, borrar o restaurar producto, identificadores, reseñas. API: sync de stock, venta que deja stock ≤ 1, devolución con reposición |
| `product:<slug>` | La ficha de un producto (entidad, detalle, descripción estructurada) | API: cada venta (Wompi, Mercado Pago, reconciliación, contra entrega). Admin: ajuste de stock de ese producto |
| `categories` / `catalog` | Categorías y landing del catálogo | Admin de categorías |
| `home` | Destacados y reseñas de la home | Junto con `products` |
| `hero` / `promo` | Banners y pop-up | Admin de banners y promoción |
| `settings` | Umbrales CRO, envío gratis, plazos | `/admin/configuracion` |
| `fitments` | Marcas, modelos, compatibilidades, contador de verificadas, hubs | Admin de compatibilidades |
| `kits` | Kits | Admin de kits |
| `guides` | Guías, artículos, revisores | Admin de guías, artículos y revisores |
| `price-index` | Índice de precios | Admin del índice |
| `orders:<userId>` | Historial de pedidos del cliente | Webhook de Vendelo |

Las tarjetas de producto solo cambian con stock 0 ("Agotado") o 1 ("Última unidad"). Por eso una venta normal invalida solo `product:<slug>`, y la API añade `products` cuando el stock resultante es ≤ 1. Así una venta no regenera todo el catálogo.

**El API avisa a la web** (`StorefrontCacheService`, `apps/api/src/infrastructure/services/`): tras cada transición de stock llama `POST {FRONTEND_URL}/api/internal/revalidate` con `x-internal-secret`. La llamada es best-effort, no bloquea el webhook y su fallo solo se registra en el log. El sync de stock (`admin-sync.controller.ts`) usaba `/api/admin/revalidate`, que exige sesión ADMIN y respondía 403 en silencio; ahora usa el endpoint interno.

### 27.3 Servicios de fondo del API

| Servicio | Antes | Ahora |
|----------|-------|-------|
| `EmailQueueService` | Query cada 2 min | Tick de 2 min que **solo consulta si esta instancia encoló algo o tiene reintentos**, más un barrido al arrancar y cada hora |
| `VendeloOrderQueueService` | Query cada 2 min | Igual que la cola de emails (`requeue` también la activa) |
| `VendeloShipmentPollerCron` | Cada 5 min | Cada 1 h (`VENDELO_POLL_INTERVAL_MS=3600000`). El webhook de Vendelo sigue siendo la vía principal |
| `WompiReconciliationService` | Cada 15 min | Cada 1 h |
| `ExpiredOrdersCleanup`, `ReviewRequest` | 1 h | Sin cambios |
| `GET /health` | `SELECT 1` | Sin BD. `GET /health/db` mantiene la comprobación para diagnóstico manual |

Cloud Run (`--min-instances 0`, CPU solo durante requests) congela los timers cuando no hay tráfico. Si alguna vez se activa "CPU siempre asignada" o min-instances ≥ 1, los timers corren todo el día; con estos cambios eso ya no mantiene Neon despierto.

### 27.4 Qué sigue despertando la BD

- Checkout, creación de pedidos, confirmación de pago (con su sondeo de 3 min en la página de confirmación), `/pedidos`, login y registro.
- Navegar por `/admin`: es dinámico y consulta en cada navegación. Una pestaña abierta e inactiva no hace peticiones.
- La primera visita a cada página tras invalidar un tag, y las rutas sin caché por naturaleza: búsquedas con filtros nuevos en `/catalogo` y slugs inexistentes (una query por combinación nueva; después queda en caché).
- Webhooks de Wompi, Mercado Pago y Vendelo.
- Workers del API: barrido horario de colas, poller de Vendelo, reconciliación de Wompi, pedidos expirados y solicitudes de reseña, como máximo una vez por hora, y solo mientras haya una instancia de Cloud Run viva.

### 27.5 Ajustes recomendados en la consola de Neon (manuales)

- Autoscaling: mínimo y máximo **0,25 CU**. A ese tamaño, 2 CU-h/día equivalen a 8 h encendido.
- Scale to zero activado (5 min, el valor fijo del plan Free).
- Vigilar **Monitoring → Compute** durante 3 días: el compute debe estar en 0 la mayor parte del día, con picos cortos ligados a pedidos o al uso del admin.

## 28. Manual de operación de la infraestructura (PDF)

Manual para quien administre la tienda: qué hace cada servicio (GCP, Vercel, Neon, Cloudinary), qué falla si se suspende, fechas de corte (GCP y Neon: día 1 de cada mes), calendario de revisiones y diagnóstico de caídas.

- Fuente: `docs/manual-operacion/manual-operacion-tiendah2r.html`; salida: `docs/manual-operacion/manual-operacion-tiendah2r.pdf` (8 páginas).
- **Las credenciales no están en el PDF**: cada una dice "Se envía por mensaje para no comprometer el PDF". No agregar contraseñas al repositorio.
- Regenerar el PDF tras editar el HTML: `chrome --headless=new --no-pdf-header-footer --print-to-pdf=<salida.pdf> <entrada.html>`.
- Pendiente de completar con datos reales: fecha de cobro de Vercel y Cloudinary y plan vigente de cada uno.

## 29. Manuales de uso del panel de administración (PDF)

Un PDF por sección del admin, en `docs/manuales-admin/pdf/`: Productos, Cupones, Compatibilidades, Kits, Guías, Índice de precios, Revisores, Mantenimiento, Merchant Center, Reseñas, Stock bajo y Configuración. Quedan fuera las secciones básicas (Dashboard, Papelera, Categorías, Banners, Pop-up, Pedidos y Sincronizar).

- Cada manual explica para qué sirve la sección, el paso a paso, los campos y sus reglas, y los errores típicos.
- El contenido sale de `docs/manuales-admin/data_a.py` y `data_b.py`; `build.py` genera el HTML (`html/`) y el PDF (`pdf/`) con Chrome headless: `python docs/manuales-admin/build.py`.
- Si cambia un formulario o una regla del admin, actualizar el manual correspondiente y regenerar.

## 30. Sección "Marcas que respaldan tu moto" (home)

Sección de fondo blanco en la home, debajo de **Kits para Motos**, con 8 logos de marcas aliadas: Bosch, Liqui Moly, Dunlop, Kontrol, Varroc, Magna, Motoled y NGK.

- **Componente:** `apps/web/src/components/store/BrandsShowcase.tsx` (Server Component, sin estado). La lista de marcas es un array estático `BRANDS` dentro del archivo.
- **Logos:** `apps/web/public/assets/marcasConocidas/`. Para cambiar un logo se reemplaza el archivo y su ruta en `BRANDS`.
- **Distribución:** 4 columnas en escritorio y tablet (2 filas), 2 columnas en móvil (4 filas). Tarjetas con borde gris y acento `sky` al pasar el cursor, igual que `CategoryGrid`.
- **Enlaces:** cada tarjeta lleva a `/catalogo?search=<marca>`. Para que esa búsqueda encuentre productos por su marca real, `partBrand` se agregó a los `tags` del índice de búsqueda (`apps/web/src/lib/search-index.ts`); antes solo se buscaba en nombre, SKU, descripción y motos compatibles.
- **Requisito para que el enlace muestre resultados:** los productos de cada marca deben tener `partBrand` cargado en el admin (o la marca en el nombre/descripción).

## 31. Sellos de vendedor verificado (Mercado Libre y Addi)

Componente reutilizable que muestra que la tienda vende en **Mercado Libre** y es aliada de **Addi**, para reforzar la confianza en varios puntos del recorrido.

- **Componente:** `apps/web/src/components/store/VerifiedSellerBadges.tsx` (Server Component), con 3 variantes: `banner` (home), `compact` (ficha de producto) y `footer`.
- **Datos:** `apps/web/src/lib/seller-platforms.ts` (nombre, logo, enlace, texto y cifra de cada plataforma). Es el único sitio que hay que editar.
- **Logos:** `apps/web/public/assets/plataformas/` (`mercado-libre-logo-square.png`, `addi-logo-square.png`). Son recortes cuadrados del logo a resolución original (los originales panorámicos `mercado-libre-logo.jpg` y `addi-logo.png` se conservan como fuente); recortar con `scale` sobre la imagen panorámica provocaba pixelado.
- **Dónde se ve:** home (debajo de Marcas), `ProductTrustBlock` de la ficha y la barra inferior del `Footer`.
- **Enlaces:** hoy apuntan a las páginas principales de cada plataforma. Cuando el cliente entregue los enlaces de su tienda en Mercado Libre y de su perfil en Addi, se cambian en `seller-platforms.ts`.
- **⚠️ Cifras de prueba:** las ventas que muestra el `banner` ("+1.200 ventas", "+800 compras a cuotas") son **inventadas** para ver el diseño. Antes de publicar se reemplazan por datos reales o se ponen en `null` (la cifra se oculta sola). Mostrar números falsos como reales es publicidad engañosa.

## 32. Kits para Motos visibles en la tienda

Los kits (`/admin/kits`, ver `docs/seo/plan-kits.md`) ahora se ven en toda la tienda y cada uno puede tener su propia imagen.

- **Navbar:** enlace fijo **"Kits"** entre *Categorías* y *Catálogo* (desktop y menú móvil). Siempre visible; `/kits` muestra un estado vacío si no hay kits.
- **Home:** sección **"Conoce los Kits para Motos"** debajo de *Categorías*: hasta **4 kits** (apilados a ancho completo en escritorio; carrusel en móvil, sección 33) (`KitFeatureRow`, enlazan a `/kits/[slug]`). Si no hay kits visibles la sección no se pinta; si la lectura falla (p. ej. migración sin aplicar) la home se sirve igual sin ella. Se refresca con el tag de caché `kits`.
- **Imágenes por kit (opcionales):** el formulario de `/admin/kits` permite subir una imagen **para computador** (ideal 1600×686, 21:9) y otra **para celular** (ideal 1080×1080, 1:1). JPG/PNG/WEBP, máx. 5 MB, a Cloudinary (`h2r-online-store/kits`). Se muestran con `<picture>` en la home y en la tarjeta de `/kits`.
- **Cadena de respaldo:** imagen de esa variante → imagen de la otra variante → foto del primer producto del kit (se muestra contenida sobre fondo claro, `imageIsFallback`).
- **Limpieza en Cloudinary:** al reemplazar una imagen, borrar el kit o descartar una subida sin guardar se borra el asset huérfano (`POST /admin/kits/discard-image` solo acepta la carpeta de kits y nunca una imagen en uso).
- **Base de datos:** migración aditiva `20261126100000_kit_images` (4 columnas nulables en `Kit`: `desktopImageUrl/PublicId`, `mobileImageUrl/PublicId`). Aplicar con `prisma migrate deploy` **antes** de desplegar el código.
- **Kits de ejemplo:** `pnpm --filter @h2r/database seed:kits` (dry-run) y `... seed:kits -- --apply` crean 4 kits con productos reales en stock (idempotente por `slug`). Las imágenes se suben después desde el admin.

## 33. Home en móvil: carruseles y vista más limpia

**Orden de la home:** Hero → sellos de confianza → Productos destacados → Categorías → Kits → Marcas → vendedor verificado → reseñas → encabezado `<h1>` (`HomeIntro`) → preguntas frecuentes → contacto. El `<h1>` bajó desde debajo del hero (§26.12): conviene vigilar en Search Console la búsqueda de marca "tienda h2r".

Ajustes que aplican **por debajo de 768 px**; en escritorio la home no cambia.

- **Categorías (`CategoryGrid`):** fila deslizable con tarjetas grandes (60 % del ancho, máx. 240 px). Sin movimiento automático.
- **Productos destacados:** es la primera sección debajo del hero (en móvil y escritorio). En móvil, cuadrícula de **2 × 2** sin carrusel; en escritorio, 4 en una fila. Muestra 4 de los 12 que cachea el servidor (`FeaturedProducts`).
- **Kits:** fila deslizable con tarjetas del 72 % del ancho (máx. 320 px), imagen cuadrada y sin descripción.
- **Movimiento automático (`AutoScrollRow`):** los kits avanzan una tarjeta cada 3,5 s y vuelven al inicio al llegar al final. Se pausa mientras el usuario toca la fila (se reanuda 4 s después de soltar), cuando la sección no está en pantalla, con la pestaña oculta, con foco de teclado dentro y con "reducir movimiento" activado.
- **Sellos de confianza (`TrustBadges`):** en móvil son una franja delgada de una fila (4 columnas, icono arriba y texto corto, sin línea secundaria). El envío gratis mantiene el monto mínimo visible.
- **Espaciado:** las tres secciones usan menos margen vertical en móvil.
- **Botón de carrito (`ProductCard`):** en pantallas táctiles está siempre visible (antes solo aparecía al pasar el cursor, pero se podía tocar sin verlo). Aplica a todas las tarjetas de producto, también en el catálogo.

> Al meter elementos en una fila deslizable, cada ítem debe ser `relative`: sin eso, el `sr-only` de `PriceTag` ensancha toda la página en móvil (`apps/web/e2e/mobile-overflow.spec.ts`).

---

## 34. Ficha de producto en móvil: barra de moto y migas

- **Barra "¿Qué moto tienes?" (`MotorcycleSelectorBar`):** el texto es "Selecciona tu moto y visualiza la disponibilidad" (móvil y escritorio). Por debajo de 640 px el botón es compacto: una sola línea, sin la palabra "cambiar" (queda una flecha) y los nombres largos se cortan con "…".
- **Espacio superior de la ficha:** en móvil las migas van casi pegadas a la barra negra; desde 768 px no cambia.
- **Migas en una línea (`Breadcrumbs singleLine`):** en la ficha no saltan de renglón; el nombre del producto se corta con "…". El JSON-LD `BreadcrumbList` conserva el nombre completo. Las demás páginas siguen igual.
- **Deslizar entre imágenes (`ProductImageGallery`):** en pantallas táctiles, deslizar la imagen principal a la izquierda pasa a la siguiente y a la derecha a la anterior (da la vuelta al llegar al final). Solo cuenta un gesto horizontal de un dedo de más de 40 px: el scroll vertical y el zoom con dos dedos siguen funcionando.
- **Compartir (`ShareProductButton`):** icono en la esquina superior derecha de la imagen (móvil y escritorio). Abre un menú con WhatsApp, Facebook, X, Telegram, "Copiar vínculo" y, si el navegador lo permite, "Más opciones" (hoja nativa de compartir). El vínculo es el de la ficha sin parámetros de la URL.
- **Mini card de compra (`StickyBuyBar`, solo móvil):** barra inferior con foto, nombre, precio (y precio anterior si hay) y "Agregar al carrito". Se ve desde que carga la ficha, se oculta mientras el botón real está completo en pantalla y vuelve al seguir bajando o subiendo, así siempre hay un botón de compra a la vista. El botón de WhatsApp sube para no taparla (variable CSS `--buy-bar-height`). No aparece con el producto agotado.
- **Miniaturas:** 64 px en móvil y 80 px desde 768 px.
- **Aviso "no confirmado" (`CompatibilityBadge`):** en una sola línea. Por debajo de 640 px dice "No confirmado · confírmalo por WhatsApp", sin el nombre de la moto; desde 640 px conserva el texto completo.

---

## 35. Catálogo: 6 fotos, duplicar productos, combos y reseñas abiertas

Rama `feat/catalogo-combos-resenas` (desde 2026-12-04). Se trabaja por fases; cada una deja el proyecto funcionando.

### 35.1 Hasta 6 fotos por producto

- **Límite único:** `MAX_PRODUCT_IMAGES = 6` en `packages/domain/src/shared/constants.ts`. Lo usan el formulario del admin, la API y la galería de la ficha.
- **API:** `CreateProductDto` y `UpdateProductDto` rechazan más de 6 imágenes (`@ArrayMaxSize`).
- **Admin (`ProductEditForm`):** se pueden subir hasta 6 imágenes (cuadrícula de 3 columnas: dos filas de 3).
- **Ficha (`ProductImageGallery`):** muestra hasta 6. Las miniaturas van en una cuadrícula de 6 columnas que siempre cabe en el ancho del celular (cuadradas, se encogen si hace falta) y miden como máximo 80 px en escritorio.

### 35.2 Duplicar productos

Adaptado de `motek-ecommerce-web`. Sirve para crear variantes (otra moto, otra medida) sin volver a escribir todo.

- **Dónde:** icono de copiar en cada fila de `/admin/productos` (al pasar el cursor) y botón **Duplicar** en la edición del producto. Un modal explica qué se copia antes de confirmar.
- **Flujo:** `POST /admin/products/:id/duplicate` (`@Roles('ADMIN')`) → caso de uso `DuplicateProduct` → `PrismaProductRepository.createDuplicate()` (un solo `create` anidado: todo o nada). Al terminar se abre la edición de la copia con `?duplicado=1`, que muestra un aviso con lo pendiente.
- **Identidad:** "Nombre (Copia)", `slug-copia`, `SKU-COPIA`; si ya existen, "(Copia 2)", `-copia-2`, `-COPIA-2`… (hasta 10 intentos). Duplicar una copia no encadena sufijos.

| Se copia | Se reinicia | No se copia |
|---|---|---|
| descripción, descripción estructurada (texto general, beneficios, compatibilidad en texto), imágenes (mismas URLs de Cloudinary), categoría, precio y precio anterior, peso y medidas, `mpn`, `partBrand`, `partType`, `warrantyMonths`, referencias OEM, venta cruzada (sugerencias que hace este producto), compatibilidad antigua (`MotorcycleCompatibility`) | `isActive = false`, `stock = 0`, `soldCount = 0`, `storeRecommendations = 0`, una fila nueva en `ProductPriceHistory` (`ADMIN_CREATE`) | reseñas, pedidos, kits/combos que lo incluyen, fichas que lo sugieren |

- **Fitments (compatibilidad verificada por modelo de moto):** se copian **sin verificar** (`verified = false`). Una variante suele ser para otra moto; así no se publica en la ficha ni en los hubs una compatibilidad equivocada. El admin los revisa en el editor de compatibilidades del mismo formulario.
- **Imágenes compartidas:** borrar una imagen desde la copia solo la quita de la copia (no se borra de Cloudinary).

### 35.3 Combos y descuento de kits/combos en el carrito

**Qué es un combo:** productos para **distintas partes de una misma moto** (frenos, transmisión, iluminación…). Un **kit** son productos que van juntos en un mismo trabajo. Funcionan igual; cambian la ruta y el diseño.

**Lógica compartida (no copiada):** kits y combos viven en la misma tabla `Kit`, distinguidos por `kind` (`KIT` | `COMBO`). Comparten precio (suma − descuento), disponibilidad (stock de cada producto), validaciones (`SetKit`), imágenes, caché y "agregar al carrito".

| | Kits | Combos |
|---|---|---|
| Tienda | `/kits`, `/kits/[slug]` | `/combos` (todos en una cuadrícula), `/combos/[slug]` (diseño propio, productos agrupados por parte de la moto) |
| Admin | `/admin/kits` | `/admin/combos` (mismo formulario, `kind` fijo) |
| API | `GET /admin/kits?kind=KIT` | `GET /admin/kits?kind=COMBO` |
| Sitemap | `sitemap-kits.xml` | `sitemap-combos.xml` |

- **Diseño de combos (referencia inicial, se ajusta sobre la marcha):**
  - `/combos`: encabezado blanco con los 3 pasos (elige tu moto → llévalo completo → ahorra al pagar) y **todos los combos en una sola cuadrícula** (sin separar por moto; cada tarjeta muestra su moto en un chip).
  - `ComboCard`: imagen del combo o mosaico 2×2 con las fotos de sus productos, sello "Ahorras X%" (mismo color y ubicación que el descuento de las tarjetas de producto: azul `sky-500`, esquina superior derecha), chip de la moto, piezas y **partes de la moto que cubre** (categorías de sus productos), precio tachado/final y "Agregar combo".
  - `/combos/[slug]`: **en móvil lo primero es título, precio, precio tachado, "Ahorras $X" y "Agregar combo"**; luego la imagen o mosaico y después las partes, la descripción y los sellos de confianza (en escritorio: imagen a la izquierda, compra y detalles a la derecha). **Barra fija de compra en móvil** (`ComboStickyBuyBar`, mismo comportamiento que la de la ficha de producto vía `useStickyBuyBar`: aparece cuando el bloque de compra sale de pantalla). Además, sección **"Qué incluye, parte por parte"** (productos agrupados por categoría) y "Otros combos" (primero los de la misma moto).
  - Home: sección "Combos para tu moto" (hasta 3) debajo de los kits, solo si hay combos visibles. Navbar y Footer con el enlace "Combos".
- Un slug es único entre kits **y** combos. Si se abre un kit por `/combos/...` (o al revés) se redirige a su ruta correcta.
- Al editar sin enviar `kind`, se conserva el tipo actual.
- **Combos de ejemplo:** `pnpm --filter @h2r/database seed:combos` (dry-run) y `... seed:combos -- --apply` crean 2 combos (Yamaha FZ 2.0 y Suzuki Gixxer 150) con productos en stock y compatibilidad verificada, 8 % de descuento (idempotente por `slug`). Aplicados en la BD el 2026-12-04, junto con la migración de combos.
- Migración `20261204100000_kit_kind_bundle_discount` (aditiva: los kits existentes quedan como `KIT`). Aplicar con `prisma migrate deploy` **antes** de desplegar.

**Descuento en el carrito (antes no se cobraba):** hasta ahora "Agregar kit al carrito" metía los productos sueltos y el cliente pagaba el precio completo, aunque la página mostraba el precio con descuento. Ahora:

1. El carrito guarda qué kits/combos se agregaron (`bundles`: id, nombre, descuento, productos y cuántas veces) además de los productos.
2. `computeBundleDiscount()` (dominio, `entities/Kit.ts`) calcula el descuento **solo de kits completos**: si el cliente quita o reduce un producto del combo, el descuento desaparece. Dos kits que comparten un producto no se descuentan con las mismas unidades. El descuento por unidad nunca supera la suma actual de sus productos.
3. El carrito y el checkout muestran la línea "Descuento kits y combos".
4. Al pagar, el checkout envía `bundles: [{ kitId, quantity }]`. `CreateOrder` **recalcula** el descuento con los kits y precios de la BD (`IBundlePricingSource`, implementado por `PrismaKitRepository`); nunca confía en un monto del cliente. Kits inactivos, borrados o incompletos no descuentan.
5. El pedido guarda `bundleDiscountAmount` (ya restado de `total`) y `bundles` (JSON con el detalle).
6. **Se acumula con los cupones:** total = productos − descuento de kits − cupón + flete.
7. **Pasarelas:** Wompi cobra `order.total` (ya descontado). Mercado Pago recibe una sola línea por el total cuando el total no coincide con la suma de las líneas. **Vendelo en contraentrega** reparte el descuento en el `unit_price` de cada línea (igual que el anticipo), así el repartidor cobra el precio descontado.

### 35.4 Reseñas abiertas (reemplazan las reseñas verificadas)

**Objetivo:** generar confianza inmediata en la ficha. Cualquier persona puede dejar una reseña, **se publica al instante** y el admin borra las que no sirvan desde `/admin/resenas`.

**Se eliminó el sistema de reseñas verificadas (§22.6):** correo "Califica tu compra" (`ReviewRequestService` y su proceso periódico), los correos `REVIEW_REQUEST`, el enlace firmado `/resena/[orderItemId]` (`signReviewToken`/`verifyReviewToken`), la moderación previa (PENDING/APPROVED/REJECTED), "¿lo recomiendas?" y "¿en qué moto lo instalaste?". Se conservan los enlaces firmados de pedidos (`signOrderAccessToken`), que usan la confirmación y el comprobante.

**Modelo `ProductReview`:** `productId`, `rating` (1–5, CHECK en BD), `authorName`, `email` (**privado**: nunca se muestra en la tienda, solo en el admin), `comment`, `imageUrl` + `imagePublicId` (opcionales), `createdAt`. Una reseña por correo y producto (`@@unique([productId, email])`).

**Migración en dos pasos (expansión / limpieza)**, para no romper el código publicado:

| Paso | Dónde | Qué hace | Cuándo |
|---|---|---|---|
| 1. Expansión | `prisma/migrations/20261204200000_open_reviews_expand` | Agrega `email`, `imageUrl`, `imagePublicId`; `orderItemId` pasa a opcional y `recommends` toma `true` por defecto; crea `@@unique([productId, email])` y los índices nuevos. No borra nada. | Antes del despliegue (compatible con el código viejo) |
| 2. Limpieza | `prisma/pending-migrations/20261204300000_open_reviews_contract` | Borra las reseñas sin correo (las verificadas), las columnas viejas (`orderItemId`, `recommends`, `status`, `moderatedAt`, `installedModelId`, `installedCity`), `Order.reviewRequestedAt` y los correos `REVIEW_REQUEST`; `email` y `comment` pasan a obligatorios. | **Después** de desplegar el API y la web |

**Estado (2026-12-04): paso 1 aplicado en Neon; falta el paso 2 tras el despliegue.** Orden de despliegue: (1) `prisma migrate deploy` con el paso 1 → (2) desplegar API (Cloud Run) y web (Vercel) → (3) mover la carpeta del paso 2 a `prisma/migrations/` y volver a correr `prisma migrate deploy`. Como `migrate deploy` solo lee `prisma/migrations/`, el paso 2 no se aplica por accidente.

Entre el paso 1 y el 2 el código nuevo tolera la tabla mixta: todas las lecturas usan `OPEN_REVIEW_WHERE` (`email <> ''`, excluye las filas viejas sin correo) y `EmailQueueService` marca `FAILED` cualquier correo que no sea `ORDER_CONFIRMATION` en vez de enviarlo (antes un `REVIEW_REQUEST` pendiente habría salido como confirmación de pedido).

**En la ficha** (`ProductReviewsSection`, justo antes de "Productos relacionados"):
- Resumen: promedio, cantidad y barras por estrella.
- Cards: **recuadro cuadrado arriba en todas**: la foto a todo el ancho, o —sin foto— el comentario **centrado y más grande** (comillas, hasta 6 líneas), así todas tienen la misma forma. Debajo: estrellas, fecha, comentario en 2 líneas (solo si hay foto) y nombre público ("Carlos P.", primer nombre + inicial del apellido). Tocar el recuadro abre un visor con la foto (si hay) y la reseña completa. En móvil, fila deslizable donde **cada card se detiene centrada** (`snap-center` y relleno lateral calculado) y que **avanza sola cada 4,5 s** (vuelve al inicio al llegar al final; se pausa al tocarla, fuera de pantalla, con el visor abierto o con "reducir movimiento"; misma lógica que los kits de la home, `useAutoScroll`); en escritorio, cuadrícula de 3. Se muestran las 12 más recientes.
- Tarjeta **"Deja una reseña de este producto"**: estrellas 1–5, nombre (2–60), correo, comentario (10–500 caracteres) y **una sola imagen** opcional (JPG/PNG/WEBP, máx. 5 MB) con vista previa. Sin reseñas dice "Sé el primero en opinar".
- Las estrellas junto al precio y el `aggregateRating` del JSON-LD siguen exigiendo `reviewsMinCount` (CRO); las cards se ven desde la primera reseña.
- "Recomiendan" (`recommendPercent`) ahora es el porcentaje de reseñas de 4 o 5 estrellas.
- **Errores del formulario:** sin conexión con el API o error del servidor → "Estamos teniendo problemas subiendo tu reseña, intenta nuevamente."; 429 → demasiados envíos; 413 → foto muy pesada; 403 → verificación (Turnstile) fallida; 404/422 → el mensaje del dominio (en español). Los 400 de la validación automática (en inglés) también van al mensaje genérico. `api-client` ya no muestra textos del navegador ("Load failed", "Failed to fetch"): cualquier error de red es "No pudimos conectarnos con el servidor. Revisa tu conexión e intenta nuevamente." y el detalle va a la consola.
- **Probar desde el celular en desarrollo:** `NEXT_PUBLIC_API_URL=http://localhost:3001` apunta al propio teléfono. Usa la IP de la computadora (y agrega ese origen al CORS del API) o un túnel ngrok.

**API:**
- `POST /reviews` (público, multipart, campo `image`): valida con `SubmitProductReview` (dominio), comprueba el tipo real de la imagen (firma del archivo, no solo el `Content-Type`), la sube a Cloudinary (`h2r-online-store/reviews`, 1000 px) y revalida la caché de la tienda (tags `reviews` y `home`).
- Antispam: 3 envíos cada 10 min por IP, campo trampa oculto (`website`) y **Cloudflare Turnstile** cuando hay claves (`TURNSTILE_SECRET_KEY` en el API, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` en la web). Sin claves (desarrollo) Turnstile se omite y queda un aviso en el log.
- `GET /admin/reviews` (ADMIN, filtros por producto, estrellas y página) y `DELETE /admin/reviews/:id` (ADMIN): borra la fila y su imagen de Cloudinary y revalida la caché.

**Admin `/admin/resenas`:** todas las reseñas publicadas (más recientes primero) con producto, estrellas, nombre, correo, comentario e imagen; filtro por estrellas y búsqueda por producto; botón **Borrar** que abre un **modal de confirmación** ("¿Seguro que quieres borrar esta reseña?", con estrellas, autor, producto, comentario y foto de la reseña; avisa que no se puede deshacer y que la foto también se borra; Escape o clic fuera cancelan). Paginación de 50 por página (los controles aparecen con más de 50).

**Turnstile (widget creado en Cloudflare para `tiendah2r.com` y `www.tiendah2r.com`, modo Managed):**
- **Web (Vercel):** variable `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Production) = Site Key. Se incrusta al compilar: hay que redesplegar.
- **API (Cloud Run):** secreto de GitHub `TURNSTILE_SECRET_KEY` = Secret Key. `ci.yml` lo pasa en `--update-env-vars` al desplegar (si no existe llega vacío y Turnstile queda apagado, sin romper el despliegue). No se pone a mano en Cloud Run.
- **Orden:** primero la Site Key en Vercel; la Secret Key en el API solo cuando la web ya muestre el widget (al revés, se rechazan todas las reseñas).
- **Local:** claves de prueba de Cloudflare (`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`, siempre aprueban). Las reales no funcionan en localhost.

### 35.5 Sin zoom al escribir en iPhone

Safari en iOS hace zoom al tocar un campo con letra de menos de 16 px y lo deja ampliado al salir. En `globals.css`, una regla dentro de `@supports (-webkit-touch-callout: none)` (solo iOS) fija 16 px en `input` de texto, `select` y `textarea` de toda la tienda y el admin (reseñas, checkout, búsqueda, etc.). En Android y escritorio no cambia nada. No se usa `maximum-scale` en el viewport: el zoom con los dedos sigue funcionando.

### 35.6 Cloudinary: fotos de reseñas, kits y combos guardadas ya redimensionadas

Para no saturar el almacenamiento de Cloudinary, estas subidas usan una **transformación al subir** (`storeResized` en `CloudinaryService.uploadImage`): Cloudinary guarda la imagen ya limitada en ancho y con `quality: auto:good`, en vez del original.

| Subida | Ancho máximo guardado |
|---|---|
| Foto de reseña (`uploadReviewImage`) | 1000 px |
| Imagen de kit o combo, desktop (`uploadKitImage`) | 1600 px |
| Imagen de kit o combo, mobile (`uploadKitImage`) | 1080 px |

- Verificado contra Cloudinary real: una imagen de 2400 × 1600 (250 KB) quedó en 1000 × 667 (76 KB). Una foto de celular de 3–5 MB queda en unos cientos de KB.
- Nunca se muestran más grandes que ese ancho, así que no se pierde calidad visible. **El original no se conserva.**
- Productos, banners del hero, pop-up promocional y fotos de revisores siguen guardando el original (sin cambios).
- Las imágenes ya subidas antes de este cambio no se tocan.
- Borrado: una reseña borrada desde el admin borra su foto; una subida que no termina en reseña guardada se borra al instante; reemplazar o borrar la imagen de un kit/combo borra la anterior. Si Cloudinary falla al borrar, la foto queda huérfana (no se reintenta).

---

## 36. Ajustes de categorías, kits, cupones y compatibilidades

Rama `fix/ajustes-categorias-kits-cupones`. Un commit por punto.

### 36.1 FAQ "¿Qué es H2R?"

La pregunta frecuente se llama ahora "¿Qué es H2R?" y explica que H2R ONLINE STORE tiene punto físico en Bucaramanga
(Carrera 21 #21-58), envía a toda Colombia, solo tiene una web oficial (www.tiendah2r.com) y solo indica compatibilidad verificada.

### 36.2 Menú de categorías visible dentro del catálogo

En `/catalogo*` la barra superior ahora conserva el acceso a las categorías: botón "Categorías" con mega menú en escritorio y
hamburguesa en móvil (antes solo estaban fuera del catálogo). El mega menú y el menú móvil son los mismos en ambos layouts.

### 36.3 Categoría "Mantenimiento" en Aceites

Aceites tiene una nueva subcategoría **Mantenimiento** (menú de escritorio, móvil, filtro del catálogo y sitemap). Se crea con la migración `20261211000000_category_aceites_mantenimiento`.

### 36.4 "Filtros de aire de alto flujo" en Repuestos

La categoría pasa de Accesorios a **Repuestos** con el nombre "Filtros de aire de alto flujo". Los productos y la URL (`/catalogo?category=filtros-de-aire`) no cambian.

### 36.5 "Balineras" y "Kit de arrastre" en Repuestos

Repuestos suma las subcategorías **Balineras** y **Kit de arrastre**.

### 36.6 "Conectores" en Sistema Eléctrico

La categoría **Conectores** pasa de Repuestos a Sistema Eléctrico. Sus productos y su URL no cambian.

### 36.7 "CarPlay" reemplaza a "Balaclavas" en el menú

El menú de Accesorios muestra **CarPlay** en lugar de Balaclavas. Balaclavas no se elimina: la categoría y sus productos siguen existiendo (accesibles por búsqueda y por el filtro del catálogo).

### 36.8 Compatibilidades: crear el modelo desde el producto

En el editor de compatibilidades de un producto, el modelo se busca escribiendo (marca + modelo). Si no existe, "Crear «…» como modelo nuevo"
lo da de alta al momento (con su marca si es nueva) y lo deja seleccionado. Cilindraje y años quedan vacíos hasta completarlos en
`/admin/compatibilidades`. Un modelo que ya existe no se vuelve a crear (se selecciona).

### 36.9 Los cupones no aplican a kits ni combos

Las unidades que forman un kit/combo completo ya tienen su descuento (§35.3), así que ningún cupón las toca: el descuento del cupón se
calcula solo sobre los productos sueltos. Si el carrito solo tiene kits/combos, el cupón responde que no aplica. La regla vive en el dominio
(`ValidateCoupon` con `bundledQuantity`) y el servidor la recalcula al crear el pedido; el checkout lo avisa junto al campo del cupón.

### 36.10 Ficha de kit: cuadro arriba, "Incluye" abajo

En `/kits/[slug]` el cuadro de compra (precio y botón) va justo bajo el título; la lista de productos que incluye queda debajo.

### 36.11 Kits y combos con la información de un producto

`/kits/[slug]` y `/combos/[slug]` muestran ahora entrega estimada, costo de envío a la ciudad del comprador (cotiza todos los productos del
kit), beneficios, política de envíos / cambios / medios de pago / garantía y un botón para compartir y **copiar el enlace**.

### 36.12 Reseñas de kits y combos (backend)

Tabla `KitReview` y endpoints `POST /kit-reviews` (público) y `GET|DELETE /admin/kit-reviews` (ADMIN). Misma mecánica que las reseñas de producto
(§35.4): se publican al instante, una por correo y kit, correo privado, foto opcional, Turnstile y límite por IP. Requiere
`prisma migrate deploy` (migración `20261211000500_kit_reviews`).

### 36.13 Reseñas en kits y combos (tienda y admin)

Las fichas de kits y combos tienen su sección "Reseñas de clientes" con formulario propio. Si el kit aún no tiene reseñas, se muestran las de los
productos que incluye (con aviso); en cuanto tenga una propia, solo se ven las del kit. El admin las gestiona en `/admin/resenas` → pestaña
"Kits y combos".

### 36.14 Subcategorías del menú ordenadas por longitud

En el mega menú de escritorio y en el menú móvil, las subcategorías de cada categoría padre se muestran de la más larga (arriba) a la más
corta (abajo), según el número de caracteres del nombre; a igual longitud, en orden alfabético. El orden se calcula en `Navbar.tsx`
(`sortByNameLength`), así que una subcategoría nueva queda en su lugar sin acomodarla a mano. El orden de las categorías padre no cambia.

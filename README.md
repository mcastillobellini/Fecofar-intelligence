# FECOFAR Intelligence

Sistema de gerencia comercial y analítica de ventas para droguería.
Stack: **Next.js 15 + React 19 + TypeScript + Tailwind + Supabase**.

## Funcionalidades principales
- Base de clientes por zona (15, 16, 17, 36, 39, 43)
- Carga de ventas del ejercicio (julio–junio) por zona, con historial de cargas
- Objetivos mensuales editables y % de cumplimiento por zona
- Importación de consumos históricos
- Carga de listas de precios
- Ventas por grupo terapéutico y comparativo por zona
- Control de inactividad de clientes

## Puesta en marcha
```bash
npm install
cp .env.example .env.local      # en Windows: copy .env.example .env.local
# completar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```
Abrir http://localhost:3000

> Las credenciales de Supabase **no** están en el repo. Pedíselas al responsable del proyecto.
> Sin estas variables la app funciona en modo demo (guarda en `localStorage`).

## Base de datos (Supabase)
Ejecutar en el SQL Editor, en este orden:
1. `supabase/schema.sql`
2. `supabase/migrations/002_gerencia_comercial.sql`
3. `supabase/migrations/003_vendedor_origen.sql`
4. `supabase/migrations/004_base_clientes_zona_vendedor.sql`

## Estructura
```
app/          rutas Next.js (dashboard, login)
components/   módulos de UI (DashboardClient, importaciones, reportes)
lib/          parsers de Excel, analítica, precios, cliente Supabase
supabase/     esquema y migraciones SQL
```

## Trabajo en equipo
- `main` es la rama estable. Cada cambio en una rama propia (`feature/...`, `fix/...`) y se integra por Pull Request.
- Antes de empezar: `git pull`. Nunca subir `.env.local` ni `node_modules`.

## Pendiente
- Consumos históricos del ejercicio 2025-2026
- Objetivos mensuales de las zonas faltantes
- Fase 1: Vademécum, Zonas y Vendedores como entidades propias en la base

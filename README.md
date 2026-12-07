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

## Requisitos previos
- **Node.js 20 LTS** (mínimo 18.18): https://nodejs.org — verificar con `node -v`
- **Git**: https://git-scm.com — verificar con `git --version`
- Acceso al repo en GitHub (invitación como colaborador)
- Un editor, recomendado **VS Code**

## Instalación paso a paso
```bash
# 1. Clonar el repo
git clone https://github.com/mcastillobellini/Fecofar-intelligence.git
cd Fecofar-intelligence

# 2. Instalar dependencias
npm install

# 3. Crear el archivo de credenciales
cp .env.example .env.local        # en Windows (CMD): copy .env.example .env.local
```
Abrir `.env.local` y completar:
```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```
> Las credenciales **no** están en el repo: pedíselas a Mauricio por privado.
> Sin ellas la app arranca en modo demo (guarda en `localStorage` y no ve los datos reales).

```bash
# 4. Levantar la app
npm run dev
```
Abrir http://localhost:3000

## Base de datos (Supabase)
**Si usás el mismo proyecto de Supabase que Mauricio, no corras nada**: la base ya está creada y con datos.

Solo para montar un proyecto de Supabase **nuevo y vacío**, ejecutar en el SQL Editor, en este orden:
1. `supabase/schema.sql`
2. `supabase/migrations/002_gerencia_comercial.sql`
3. `supabase/migrations/003_vendedor_origen.sql`
4. `supabase/migrations/004_base_clientes_zona_vendedor.sql`

Cambios nuevos a la base: agregar un archivo numerado en `supabase/migrations/` (ej. `005_...sql`) y avisar antes de ejecutarlo, porque la base es compartida.

## Problemas comunes
- **La app muestra datos de demo** → falta `.env.local` o tiene mal las claves. Después de editarlo, cortar (`Ctrl+C`) y volver a correr `npm run dev`.
- **`npm` no se reconoce** → instalar Node.js y reabrir la terminal.
- **Puerto 3000 ocupado** → `npm run dev -- -p 3001`
- **`npm run build` falla por tipos en `lib/analytics.ts`** → error conocido y pendiente; `npm run dev` funciona igual.

## Estructura
```
app/          rutas Next.js (dashboard, login)
components/   módulos de UI (DashboardClient, importaciones, reportes)
lib/          parsers de Excel, analítica, precios, cliente Supabase
supabase/     esquema y migraciones SQL
```

## Trabajo en equipo
`main` es la rama estable: no se trabaja directo sobre ella.
```bash
git checkout main
git pull                              # traer lo último
git checkout -b feature/nombre-cambio # rama nueva para el cambio
# ...trabajar...
git add -A
git commit -m "Descripción del cambio"
git push -u origin feature/nombre-cambio
```
Después, en GitHub, abrir un **Pull Request** hacia `main` para que el otro lo revise.
Nunca subir `.env.local` ni `node_modules` (el `.gitignore` ya los excluye).

## Pendiente
- Consumos históricos del ejercicio 2025-2026
- Objetivos mensuales de las zonas faltantes
- Fase 1: Vademécum, Zonas y Vendedores como entidades propias en la base

// Genera el set de datos de ejemplo de FECOFAR Intelligence en
// public/datos-ejemplo/. Todo es inventado y determinista (semilla fija):
// volver a correrlo produce exactamente los mismos archivos.
//
// Uso: npm run datos:ejemplo
//
// Cubre: 6 zonas, consumo histórico del ejercicio 2025-2026 completo y de
// julio a noviembre de 2026, partes diarios del 1 al 7 de diciembre de 2026,
// base de clientes con prospectos "ALTA n" repetidos entre zonas, clientes
// dados de baja en la base, bajas manuales, clientes en cada nivel de
// inactividad, listas de precios y objetivos por zona.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

const DIR = path.resolve(process.cwd(), 'public/datos-ejemplo');
mkdirSync(DIR, { recursive: true });

// --- Azar determinista -----------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261207);
const entre = (min, max) => min + Math.floor(rnd() * (max - min + 1));
const elegir = (lista) => lista[Math.floor(rnd() * lista.length)];

// --- Fechas como número de serie de Excel (sin zona horaria) --------------
const serie = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
const celdaFecha = (y, m, d, z = 'dd/mm/yyyy') => ({ t: 'n', v: serie(y, m, d), z });
const MES_TXT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

// --- Catálogo ----------------------------------------------------------------
const LINEAS = [
  ['ANTIHIPERGLUCEMIANTES', [[1101, 'METFORMINA 850 MG X 60 COMP', 9800], [1102, 'GLIMEPIRIDA 4 MG X 30 COMP', 14200]]],
  ['ANTIHIPERTENSIVOS Y ANTIANGINOSOS', [[1201, 'ENALAPRIL 10 MG X 60 COMP', 8600], [1202, 'LOSARTAN 50 MG X 30 COMP', 11900], [1203, 'AMLODIPINA 5 MG X 30 COMP', 7900]]],
  ['ANTIAGREGANTE PLAQUETARIO', [[1301, 'CLOPIDOGREL 75 MG X 28 COMP', 18400]]],
  ['HIPOLIPEMIANTES', [[1401, 'ATORVASTATINA 20 MG X 30 COMP', 15600], [1402, 'ROSUVASTATINA 10 MG X 30 COMP', 21300]]],
  ['ANALGESICOS', [[1501, 'IBUPROFENO 600 MG X 20 COMP', 6400], [1502, 'PARACETAMOL 1 G X 20 COMP', 5200]]],
  ['ANTIBIOTICOS', [[1601, 'AMOXICILINA 500 MG X 16 CAPS', 9100]]],
];
const HOSPITALARIOS = [[2101, 'SOLUCION FISIOLOGICA 500 ML', 3900], [2102, 'HEPARINA 5000 UI X 25 AMP', 46800]];
const PRODUCTOS = [...LINEAS.flatMap(([, ps]) => ps), ...HOSPITALARIOS].map(([codigo, detalle, precioDic]) => ({ codigo, detalle, precioDic }));

// Precio de un producto en un mes: la lista de diciembre 2026 descontada
// un 2 % por mes hacia atrás (inflación de juguete).
function precioEn(producto, y, m) {
  const mesesAtras = (2026 - y) * 12 + (12 - m);
  return Math.round(producto.precioDic / Math.pow(1.02, mesesAtras));
}

// --- Zonas y clientes --------------------------------------------------------
const ZONAS = [
  { zona: '15', vendedor: 'Paz, Lucía', localidad: 'Rosario', ritmoDic: 1.15 },
  { zona: '16', vendedor: 'Romero, Martín', localidad: 'Santa Fe', ritmoDic: 1.0 },
  { zona: '17', vendedor: 'Sosa, Carla', localidad: 'Paraná', ritmoDic: 0.8 },
  { zona: '36', vendedor: 'Ibarra, Nicolás', localidad: 'Córdoba', ritmoDic: 1.07 },
  { zona: '39', vendedor: 'Funes, Valeria', localidad: 'Villa María', ritmoDic: 0.9 },
  { zona: '43', vendedor: 'Arce, Tomás', localidad: 'Río Cuarto', ritmoDic: null }, // sin objetivo en diciembre
];
const NOMBRES = ['del Centro', 'San Martín', 'Belgrano', 'del Parque', 'Moreno', 'La Estación', 'del Sol', 'Rivadavia', 'Plaza', 'Mitre', 'del Puerto', 'Alem', 'Sarmiento', 'Las Heras'];

// Perfil de compra por número de cliente dentro de la zona (k = 1..14):
//  1-8 compran todos los meses · 9 deja de comprar después de sep-2026
//  (3 meses sin compra: "Alto") · 10 después de oct-2026 (2 meses:
//  "Atención") · 11 después de may-2026 (6+: "Crítico") · 12 deja de
//  comprar después de jun-2026 y tiene baja manual · 13 está "NO activo" en
//  la base y no compra en el ejercicio actual · 14 compra un mes sí y otro no.
function compraEn(k, y, m) {
  const idx = y * 12 + m;
  const hasta = (yy, mm) => idx <= yy * 12 + mm;
  if (k <= 8) return true;
  if (k === 9) return hasta(2026, 9);
  if (k === 10) return hasta(2026, 10);
  if (k === 11) return hasta(2026, 5);
  if (k === 12) return hasta(2026, 6);
  if (k === 13) return hasta(2026, 3);
  if (k === 14) return idx % 2 === 0;
  return false;
}

const clientes = [];
ZONAS.forEach((z, zi) => {
  for (let k = 1; k <= 14; k += 1) {
    clientes.push({
      zona: z.zona,
      k,
      nro: `${z.zona}0${String(k).padStart(2, '0')}`,
      razon: `FARMACIA ${NOMBRES[k - 1].toUpperCase()} ${z.zona}`,
      localidad: z.localidad,
      vendedor: z.vendedor,
      activo: k !== 13,
      cuit: `30-${70000000 + zi * 1000 + k}-${(k + zi) % 10}`,
    });
  }
  // Prospectos: el mismo "número" ALTA 1 / ALTA 2 en todas las zonas.
  clientes.push({ zona: z.zona, k: 'A1', nro: 'ALTA 1', razon: `FARMACIA NUEVA ${z.localidad.toUpperCase()}`, localidad: z.localidad, vendedor: z.vendedor, activo: true, cuit: '' });
  clientes.push({ zona: z.zona, k: 'A2', nro: 'ALTA 2', razon: `FARMACIA PROSPECTO ${z.zona}`, localidad: z.localidad, vendedor: z.vendedor, activo: true, cuit: '' });
});

function compraProspecto(c, y, m) {
  const idx = y * 12 + m;
  if (c.k === 'A1') return idx >= 2026 * 12 + 9; // compra desde septiembre 2026
  if (c.k === 'A2') return ['15', '36'].includes(c.zona) && idx >= 2026 * 12 + 11; // solo en 2 zonas
  return false;
}
const compra = (c, y, m) => (typeof c.k === 'number' ? compraEn(c.k, y, m) : compraProspecto(c, y, m));

// --- Consumo histórico -------------------------------------------------------
const MESES_25_26 = Array.from({ length: 12 }, (_, i) => ({ y: i < 6 ? 2025 : 2026, m: ((6 + i) % 12) + 1 }));
const MESES_26_27 = Array.from({ length: 5 }, (_, i) => ({ y: 2026, m: 7 + i }));

const manifiesto = { partesDiarios: [], historicos: [], base: 'BASE_CLIENTES.xlsx', precios: [], objetivos: 'objetivos.json', bajasManuales: [] };
const ventaMensual = new Map(); // `${zona}::${periodo}` -> neto

function escribir(nombre, wb) {
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  writeFileSync(path.join(DIR, nombre), buf);
}

function hojaDesdeAoa(aoa) {
  const ws = XLSX.utils.aoa_to_sheet(aoa.map((row) => row.map((v) => (v && typeof v === 'object' ? null : v))));
  // Las celdas de fecha se escriben a mano como número de serie con formato.
  aoa.forEach((row, r) => row.forEach((v, c) => {
    if (v && typeof v === 'object') ws[XLSX.utils.encode_cell({ r, c })] = v;
  }));
  return ws;
}

function lineasDelMes(c) {
  const cant = entre(1, 3);
  const vistos = new Set();
  const out = [];
  while (out.length < cant) {
    const p = elegir(PRODUCTOS);
    if (vistos.has(p.codigo)) continue;
    vistos.add(p.codigo);
    out.push({ p, uds: entre(4, 18) });
  }
  return out;
}

ZONAS.forEach((z) => {
  const delaZona = clientes.filter((c) => c.zona === z.zona);
  [['2025-2026', MESES_25_26], ['2026-2027', MESES_26_27]].forEach(([ejercicio, meses]) => {
    const textoMes = z.zona === '43';
    const aoa = [['ZONA', 'VENDEDOR', 'MES', 'CLIENTE N°', 'CLIENTE', 'PROD. N°', 'DETALLE', 'UDS. FACT.', '$ FACT.']];
    meses.forEach(({ y, m }) => {
      delaZona.filter((c) => compra(c, y, m)).forEach((c) => {
        lineasDelMes(c).forEach(({ p, uds }) => {
          const importe = uds * precioEn(p, y, m);
          const mes = textoMes ? `${MES_TXT[m - 1]}-${String(y).slice(2)}` : celdaFecha(y, m, 1, 'mmm-yy');
          aoa.push([z.zona, z.vendedor, mes, c.nro, c.razon, p.codigo, p.detalle, uds, importe]);
          const key = `${z.zona}::${y}-${String(m).padStart(2, '0')}`;
          ventaMensual.set(key, (ventaMensual.get(key) ?? 0) + importe);
        });
      });
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, hojaDesdeAoa(aoa), `Z${z.zona}`);
    const nombre = `${z.zona}_CONSUMO_${ejercicio}.xlsx`;
    escribir(nombre, wb);
    manifiesto.historicos.push({ archivo: nombre, zona: z.zona, ejercicio });
  });
});

// --- Partes diarios de diciembre 2026 ---------------------------------------
const DIAS_DIC = [1, 2, 3, 4, 7];
const ventaDic = new Map();
const lpVigente = [['CODIGO', 'DESCRIPCION', '', 'PRECIO']].concat(PRODUCTOS.map((p) => [p.codigo, p.detalle, '', p.precioDic]));

ZONAS.forEach((z) => {
  const compradores = clientes.filter((c) => c.zona === z.zona && compra(c, 2026, 12));
  DIAS_DIC.forEach((dia) => {
    const wb = XLSX.utils.book_new();
    const cantPedidos = entre(1, 2) + (z.ritmoDic && z.ritmoDic > 1 ? 1 : 0);
    const usados = new Set();
    for (let n = 1; n <= cantPedidos; n += 1) {
      let c = elegir(compradores);
      while (usados.has(c.nro) && usados.size < compradores.length) c = elegir(compradores);
      usados.add(c.nro);
      const conCuenta = rnd() < 0.4;
      const aoa = Array.from({ length: 30 }, () => Array(16).fill(''));
      aoa[6][0] = c.nro; // A7
      aoa[6][2] = c.razon; // C7
      aoa[6][11] = celdaFecha(2026, 12, dia); // L7
      aoa[6][14] = z.zona; // O7
      if (conCuenta) aoa[12][8] = `D-${4400 + entre(1, 99)}`; // I13
      aoa[20][0] = 'COD'; aoa[20][1] = 'FAC'; aoa[20][2] = 'REFERENCIA'; aoa[20][4] = 'PRECIO';
      const productos = [];
      while (productos.length < 3) {
        const p = elegir(PRODUCTOS);
        if (!productos.includes(p)) productos.push(p);
      }
      productos.forEach((p, i) => {
        const fila = 22 + (i < 2 ? i : 0);
        const col = i < 2 ? 0 : 8; // dos renglones a la izquierda, uno a la derecha
        const uds = entre(2, 8);
        const conPrecio = rnd() < 0.5;
        aoa[fila][col] = p.codigo;
        aoa[fila][col + 1] = uds;
        aoa[fila][col + 2] = p.detalle;
        if (conPrecio) aoa[fila][col + 4] = p.precioDic;
        const neto = p.precioDic * uds * (conCuenta ? 0.93 : 1);
        ventaDic.set(z.zona, (ventaDic.get(z.zona) ?? 0) + neto);
      });
      XLSX.utils.book_append_sheet(wb, hojaDesdeAoa(aoa), `PEDIDO ${n}`);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lpVigente), 'LP VIGENTE');
    const fecha = `2026-12-${String(dia).padStart(2, '0')}`;
    const nombre = `PARTE_DIARIO_Z${z.zona}_${fecha}.xlsx`;
    escribir(nombre, wb);
    manifiesto.partesDiarios.push({ archivo: nombre, zona: z.zona, fechaCarga: fecha });
  });
});

// --- Base de clientes --------------------------------------------------------
const base = [['N° Cliente', 'Razón Social', 'Vendedor', 'Domicilio', 'Código Postal', 'Localidad', 'Provincia', 'Teléfono', 'CUIT', 'Zona', 'Activo']];
clientes.forEach((c, i) => {
  // Un cliente con la zona escrita con cero adelante, como llega a veces.
  const zonaEscrita = c.zona === '39' && c.k === 5 ? '039' : c.zona;
  base.push([c.nro, c.razon, c.vendedor, `Calle ${100 + i}`, String(2000 + i), c.localidad, ['36', '39', '43'].includes(c.zona) ? 'Córdoba' : c.zona === '17' ? 'Entre Ríos' : 'Santa Fe', `0341-4${String(100000 + i * 37).slice(-6)}`, c.cuit, zonaEscrita, c.activo ? 'SI' : 'NO']);
});
{
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(base), 'Clientes');
  escribir('BASE_CLIENTES.xlsx', wb);
}
manifiesto.bajasManuales = ZONAS.map((z) => ({ nroCliente: `${z.zona}012`, zona: z.zona, motivo: 'Cerró el local' }));

// --- Listas de precios: una por mes, de julio a diciembre 2026 --------------
// La vigente es la de diciembre (la última). Las anteriores, con el 2 % mensual
// de precioEn, sirven para que el Balance comercial muestre la actualización
// de la deuda por aumento de lista.
const MESES_LISTA = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
for (let m = 7; m <= 12; m += 1) {
  const periodo = `2026-${String(m).padStart(2, '0')}`;
  const titulo = `${MESES_LISTA[m - 1]} 2026`;
  {
    const aoa = [[`LISTA DE PRECIOS ESTUCHADOS - ${titulo}`], ['EAN', 'COD', 'DESCRIPCION', '', '', '', '', 'PVP', 'DROG. S/IVA']];
    LINEAS.forEach(([linea, productos]) => {
      aoa.push([linea]);
      productos.forEach(([codigo, detalle, precioDic]) => {
        const precio = precioEn({ precioDic }, 2026, m);
        aoa.push([7790000000000 + codigo, codigo, detalle, '', '', '', '', Math.round(precio * 1.6), precio]);
      });
    });
    aoa.push(['WWW.FECOFAR.COM.AR']);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Estuchados');
    escribir(`LISTA_ESTUCHADOS_${periodo}.xlsx`, wb);
    manifiesto.precios.push({ archivo: `LISTA_ESTUCHADOS_${periodo}.xlsx`, categoria: 'estuchados', periodo });
  }
  {
    const aoa = [[`LISTA DE PRECIOS HOSPITALARIOS - ${titulo}`], ['EAN', 'COD', 'DESCRIPCION', '', '', 'PVP', 'DROG. S/IVA']];
    HOSPITALARIOS.forEach(([codigo, detalle, precioDic]) => {
      const precio = precioEn({ precioDic }, 2026, m);
      aoa.push([7790000000000 + codigo, codigo, detalle, '', '', Math.round(precio * 1.5), precio]);
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Hospitalarios');
    escribir(`LISTA_HOSPITALARIOS_${periodo}.xlsx`, wb);
    manifiesto.precios.push({ archivo: `LISTA_HOSPITALARIOS_${periodo}.xlsx`, categoria: 'hospitalarios', periodo });
  }
}

// --- Objetivos por zona (ejercicio 2026-2027) --------------------------------
// Diciembre se calcula para que cada zona quede en un estado distinto al
// 7/12 (5 de 23 días hábiles): adelantada, en ritmo, atrasada... y la 43
// sin objetivo cargado.
const RITMO_7_DIC = 5 / 23;
const redondear = (v) => Math.round(v / 50000) * 50000;
const objetivos = {};
ZONAS.forEach((z) => {
  const promedio = MESES_25_26.reduce((acc, { y, m }) => acc + (ventaMensual.get(`${z.zona}::${y}-${String(m).padStart(2, '0')}`) ?? 0), 0) / 12;
  for (let i = 0; i < 12; i += 1) {
    const y = i < 6 ? 2026 : 2027;
    const m = ((6 + i) % 12) + 1;
    const periodo = `${y}-${String(m).padStart(2, '0')}`;
    if (periodo === '2026-12') {
      if (z.ritmoDic) objetivos[`${z.zona}::${periodo}`] = redondear((ventaDic.get(z.zona) ?? 0) / (RITMO_7_DIC * z.ritmoDic));
      continue;
    }
    const real = ventaMensual.get(`${z.zona}::${periodo}`);
    objetivos[`${z.zona}::${periodo}`] = redondear((real ?? promedio) * (0.95 + rnd() * 0.15));
  }
});
writeFileSync(path.join(DIR, 'objetivos.json'), `${JSON.stringify(objetivos, null, 2)}\n`);
writeFileSync(path.join(DIR, 'manifiesto.json'), `${JSON.stringify(manifiesto, null, 2)}\n`);

console.log(`Listo: ${manifiesto.historicos.length} históricos, ${manifiesto.partesDiarios.length} partes diarios, ${clientes.length} clientes en la base, ${manifiesto.precios.length} listas, ${Object.keys(objetivos).length} objetivos.`);

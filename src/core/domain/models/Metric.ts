/**
 * Domain Model: Metric
 * Key performance and engineering benchmarks.
 */

export interface PerformanceMetric {
  id: string;
  value: string;
  numericSuffix?: string;
  label: string;
  context: string;
  highlightColor?: string;
}

export const RACING_METRICS: PerformanceMetric[] = [
  {
    id: 'dyno-tested',
    value: '100%',
    label: 'Testado en Banco Dyno',
    context: 'Calibración a más de 14.500 RPM bajo carga térmica',
  },
  {
    id: 'thermal-resistance',
    value: '950°C',
    label: 'Tolerancia Térmica',
    context: 'Aleaciones de grado aeroespacial resistentes a shock calórico',
  },
  {
    id: 'mechanical-tolerance',
    value: '±0.02mm',
    label: 'Tolerancia Mecánica CNC',
    context: 'Ajuste milimétrico para componentes de motor de carreras',
  },
  {
    id: 'fast-shipping',
    value: '24h',
    label: 'Despacho a Boxes y Talleres',
    context: 'Logística exprés para no perder ninguna tanda en pista',
  },
];

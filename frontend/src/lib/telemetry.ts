import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';
import { scheduleIdleTask } from './idleTask';

const metricQueue: Metric[] = [];
let scheduled = false;

function flushMetrics(): void {
  scheduled = false;
  if (metricQueue.length === 0) return;
  const batch = metricQueue.splice(0, metricQueue.length);
  if (import.meta.env.DEV) {
    console.debug('[SWAYA Telemetry]', batch.map((m) => ({ name: m.name, value: Math.round(m.value) })));
  }
}

function enqueueMetric(metric: Metric): void {
  metricQueue.push(metric);
  if (!scheduled) {
    scheduled = true;
    scheduleIdleTask(flushMetrics, 2000);
  }
}

export function initWebVitals(): void {
  onLCP(enqueueMetric);
  onINP(enqueueMetric);
  onCLS(enqueueMetric);
}

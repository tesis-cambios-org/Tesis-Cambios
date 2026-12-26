import { createApp } from './app.js';
import { readConfig } from './infrastructure/config.js';
import { loadEnvironment } from './infrastructure/environment.js';
import { createAuthRuntime } from './modules/auth/auth.js';
import { AgendaRepository } from './modules/appointments/repository.js';
import { createAgendaDelivery } from './modules/appointments/delivery.js';
import { ClinicalRepository } from './modules/clinical/repository.js';
import { ClinicalUseCases } from './modules/clinical/use-cases.js';

loadEnvironment();
const config = readConfig();
const runtime = createAuthRuntime(config);
const app = createApp({
  mode: config.NODE_ENV,
  logger: { level: config.LOG_LEVEL },
  auth: runtime,
});

if (runtime) {
  const agenda = new AgendaRepository(runtime.pool, config);
  const deliver = createAgendaDelivery(runtime.pool, config);
  const clinical = new ClinicalUseCases(new ClinicalRepository(runtime.pool));
  let running: Promise<void> | undefined;
  const tick = () => {
    if (running) return;
    running = agenda
      .maintain()
      .then(() => clinical.maintain())
      .then(deliver)
      .catch(() => {
        app.log.error('No se pudo completar el mantenimiento de agenda; se reintentará.');
      })
      .finally(() => {
        running = undefined;
      });
  };
  app.addHook('onReady', async () => {
    tick();
  });
  const timer = setInterval(tick, 30_000);
  timer.unref();
  app.addHook('preClose', async () => {
    clearInterval(timer);
    await running;
  });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close();
  });
}
try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppConfigService } from './config/env.config.js';

async function bootstrap() {
  const aiOnly = process.argv.includes('--ai-only');
  const appModule = aiOnly ? (await import('./ai-only.module.js')).AiOnlyModule : (await import('./app.module.js')).AppModule;
  const app = await NestFactory.create<NestExpressApplication>(appModule);
  const config = app.get(AppConfigService);

  app.disable('x-powered-by');
  app.enableShutdownHooks();
  app.useBodyParser('json', { limit: '256kb' });
  app.enableCors({
    origin: config.frontendUrl,
    credentials: true,
  });
  app.setGlobalPrefix('api');
  if (aiOnly) {
    const server = app.getHttpAdapter().getInstance() as import('express').Express;
    server.use((request, response, next) => {
      if (request.path.startsWith('/api/v1/health') || request.path === '/api/v1/ai/conversation' ||
          (request.method === 'GET' && (request.path === '/api/v1/songs' || request.path.startsWith('/api/v1/music/')))) return next();
      response.status(503).json({ error: { code: 'AI_ONLY', message: 'Chức năng này cần backend đầy đủ.' } });
    });
  }

  const port = config.port;
  if (aiOnly) await app.listen(port, '127.0.0.1');
  else await app.listen(port);
  console.log(`🚀 NestJS Backend running at: http://localhost:${port}/api`);
  console.log(`📘 OpenAPI Swagger Docs at: http://localhost:${port}/api/docs`);
}
await bootstrap();

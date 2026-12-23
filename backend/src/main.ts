import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  try {
    console.log('Starting Astrix backend...');

    const app = await NestFactory.create(AppModule);

    app.enableCors({ origin: true, credentials: true });

    const port = Number(process.env.PORT ?? 3001);
    const host = '0.0.0.0';

    await app.listen(port, host);

    console.log(`Astrix backend listening at http://${host}:${port}`);
  } catch (error) {
    console.error('BACKEND STARTUP FAILED:', error);
    process.exit(1);
  }
}

void bootstrap();

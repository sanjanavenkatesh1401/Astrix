
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  try {
    console.log('Starting Astrix backend...');

    const app = await NestFactory.create(AppModule);

    app.enableCors();

    const port = 3001;

    await app.listen(port, '127.0.0.1');

    console.log(`Astrix backend listening at http://127.0.0.1:${port}`);
  } catch (error) {
    console.error('BACKEND STARTUP FAILED:', error);
    process.exit(1);
  }
}

void bootstrap();

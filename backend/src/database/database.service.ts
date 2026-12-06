
import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { Pool } from 'pg';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private pool: Pool;

  constructor(private configService: ConfigService) {
    this.pool = new Pool({
      host: '::1',
      port: 5432,
      user: 'postgres',
      password: this.configService.get<string>('DB_PASSWORD'),
      database: 'asset_management_db',
    });
  }

  async onModuleInit() {
    const result = await this.pool.query(`
      SELECT
        current_database() AS database_name,
        (SELECT oid FROM pg_database
         WHERE datname = current_database()) AS database_oid,
        (SELECT COUNT(*)
         FROM information_schema.tables
         WHERE table_schema = 'public') AS total_tables
    `);

    console.log('DATABASE CONNECTION CHECK:', result.rows[0]);
    console.log('PostgreSQL connected successfully!');
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  getPool(): Pool {
    return this.pool;
  }
}

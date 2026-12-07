import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { SubscriptionPlansModule } from './subscription-plans/subscription-plans.module';


@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    OrganizationsModule,
    UsersModule,
    RolesModule,
    SubscriptionPlansModule,
    
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
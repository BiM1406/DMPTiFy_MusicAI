import { Module } from '@nestjs/common';
import { JamController } from './jam.controller.js';
import { JamService } from './jam.service.js';
import { PersistentJamService } from './persistent-jam.service.js';

@Module({
  controllers: [JamController],
  providers: [JamService, PersistentJamService],
  exports: [JamService],
})
export class JamModule {}

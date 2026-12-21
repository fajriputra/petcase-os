import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { StockReservationsController } from './stock-reservations.controller';
import { StockReservationsService } from './stock-reservations.service';

@Module({
  controllers: [InventoryController, StockReservationsController],
  providers: [InventoryService, StockReservationsService],
  exports: [InventoryService, StockReservationsService],
})
export class InventoryModule {}

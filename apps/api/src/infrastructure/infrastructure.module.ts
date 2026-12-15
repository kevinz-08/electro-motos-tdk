import { Module } from '@nestjs/common'
import { PrismaModule } from './database/prisma.module'
import {
  COUPON_REPOSITORY,
  REVIEW_REPOSITORY,
  KIT_REVIEW_REPOSITORY,
  PRODUCT_REPOSITORY,
  PRODUCT_DESCRIPTION_REPOSITORY,
  ORDER_REPOSITORY,
  USER_REPOSITORY,
  INVENTORY_REPOSITORY,
  PAYMENT_SERVICE,
  SHIPMENT_REPOSITORY,
  VENDELO_SHIPPING_PORT,
  ALERT_NOTIFICATION_PORT,
  MOTORCYCLE_REPOSITORY,
  FITMENT_REPOSITORY,
  CROSS_SELL_REPOSITORY,
  KIT_REPOSITORY,
  TECHNICAL_REVIEWER_REPOSITORY,
  MAINTENANCE_GUIDE_REPOSITORY,
  OEM_REFERENCE_REPOSITORY,
  ARTICLE_REPOSITORY,
} from './injection-tokens'
import { PrismaCouponRepository } from './repositories/PrismaCouponRepository'
import { PrismaProductRepository } from './repositories/PrismaProductRepository'
import { PrismaStockSyncRepository } from './repositories/PrismaStockSyncRepository'
import { SyncFileParserService } from './services/SyncFileParserService'
import { PrismaProductDescriptionRepository } from './repositories/PrismaProductDescriptionRepository'
import { PrismaOrderRepository } from './repositories/PrismaOrderRepository'
import { PrismaUserRepository } from './repositories/PrismaUserRepository'
import { PrismaShipmentRepository } from './repositories/PrismaShipmentRepository'
import { WompiService } from './services/WompiService'
import { MercadoPagoService } from './services/MercadoPagoService'
import { ResendEmailService } from './services/ResendEmailService'
import { CloudinaryService } from './services/CloudinaryService'
import { EmailQueueService } from './services/EmailQueueService'
import { ReviewImageStorageService } from './services/ReviewImageStorageService'
import { TurnstileService } from './services/TurnstileService'
import { PrismaReviewRepository } from './repositories/PrismaReviewRepository'
import { PrismaKitReviewRepository } from './repositories/PrismaKitReviewRepository'
import { PrismaCrossSellRepository } from './repositories/PrismaCrossSellRepository'
import { PrismaKitRepository } from './repositories/PrismaKitRepository'
import { PrismaTechnicalReviewerRepository } from './repositories/PrismaTechnicalReviewerRepository'
import { PrismaMaintenanceGuideRepository } from './repositories/PrismaMaintenanceGuideRepository'
import { PrismaArticleRepository } from './repositories/PrismaArticleRepository'
import { VendeloHttpClient } from './services/VendeloHttpClient'
import { VendeloService } from './services/VendeloService'
import { VendeloOrderQueueService } from './services/VendeloOrderQueueService'
import { LogAlertNotificationService } from './services/LogAlertNotificationService'
import { WompiReconciliationService } from './services/WompiReconciliationService'
import { ExpiredOrdersCleanupService } from './services/ExpiredOrdersCleanupService'
import { IndexNowService } from './services/IndexNowService'
import { StorefrontCacheService } from './services/StorefrontCacheService'
import {
  PrismaFitmentRepository,
  PrismaMotorcycleRepository,
  PrismaOemReferenceRepository,
} from './repositories/PrismaMotorcycleRepository'

@Module({
  imports: [PrismaModule],
  providers: [
    { provide: COUPON_REPOSITORY,              useClass: PrismaCouponRepository },
    { provide: REVIEW_REPOSITORY,              useClass: PrismaReviewRepository },
    { provide: KIT_REVIEW_REPOSITORY,          useClass: PrismaKitReviewRepository },
    { provide: PRODUCT_REPOSITORY,             useClass: PrismaProductRepository },
    { provide: INVENTORY_REPOSITORY,           useClass: PrismaStockSyncRepository },
    SyncFileParserService,
    { provide: PRODUCT_DESCRIPTION_REPOSITORY, useClass: PrismaProductDescriptionRepository },
    { provide: ORDER_REPOSITORY,               useClass: PrismaOrderRepository },
    { provide: USER_REPOSITORY,                useClass: PrismaUserRepository },
    { provide: SHIPMENT_REPOSITORY,            useClass: PrismaShipmentRepository },
    { provide: VENDELO_SHIPPING_PORT,          useClass: VendeloService },
    { provide: MOTORCYCLE_REPOSITORY,          useClass: PrismaMotorcycleRepository },
    { provide: FITMENT_REPOSITORY,             useClass: PrismaFitmentRepository },
    { provide: CROSS_SELL_REPOSITORY,          useClass: PrismaCrossSellRepository },
    { provide: KIT_REPOSITORY,                 useClass: PrismaKitRepository },
    { provide: TECHNICAL_REVIEWER_REPOSITORY,  useClass: PrismaTechnicalReviewerRepository },
    { provide: MAINTENANCE_GUIDE_REPOSITORY,   useClass: PrismaMaintenanceGuideRepository },
    { provide: ARTICLE_REPOSITORY,             useClass: PrismaArticleRepository },
    { provide: OEM_REFERENCE_REPOSITORY,       useClass: PrismaOemReferenceRepository },
    // PAYMENT_SERVICE token → Wompi (pasarela principal Colombia)
    { provide: PAYMENT_SERVICE,    useClass: WompiService },
    // Servicios concretos también disponibles por clase para inyección directa en controllers
    WompiService,
    MercadoPagoService,
    ResendEmailService,
    CloudinaryService,
    EmailQueueService,
    VendeloHttpClient,
    VendeloService,
    VendeloOrderQueueService,
    LogAlertNotificationService,
    { provide: ALERT_NOTIFICATION_PORT, useClass: LogAlertNotificationService },
    WompiReconciliationService,
    ExpiredOrdersCleanupService,
    IndexNowService,
    StorefrontCacheService,
    ReviewImageStorageService,
    TurnstileService,
  ],
  exports: [
    COUPON_REPOSITORY,
    REVIEW_REPOSITORY,
    KIT_REVIEW_REPOSITORY,
    INVENTORY_REPOSITORY,
    SyncFileParserService,
    PrismaModule,
    PRODUCT_REPOSITORY,
    PRODUCT_DESCRIPTION_REPOSITORY,
    ORDER_REPOSITORY,
    USER_REPOSITORY,
    SHIPMENT_REPOSITORY,
    VENDELO_SHIPPING_PORT,
    MOTORCYCLE_REPOSITORY,
    FITMENT_REPOSITORY,
    CROSS_SELL_REPOSITORY,
    KIT_REPOSITORY,
    TECHNICAL_REVIEWER_REPOSITORY,
    MAINTENANCE_GUIDE_REPOSITORY,
    OEM_REFERENCE_REPOSITORY,
    ARTICLE_REPOSITORY,
    PAYMENT_SERVICE,
    ALERT_NOTIFICATION_PORT,
    WompiService,
    MercadoPagoService,
    ResendEmailService,
    CloudinaryService,
    EmailQueueService,
    VendeloHttpClient,
    VendeloService,
    VendeloOrderQueueService,
    IndexNowService,
    StorefrontCacheService,
    ReviewImageStorageService,
    TurnstileService,
  ],
})
export class InfrastructureModule {}

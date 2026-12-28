import { ReportsController } from "./reports/controller";
import { SharingController, TraceController } from "./sharing/controller";
import { MarkingService } from "./steganography/marking.service";
import { TradersController } from "./traders/controller";
import { DesignsController } from "./designs/controller";
import { DashboardController } from "./dashboard/controller";
import { AdminController } from "./admin/controller";
import { AuthController } from "./auth/controller";
import { AuthStore } from "./auth/core";
import { ThrottlerModule } from "@nestjs/throttler";
import "reflect-metadata";
import "dotenv/config";
import { Controller, Get, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

@Controller()
class HealthController {
  @Get("health")
  health() {
    return { status: "ok" };
  }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 15 }])],
  providers: [AuthStore, MarkingService],
  controllers: [
    HealthController,
    ReportsController,
    AuthController,
    AdminController,
    DashboardController,
    DesignsController,
    TradersController,
    SharingController,
    TraceController,
  ],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.getHttpAdapter().getInstance().disable("x-powered-by");
  if (process.env.TRUST_SINGLE_PROXY === "1")
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  app.use(
    (
      _req: import("express").Request,
      res: import("express").Response,
      next: import("express").NextFunction,
    ) => {
      res.set({
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "private, no-store",
      });
      next();
    },
  );
  app.setGlobalPrefix("api");
  app.enableShutdownHooks();
  if (process.env.APP_ORIGIN)
    app.enableCors({
      origin: process.env.APP_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "OPTIONS"],
      allowedHeaders: ["Content-Type"],
      exposedHeaders: ["Content-Disposition"],
      maxAge: 600,
    });
  if (process.env.NODE_ENV !== "production") {
    const options = new DocumentBuilder()
      .setTitle("TrapButi API")
      .setVersion("1")
      .build();
    SwaggerModule.setup(
      "api/docs",
      app,
      SwaggerModule.createDocument(app, options),
    );
  }
  await app.listen(
    Number(process.env.PORT ?? 3001),
    process.env.NODE_ENV === "test" ? "127.0.0.1" : "0.0.0.0",
  );
}

void bootstrap();

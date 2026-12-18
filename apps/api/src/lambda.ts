import { configure } from '@codegenie/serverless-express';
import { NestFactory } from '@nestjs/core';
import type { APIGatewayProxyHandlerV2, APIGatewayProxyResultV2, Context } from 'aws-lambda';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';
import { configureApp } from './configure-app.js';
import { loadSecrets } from './load-secrets.js';

type Server = (event: unknown, context: Context) => Promise<APIGatewayProxyResultV2>;

let server: Promise<Server> | undefined;

// Cold start only: read the secrets, build the app, wrap it. Warm calls reuse it.
async function bootstrap(): Promise<Server> {
  const app = await NestFactory.create(
    AppModule.register(loadConfig(await loadSecrets(process.env))),
  );
  configureApp(app);
  await app.init();
  // Its types still ask for a callback; the handler it returns is async (event, context).
  return configure({ app: app.getHttpAdapter().getInstance() }) as unknown as Server;
}

export const handler: APIGatewayProxyHandlerV2 = async (event, context) => {
  // A failed start isn't cached, so the next call tries again instead of failing forever.
  server ??= bootstrap().catch((error: unknown) => {
    server = undefined;
    throw error;
  });
  return (await server)(event, context);
};

import pino from 'pino';

export function crearLogger(nivel: string, desarrollo: boolean) {
  return pino({
    level: nivel,
    redact: { paths: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', '*.clave', '*.password'], censor: '[oculto]' },
    ...(desarrollo ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } } : {}),
  });
}

export type Logger = ReturnType<typeof crearLogger>;

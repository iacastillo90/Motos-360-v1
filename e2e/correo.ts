/**
 * Servidor de correo de mentira (SMTP mínimo) para las pruebas: la API le entrega los correos y él los
 * guarda en la base de esta corrida, donde los lee `ultimoCorreo`. Nada sale a internet.
 */
import { createServer, type Server, type Socket } from 'node:net';
import { MongoClient } from 'mongodb';
import { BASE, MONGO, PUERTO_SMTP } from './entorno';

const COLECCION = 'correos_e2e';

interface CorreoGuardado {
  para: string[];
  texto: string;
}

const base64 = (s: string) => Buffer.from(s, 'base64').toString('utf8');
const quotedPrintable = (s: string) =>
  Buffer.from(
    s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))),
    'latin1',
  ).toString('utf8');

/** Texto plano de un correo: el correo mismo o, si trae varias partes, la primera que sea text/plain. */
function textoPlano(crudo: string): string {
  const corte = crudo.indexOf('\r\n\r\n');
  const cabeceras = crudo.slice(0, corte).replace(/\r\n[ \t]+/g, ' ');
  const cuerpo = crudo.slice(corte + 4);
  const separador = /^content-type:\s*multipart\/.*boundary="?([^";\r\n]+)/im.exec(cabeceras)?.[1];
  if (separador) {
    for (const parte of cuerpo.split(`--${separador}`).slice(1, -1)) {
      const texto = textoPlano(parte.replace(/^\r\n/, ''));
      if (texto) return texto;
    }
    return '';
  }
  if (!/^content-type:\s*text\/plain/im.test(cabeceras)) return '';
  const codificacion = /^content-transfer-encoding:\s*(\S+)/im.exec(cabeceras)?.[1]?.toLowerCase();
  return codificacion === 'base64' ? base64(cuerpo) : codificacion === 'quoted-printable' ? quotedPrintable(cuerpo) : cuerpo;
}

/** Atiende una conexión: responde lo justo del protocolo y entrega cada correo recibido a `guardar`. */
function atender(s: Socket, guardar: (c: CorreoGuardado) => Promise<unknown>) {
  let pendiente = '';
  let para: string[] = [];
  let enDatos = false;
  const decir = (linea: string) => s.write(`${linea}\r\n`);
  s.setEncoding('latin1');
  s.on('error', () => s.destroy());
  s.on('data', (trozo: string) => {
    pendiente += trozo;
    for (;;) {
      const fin = pendiente.indexOf(enDatos ? '\r\n.\r\n' : '\r\n');
      if (fin < 0) return;
      const recibido = pendiente.slice(0, fin);
      pendiente = pendiente.slice(fin + (enDatos ? 5 : 2));
      if (enDatos) {
        enDatos = false;
        const correo = { para, texto: textoPlano(recibido.replace(/\r\n\.\./g, '\r\n.')) };
        para = [];
        guardar(correo).then(() => decir('250 Recibido'), () => decir('451 No se pudo guardar'));
      } else if (/^RCPT TO:/i.test(recibido)) {
        para.push((/<([^>]+)>/.exec(recibido)?.[1] ?? '').toLowerCase());
        decir('250 Ok');
      } else if (/^DATA/i.test(recibido)) {
        enDatos = true;
        decir('354 Adelante');
      } else if (/^QUIT/i.test(recibido)) {
        decir('221 Chao');
        s.end();
      } else decir('250 Ok');
    }
  });
  decir('220 correo de prueba');
}

/** Lo enciende el arranque de la corrida. Devuelve cómo apagarlo. */
export async function encenderCorreo(): Promise<() => Promise<void>> {
  const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  const correos = cliente.db(BASE).collection<CorreoGuardado>(COLECCION);
  const abiertas = new Set<Socket>();
  const servidor: Server = createServer((s) => {
    abiertas.add(s);
    s.on('close', () => abiertas.delete(s));
    atender(s, (c) => correos.insertOne(c));
  });
  await new Promise<void>((listo, falla) => servidor.once('error', falla).listen(PUERTO_SMTP, 'localhost', listo));
  return async () => {
    for (const s of abiertas) s.destroy();
    await new Promise((listo) => servidor.close(listo));
    await cliente.close();
  };
}

/** Texto del último correo enviado a `para`, o null si no le ha llegado ninguno. */
export async function ultimoCorreo(para: string): Promise<string | null> {
  const cliente = await MongoClient.connect(MONGO, { serverSelectionTimeoutMS: 5000 });
  try {
    const c = await cliente.db(BASE).collection<CorreoGuardado>(COLECCION).findOne({ para }, { sort: { _id: -1 } });
    return c?.texto ?? null;
  } finally {
    await cliente.close();
  }
}
